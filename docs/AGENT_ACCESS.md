# Agent Access — the MyRoom MCP Server

Built 2026-07-19. Lets an AI agent (Claude Code, Claude Desktop, or any
MCP-capable framework) use MyRoom as a set of typed tools: capture
ideas, add tasks, log habits and sleep, paint schedule hours, put
events on the calendar, search.

## The idea

The MCP server is a **headless fourth shell**. Every tool goes through
the same module services as the UI — over the companion storage adapter
(plain `fetch`, so it runs in Node unchanged) — which means agent
writes get the same validation, entity shapes, and business rules as a
click in the app. Same modules, same data, same actions, different
shell; the shell just happens to be an AI.

It follows the companion's zero-dependency spirit: the MCP stdio
protocol (newline-delimited JSON-RPC 2.0 — `initialize`, `tools/list`,
`tools/call`) is spoken directly, no SDK.

## Setup

1. The companion must be running (the desktop app, or `npm run
   companion`) — the server talks to it at `http://127.0.0.1:13180`.
2. Build once: `npm run build:mcp` → `dist-mcp/myroom-mcp.mjs`.
3. Register with your agent. Claude Code:

   ```powershell
   claude mcp add myroom -- node "c:\Dev\MyRoom(FableAttempt)\dist-mcp\myroom-mcp.mjs"
   ```

   Any other MCP client, generic config shape:

   ```json
   { "mcpServers": { "myroom": { "command": "node", "args": ["c:/Dev/MyRoom(FableAttempt)/dist-mcp/myroom-mcp.mjs"] } } }
   ```

   A different companion port: append `--url http://127.0.0.1:13299`
   (or set `MYROOM_URL`).

## Tools

| Tool | What it does |
| --- | --- |
| `capture_idea` | Idea into the Ideas inbox (text, category?, tags?). |
| `list_ideas` | inbox / all / favorites / completed / archived, search. |
| `add_task` | Task onto Today, or Later with `later: true` (title, priority 1–5?, due?). A Today task without `due` is dated today. |
| `list_tasks` | today / later / all / completed, search (`inbox`, the old list, reads as today). |
| `complete_task` | Complete (or reopen) by id. |
| `add_quote` | Save a quote (text, author?). |
| `log_habit` | Mark a habit done/undone by name for a date. |
| `log_day` | Habits day log: note and/or green/red day color. |
| `paint_hours` | Paint schedule hours [from..to] with a category. |
| `set_sleep` | Log sleep times (+quality); hours auto-paint. |
| `get_schedule_day` | A day's painted runs, coverage, sleep. |
| `add_event` | Calendar event (title, date?, end_date?, start_time?, end_time?, repeat?, countdown?, notes?). |
| `upcoming_events` | The agenda for the next N days (repeats expanded), then every countdown's days left. |
| `today_overview` | Digest: tasks due, habits state, schedule, today's events and the card's countdown, goals. |
| `list_goals` | Active goals with their progress (percent) and next step. |
| `search` | Ideas + tasks + quotes + calendar events at once. |

Unknown habit or category names answer with the valid options — agents
self-correct without a second guess.

## Boundaries

- **Curated verbs only.** The agent never writes raw records; anything
  not exposed as a tool (deleting, archiving, room config, settings) is
  deliberately out of reach. Add tools consciously, never a generic
  "write record" escape hatch.
- **Trust model is the companion's:** anything on localhost can talk to
  it; Wi-Fi sharing widens that to devices holding the sync password.
  The MCP server runs on the same PC, so it needs no password, and adds
  no auth of its own because the transport (stdio, spawned by your
  agent) needs none.
- **No live push:** agent writes appear in open views on their next
  load (overlays refetch when opened).
- The server starts fine without the companion; tool calls then return
  a clear "is the companion running?" error rather than dying.

## Maintenance

`tools/mcp/server.ts` is bundled by `vite.mcp.config.ts` (typechecked
via `tsconfig.mcp.json` as part of `tsc -b`). Rebuild with
`npm run build:mcp` after changing it or any service it imports. When a
module's service API changes shape, the compiler will catch it here.
