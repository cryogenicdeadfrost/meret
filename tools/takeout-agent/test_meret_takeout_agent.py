import io
import json
import sys
import tempfile
import unittest
import zipfile
import threading
from urllib.error import HTTPError
from urllib.request import Request, urlopen
from http.server import ThreadingHTTPServer
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from meret_takeout_agent import AgentHandler, DEFAULT_ORIGINS, TakeoutStore, import_zip_file, iter_json_array


class SmallChunkReader(io.StringIO):
    def read(self, size=-1):
        return super().read(7 if size < 0 else min(size, 7))


class TakeoutAgentTests(unittest.TestCase):
    def test_streams_array_across_chunk_boundaries(self):
        raw = '[{"title":"A ] \\"quoted\\"","time":"2025-01-01T00:00:00Z"},{"title":"B"}]'
        rows = list(iter_json_array(SmallChunkReader(raw)))
        self.assertEqual(len(rows), 2)
        self.assertEqual(rows[0]["title"], 'A ] "quoted"')

    def test_rejects_missing_commas_trailing_commas_and_trailing_content(self):
        for raw in ('[{"a":1} {"b":2}]', '[{"a":1},]', '[{"a":1}] trailing'):
            with self.subTest(raw=raw), self.assertRaises(ValueError):
                list(iter_json_array(SmallChunkReader(raw)))

    def test_rejects_non_object_records(self):
        with self.assertRaises(ValueError):
            list(iter_json_array(SmallChunkReader('[1,2]')))

    def test_snapshot_merge_is_idempotent_and_preserves_multiplicity(self):
        with tempfile.TemporaryDirectory() as directory:
            store = TakeoutStore(Path(directory))
            event = {"title": "Repeated", "time": "2025-01-01T00:00:00Z", "titleUrl": "https://youtube.com/watch?v=x"}
            first = json.dumps([event])
            total, added = store.import_stream(io.StringIO(first), "snapshot-1", "hash-1")
            self.assertEqual((total, added), (1, 1))
            self.assertTrue(store.is_imported("snapshot-1", "hash-1"))
            # A later full snapshot contains the same exact event twice. Keep
            # both occurrences, but do not add them again on later snapshots.
            second = json.dumps([event, event])
            total, added = store.import_stream(io.StringIO(second), "snapshot-2", "hash-2")
            self.assertEqual((total, added), (2, 1))
            total, added = store.import_stream(io.StringIO(first), "snapshot-3", "hash-3")
            self.assertEqual((total, added), (1, 0))
            self.assertEqual(store.status()["records"], 2)
            exported = json.loads(store.export.read_text(encoding="utf-8"))
            self.assertEqual(len(exported), 2)


    def test_loopback_api_requires_token_and_serves_merged_history(self):
        with tempfile.TemporaryDirectory() as directory:
            store = TakeoutStore(Path(directory))
            event = {"title": "Local", "time": "2025-01-01T00:00:00Z"}
            store.import_stream(io.StringIO(json.dumps([event])), "local", "hash")
            class Handler(AgentHandler):
                pass
            Handler.store = store
            Handler.token = "unit-test-token"
            Handler.origins = DEFAULT_ORIGINS
            server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
            thread = threading.Thread(target=server.serve_forever, daemon=True)
            thread.start()
            base = f"http://127.0.0.1:{server.server_port}"
            try:
                status_request = Request(base + "/api/status", headers={
                    "Authorization": "Bearer unit-test-token",
                    "Origin": "http://localhost:5173",
                })
                with urlopen(status_request, timeout=3) as response:
                    self.assertEqual(response.status, 200)
                    self.assertEqual(response.headers.get("Access-Control-Allow-Origin"), "http://localhost:5173")
                    self.assertEqual(json.loads(response.read())["records"], 1)
                history_request = Request(base + "/api/history", headers={"Authorization": "Bearer unit-test-token"})
                with urlopen(history_request, timeout=3) as response:
                    self.assertEqual(json.loads(response.read()), [event])
                denied_request = Request(base + "/api/status", headers={"Origin": "http://localhost:5173"})
                with self.assertRaises(HTTPError) as denied:
                    urlopen(denied_request, timeout=3)
                self.assertEqual(denied.exception.code, 401)
                self.assertEqual(denied.exception.headers.get("Access-Control-Allow-Origin"), "http://localhost:5173")
                hostile = Request(base + "/api/status", headers={
                    "Authorization": "Bearer unit-test-token",
                    "Origin": "https://attacker.example",
                })
                with self.assertRaises(HTTPError) as blocked:
                    urlopen(hostile, timeout=3)
                self.assertEqual(blocked.exception.code, 403)
            finally:
                server.shutdown()
                server.server_close()
                thread.join(timeout=3)

    def test_reads_watch_history_from_takeout_zip(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            archive = root / "takeout.zip"
            with zipfile.ZipFile(archive, "w") as zipped:
                zipped.writestr("Takeout/YouTube and YouTube Music/history/watch-history.json",
                                '[{"title":"One","time":"2025-01-01T00:00:00Z"}]')
            store = TakeoutStore(root / "output")
            self.assertTrue(import_zip_file(archive, store))
            self.assertEqual(store.status()["records"], 1)
            self.assertTrue(import_zip_file(archive, store))
            self.assertEqual(store.status()["records"], 1)


if __name__ == "__main__":
    unittest.main()
