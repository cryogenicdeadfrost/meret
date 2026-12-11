#!/usr/bin/env python3
"""Local Takeout watcher and loopback API for MERET.

No cloud upload, Google password, browser cookie, or third-party dependency is used.
The watcher consumes ZIP/JSON snapshots from a local Google Drive sync folder.
"""
from __future__ import annotations

import argparse
import collections
from contextlib import contextmanager
import hashlib
import json
import os
import secrets
import sqlite3
import sys
import threading
import time
import zipfile
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Iterator, TextIO
from urllib.parse import urlparse

DEFAULT_ORIGINS = {
    "https://cryogenicdeadfrost.github.io",
    "http://localhost:5173",
    "http://127.0.0.1:5173",
}
MAX_ARCHIVE_BYTES = 8 * 1024 * 1024 * 1024


def iter_json_array(stream: TextIO) -> Iterator[dict]:
    """Incrementally decode a top-level JSON array of objects."""
    decoder = json.JSONDecoder()
    buffer = ""
    position = 0
    eof = False
    started = False
    ended = False
    needs_comma = False
    after_comma = False

    def refill():
        nonlocal buffer, position, eof
        if position:
            buffer = buffer[position:]
            position = 0
        chunk = stream.read(65536)
        if chunk:
            buffer += chunk
        else:
            eof = True

    while not ended:
        while position >= len(buffer) and not eof:
            refill()
        while position < len(buffer) and buffer[position].isspace():
            position += 1
        if not started:
            if position >= len(buffer):
                raise ValueError("Takeout JSON is empty or missing its array.")
            if buffer[position] != "[":
                raise ValueError("Expected a top-level JSON array.")
            position += 1
            started = True
            continue
        if position >= len(buffer):
            if eof:
                raise ValueError("Takeout JSON ended before the array was complete.")
            continue
        char = buffer[position]
        if needs_comma:
            if char == "]":
                if after_comma:
                    raise ValueError("Trailing comma in the Takeout array.")
                position += 1
                ended = True
                break
            if char != ",":
                raise ValueError("Expected a comma between Takeout records.")
            position += 1
            needs_comma = False
            after_comma = True
            continue
        if char == "]":
            if after_comma:
                raise ValueError("Trailing comma in the Takeout array.")
            position += 1
            ended = True
            break
        if char == ",":
            raise ValueError("Unexpected comma in the Takeout array.")
        try:
            record, end = decoder.raw_decode(buffer, position)
        except json.JSONDecodeError:
            if eof:
                raise ValueError("A Takeout record contains malformed or truncated JSON.")
            refill()
            continue
        if not isinstance(record, dict):
            raise ValueError("Every Takeout array entry must be a JSON object.")
        yield record
        position = end
        needs_comma = True
        after_comma = False

    while True:
        while position < len(buffer) and buffer[position].isspace():
            position += 1
        if position < len(buffer):
            raise ValueError("Unexpected content after the Takeout array.")
        if eof:
            return
        refill()


def canonical_record(record: dict) -> tuple[str, str]:
    # The complete source object participates in the fingerprint. Identical
    # records are counted, not collapsed to one row.
    encoded = json.dumps(record, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
    fingerprint = hashlib.sha256(encoded.encode("utf-8")).hexdigest()
    return fingerprint, encoded


class TakeoutStore:
    def __init__(self, output: Path):
        output.mkdir(parents=True, exist_ok=True)
        self.output = output
        self.database = output / "meret-history.sqlite3"
        self.export = output / "watch-history.merged.json"
        self.lock = threading.RLock()
        with self.session() as db:
            db.execute("""
                CREATE TABLE IF NOT EXISTS events (
                    fingerprint TEXT NOT NULL,
                    occurrence INTEGER NOT NULL,
                    record_json TEXT NOT NULL,
                    PRIMARY KEY (fingerprint, occurrence)
                )
            """)
            db.execute("""
                CREATE TABLE IF NOT EXISTS imports (
                    source TEXT PRIMARY KEY,
                    checksum TEXT NOT NULL,
                    records INTEGER NOT NULL,
                    added INTEGER NOT NULL,
                    imported_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
                )
            """)

    def connect(self):
        db = sqlite3.connect(self.database, timeout=30)
        db.execute("PRAGMA journal_mode=WAL")
        return db

    @contextmanager
    def session(self):
        db = self.connect()
        try:
            with db:
                yield db
        finally:
            db.close()

    def is_imported(self, source: str, checksum: str) -> bool:
        with self.lock, self.connect() as db:
            row = db.execute("SELECT checksum FROM imports WHERE source = ?", (source,)).fetchone()
        return bool(row and row[0] == checksum)

    def import_stream(self, stream: TextIO, source: str, checksum: str) -> tuple[int, int]:
        counts: collections.Counter[str] = collections.Counter()
        records: dict[str, str] = {}
        total = 0
        for record in iter_json_array(stream):
            fingerprint, encoded = canonical_record(record)
            counts[fingerprint] += 1
            records[fingerprint] = encoded
            total += 1
        added = 0
        with self.lock, self.connect() as db:
            previous = db.execute("SELECT checksum FROM imports WHERE source = ?", (source,)).fetchone()
            if previous and previous[0] == checksum:
                return total, 0
            for fingerprint, count in counts.items():
                current = db.execute(
                    "SELECT COALESCE(MAX(occurrence), 0) FROM events WHERE fingerprint = ?",
                    (fingerprint,),
                ).fetchone()[0]
                for occurrence in range(current + 1, count + 1):
                    db.execute(
                        "INSERT INTO events(fingerprint, occurrence, record_json) VALUES (?, ?, ?)",
                        (fingerprint, occurrence, records[fingerprint]),
                    )
                    added += 1
            db.execute(
                """INSERT INTO imports(source, checksum, records, added) VALUES (?, ?, ?, ?)
                   ON CONFLICT(source) DO UPDATE SET checksum=excluded.checksum,
                   records=excluded.records, added=excluded.added, imported_at=CURRENT_TIMESTAMP""",
                (source, checksum, total, added),
            )
            self.write_export(db)
        return total, added

    def write_export(self, db: sqlite3.Connection | None = None):
        owns = db is None
        connection = db or self.connect()
        temporary = self.export.with_suffix(".json.tmp")
        try:
            with temporary.open("w", encoding="utf-8", newline="\n") as handle:
                handle.write("[\n")
                first = True
                cursor = connection.execute(
                    "SELECT record_json FROM events ORDER BY rowid"
                )
                for (record_json,) in cursor:
                    if not first:
                        handle.write(",\n")
                    handle.write(record_json)
                    first = False
                handle.write("\n]\n")
                handle.flush()
                os.fsync(handle.fileno())
            temporary.replace(self.export)
        finally:
            if owns:
                connection.close()

    def status(self) -> dict:
        with self.lock, self.connect() as db:
            records = db.execute("SELECT COUNT(*) FROM events").fetchone()[0]
            imports = db.execute("SELECT COUNT(*) FROM imports").fetchone()[0]
            last = db.execute("SELECT MAX(imported_at) FROM imports").fetchone()[0]
        return {"records": records, "snapshots": imports, "lastImport": last,
                "exportBytes": self.export.stat().st_size if self.export.exists() else 0}

    def history_bytes(self) -> bytes:
        with self.lock:
            if not self.export.exists():
                self.write_export()
            return self.export.read_bytes()


def file_checksum(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def import_json_file(path: Path, store: TakeoutStore):
    checksum = file_checksum(path)
    source = str(path.resolve())
    if store.is_imported(source, checksum):
        return
    with path.open("r", encoding="utf-8-sig") as handle:
        total, added = store.import_stream(handle, source, checksum)
    print(f"[MERET] {path.name}: {total:,} records in snapshot, {added:,} new events.")


def import_zip_file(path: Path, store: TakeoutStore):
    if path.stat().st_size > MAX_ARCHIVE_BYTES:
        raise ValueError("Archive exceeds the 8 GiB safety limit.")
    checksum = file_checksum(path)
    with zipfile.ZipFile(path) as archive:
        candidates = [info for info in archive.infolist()
                      if Path(info.filename).name.lower() == "watch-history.json"
                      and not info.is_dir()]
        if not candidates:
            return False
        for info in candidates:
            source = f"{path.resolve()}!{info.filename}"
            if store.is_imported(source, checksum):
                continue
            if info.file_size > MAX_ARCHIVE_BYTES:
                raise ValueError(f"{info.filename} exceeds the 8 GiB safety limit.")
            with archive.open(info) as raw:
                import io
                text = io.TextIOWrapper(raw, encoding="utf-8-sig")
                total, added = store.import_stream(text, source, checksum)
                print(f"[MERET] {path.name}: {total:,} records in snapshot, {added:,} new events.")
    return True


def scan_once(watch: Path, store: TakeoutStore, signatures: dict[str, tuple[int, int]] | None = None):
    if not watch.exists():
        print(f"[MERET] Waiting for watch folder: {watch}")
        return
    files = sorted(p for p in watch.rglob("*") if p.is_file()
                   and (p.suffix.lower() == ".zip" or p.name.lower() == "watch-history.json"))
    cache = signatures if signatures is not None else {}
    for path in files:
        try:
            stat = path.stat()
            signature = (stat.st_size, stat.st_mtime_ns)
            key = str(path.resolve())
            if cache.get(key) == signature:
                continue
            if path.suffix.lower() == ".zip":
                import_zip_file(path, store)
            else:
                import_json_file(path, store)
            cache[key] = signature
        except Exception as error:
            print(f"[MERET] Skipped {path}: {error}", file=sys.stderr)


class AgentHandler(BaseHTTPRequestHandler):
    store: TakeoutStore
    token: str
    origins: set[str]

    def log_message(self, fmt, *args):
        print("[MERET API] " + fmt % args)

    def headers_for_origin(self):
        origin = self.headers.get("Origin")
        if origin and origin in self.origins:
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Vary", "Origin")
            self.send_header("Access-Control-Allow-Headers", "Authorization, Content-Type")
            self.send_header("Access-Control-Allow-Methods", "GET, OPTIONS")
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")

    def send_api_error(self, status: int, message: str):
        body = json.dumps({"error": message}).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.headers_for_origin()
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self):
        origin = self.headers.get("Origin")
        if origin not in self.origins:
            self.send_error(403)
            return
        self.send_response(204)
        self.headers_for_origin()
        self.end_headers()

    def do_GET(self):
        parsed = urlparse(self.path)
        if parsed.path not in {"/api/status", "/api/history"}:
            self.send_api_error(404, "Unknown local agent endpoint.")
            return
        origin = self.headers.get("Origin")
        if origin and origin not in self.origins:
            self.send_error(403)
            return
        if not secrets.compare_digest(
            self.headers.get("Authorization", ""), f"Bearer {self.token}"
        ):
            self.send_api_error(401, "Invalid local agent token.")
            return
        if parsed.path == "/api/status":
            body = json.dumps(self.store.status()).encode("utf-8")
            content_type = "application/json; charset=utf-8"
        else:
            body = self.store.history_bytes()
            content_type = "application/json; charset=utf-8"
        self.send_response(200)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.headers_for_origin()
        self.end_headers()
        self.wfile.write(body)


def main():
    parser = argparse.ArgumentParser(description="Watch Google Takeout exports and expose a private loopback MERET feed.")
    parser.add_argument("--watch", type=Path, required=True, help="Google Drive-synced folder containing Takeout ZIPs or watch-history.json")
    parser.add_argument("--output", type=Path, default=Path.home() / "MERET-data", help="Private local database/export folder")
    parser.add_argument("--interval", type=int, default=60, help="Folder scan interval in seconds (minimum 15)")
    parser.add_argument("--port", type=int, default=8765, help="Loopback API port")
    args = parser.parse_args()
    if args.interval < 15:
        parser.error("--interval must be at least 15 seconds")
    watch = args.watch.expanduser().resolve()
    store = TakeoutStore(args.output.expanduser().resolve())
    token_file = store.output / "agent-token.txt"
    if token_file.exists():
        token = token_file.read_text(encoding="utf-8").strip()
    else:
        token = secrets.token_urlsafe(32)
        token_file.write_text(token + "\n", encoding="utf-8")
        try:
            token_file.chmod(0o600)
        except OSError:
            pass
    print(f"[MERET] Watching: {watch}")
    print(f"[MERET] Local output: {store.output}")
    print(f"[MERET] Agent token (paste into MERET settings): {token}")
    print(f"[MERET] API: http://127.0.0.1:{args.port}")
    print("[MERET] Import is incremental and multiplicity-aware. Ctrl+C stops the agent.")
    signatures: dict[str, tuple[int, int]] = {}
    scan_once(watch, store, signatures)

    class Handler(AgentHandler):
        pass
    Handler.store = store
    Handler.token = token
    Handler.origins = DEFAULT_ORIGINS
    server = ThreadingHTTPServer(("127.0.0.1", args.port), Handler)
    server.daemon_threads = True
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        while True:
            time.sleep(args.interval)
            scan_once(watch, store, signatures)
    except KeyboardInterrupt:
        print("\n[MERET] Stopping.")
    finally:
        server.shutdown()
        server.server_close()


if __name__ == "__main__":
    main()
