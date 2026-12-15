---
name: verify-gbi
description: "Drive the GBI planner web UI in a real browser using agent-browser against an isolated disposable portfolio. Use after UI changes or when proving end-to-end user flows in finance-os."
---

# Verify GBI

Scripted end-to-end verification of the `finance-os` (`gbi`) web app using `agent-browser` and headless Chrome against a disposable `GBI_DATA_DIR` and dedicated port.

## Launch

Build the production bundle if `dist/` is missing or stale, then start an isolated server in the background:

```bash
pnpm build
rm -rf /tmp/gbi-verify-data
GBI_DATA_DIR=/tmp/gbi-verify-data GBI_PORT=4186 node dist/gbi.js > /tmp/gbi-verify-server.log 2>&1 &
echo $! > /tmp/gbi-verify-server.pid
```

Ready when `/tmp/gbi-verify-server.log` prints:

```text
gbi is running at http://127.0.0.1:4186
```

Wait until the log line appears (or `curl -fsS http://127.0.0.1:4186/api/goals` returns `200`). Never reuse the user's real `GBI_DATA_DIR` (`~/Library/Application Support/gbi/`).

## Doctor

Run before driving when anything looks off:

```bash
test -f /tmp/gbi-verify-server.pid && kill -0 "$(cat /tmp/gbi-verify-server.pid)"
curl -fsS http://127.0.0.1:4186/api/overview >/dev/null
agent-browser --version
```

All three must exit `0`.

## Drive

Use `agent-browser` with accessible roles and labels from the live DOM (`snapshot -i` to inspect refs):

1. Open `http://127.0.0.1:4186` and wait for React to render (`agent-browser wait 800`).
2. If the portfolio is empty, seed the sample portfolio via the UI button:
   - `agent-browser find role button click --name "Load the sample data"` → `agent-browser wait 1500`.
3. Navigate via sidebar links (`link "Overview"`, `link "Transactions"`, `link "Prices"`, `link "Performance"`, `link "History"`) or in-page links/buttons.
4. Prefer accessible labels (`textbox "Amount (€)"`, `combobox "Bucket"`, `button "Add cash movement"`, `button "Add transaction"`, `combobox "Scope"`).

## Evidence

Save proof artifacts under `/tmp/gbi-verify-evidence/` (outside `GBI_DATA_DIR` so cleanup never deletes them):

```bash
mkdir -p /tmp/gbi-verify-evidence
agent-browser screenshot /tmp/gbi-verify-evidence/step.png
```

Proof standards:
- Exercise the real UI path (clicks, form fills, submits, reloads), never internal test-only endpoints.
- Verify both the visible UI change and the persisted state (reload or revisit the target view).
- Record any console or page errors if `agent-browser` reports them.

## Cleanup

Tear down only the server PID and browser session started by this run, and remove the disposable data dir (never `/tmp/gbi-verify-evidence/`):

```bash
agent-browser close || true
if [ -f /tmp/gbi-verify-server.pid ]; then
  kill "$(cat /tmp/gbi-verify-server.pid)" 2>/dev/null || true
  rm -f /tmp/gbi-verify-server.pid
fi
rm -rf /tmp/gbi-verify-data /tmp/gbi-verify-server.log
```
