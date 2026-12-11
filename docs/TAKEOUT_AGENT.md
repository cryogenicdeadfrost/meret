# MERET local Takeout agent

The browser dashboard cannot watch a folder on its own. This companion process watches a local folder (including a Google Drive for desktop sync folder), imports new Takeout snapshots, and exposes the merged history only on the local loopback interface.

It uses Python 3.10+ and the standard library. No Google password, browser cookies, cloud API credentials, or third-party Python packages are needed.

## 1. Configure Google Takeout

In Google Takeout (https://takeout.google.com/), select YouTube and YouTube Music and include watch history. If offered, choose Google Drive as the delivery destination. Google currently supports scheduled Takeout archives every two months for one year, not daily YouTube history exports. The first scheduled archive is created immediately.

Install Google Drive for desktop and make the Takeout delivery folder available offline so that it appears as a normal local folder. Alternatively, download ZIP archives manually into a folder. The agent accepts ZIP archives containing watch-history.json and direct watch-history.json files.

## 2. Run the agent

From a terminal:

    py -3 tools/takeout-agent/meret_takeout_agent.py --watch "$env:USERPROFILE\Google Drive\My Drive\Takeout" --output "$env:USERPROFILE\MERET-data" --interval 60

Replace the watch-folder path with the actual location shown by Google Drive for desktop. The process scans immediately and then every 60 seconds. It binds its API to 127.0.0.1 only.

For automatic startup at Windows sign-in, run PowerShell from the repository root:

    Set-ExecutionPolicy -Scope Process Bypass
    .\tools\takeout-agent\install-windows-task.ps1 -WatchFolder "$env:USERPROFILE\Google Drive\My Drive\Takeout"

This creates a per-user Task Scheduler task named MERET Takeout Agent. It runs with the current user's permissions and does not require administrator privileges. To stop or remove it:

    Stop-ScheduledTask -TaskName "MERET Takeout Agent"
    Unregister-ScheduledTask -TaskName "MERET Takeout Agent" -Confirm:$false

## 3. Connect MERET

The first run creates agent-token.txt in the output folder. Copy its contents into Connect automatic Takeout folder in the MERET import panel. Keep this token private. It grants read access to the local merged history.

The local API exposes only:

- GET /api/status — counts and last import time.
- GET /api/history — merged Takeout JSON.

Both endpoints require the bearer token. The server listens on loopback only, checks browser origins against an allowlist, and sends no data to MERET's hosting server. The token is not stored by the MERET page. The browser fetches the local merged JSON and analyses it in the existing Web Worker.

## 4. Merge semantics

The agent uses SQLite to keep an event ledger and writes watch-history.merged.json atomically.

Takeout archives are treated as snapshots, not append-only deltas. For each exact source-record fingerprint, the agent retains the highest multiplicity seen in any snapshot. If one snapshot contains the same exact record twice, both occurrences are retained. If a later snapshot contains that exact record twice again, it does not duplicate them. If a later snapshot contains it three times, one additional occurrence is added. Distinct timestamps, video IDs, titles, channel metadata, and other source fields remain distinct.

This policy avoids re-importing the same full history every time and avoids deduplicating legitimate repeated events. It is conservative for overlapping full snapshots. It cannot infer whether two byte-for-byte identical records from separate partial exports represent separate real-world events; Takeout does not provide a globally unique event ID.

The agent never deletes older records just because a later snapshot omits them. It does not infer plays, completion, listening duration, or skips.

## 5. Storage and safety

- The SQLite database, merged JSON, and token are stored under the selected output directory, outside the repository by default.
- ZIP members are read without extracting arbitrary archive paths to disk.
- Unchanged files are skipped using their path and content checksum.
- The merged JSON is replaced atomically after a successful import.
- The local API binds to 127.0.0.1, requires a random bearer token, and permits only the deployed MERET origin and local Vite development origins.
- The process does not delete original archives. Manage Drive retention and local disk space separately.

The agent currently scans the folder every 60 seconds while running. This is intentionally a simple polling design: it catches completed file copies and avoids platform-specific file watcher edge cases. A scheduled Task Scheduler launch keeps it available after sign-in.

## Troubleshooting

- No history found: verify the ZIP contains a file named watch-history.json and that the sync folder is available offline.
- 401 from local agent: copy the full token from agent-token.txt again.
- Connection refused: confirm the process or scheduled task is running and that port 8765 is free.
- New archive is not imported yet: wait for the next scan or restart the agent to trigger an immediate scan.
- Large export: the agent streams JSON records but keeps per-snapshot fingerprint counts in memory. Very large histories may need substantial RAM during a scan.
