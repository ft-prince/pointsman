# Pointsman: handoff

The state of the project right now. Update this whenever a step changes it (see `AGENTS.md`).
Last updated: 2026-11-29, after commit `08bc4ad` (v0.1, all six screens working).

## What it is

A local desktop app (Electron, macOS first) that watches every coding-agent session on this machine,
from the terminal and from the desktop app, and shows who's working on which file, who's stuck, who
needs you, and when two agents edit the same file. It also lists installed skills/plugins/MCP servers
with usage, spots tools agents tried to run that aren't installed, searches GitHub for more, and has
built-in terminals to start agents. Repo: https://github.com/ft-prince/pointsman (public, MIT).

## Screens

| Screen | File | Data |
|---|---|---|
| Desk (home, 2D desk drawing; every object is a button) | `screens/Desk.tsx`, `styles/desk.css` | snapshot, plans, checklist, inventory, ptys |
| Board (split-flap list + rail drawing of conflicts) | `screens/Board.tsx`, `components/LineDiagram.tsx` | snapshot |
| Journey (session as a route of prompts → legs) | `screens/Journey.tsx` | `journey.get(id)` |
| Today (office whiteboard + personal cork board) | `screens/Today.tsx`, `boards.ts` | checklist (localStorage), `plans.get()` |
| Toolbox (installed / suggestions / find more) | `screens/Toolbox.tsx` | `toolbox.*` |
| Console (xterm tabs) | `screens/Console.tsx` | `pty.*` |

Navigation: top tabs or keys 1–6 (`nav.ts`). The Console stays mounted so terminals keep running.

## Architecture

```
renderer (React)  ──window.pointsman──▶  preload  ──ipcRenderer──▶  main
                                                                     ├─ index.ts    window, tray, 2 s poll → 'radar:snapshot'
                                                                     ├─ ipc.ts      every handler + argument checks
                                                                     ├─ sources.ts  live sessions + transcript tails
                                                                     ├─ radar.ts    lights, stuck, collisions (pure)
                                                                     ├─ history.ts  whole-transcript journey + plans, mtime cache
                                                                     ├─ journey.ts  buildJourney / extractPlan (pure)
                                                                     ├─ toolbox.ts  inventory + 30-day history scan
                                                                     ├─ toolbox-parse.ts  pure parsers
                                                                     ├─ github.ts   gh search + install command strings
                                                                     ├─ pty.ts      node-pty terminals
                                                                     └─ demo.ts     fixture data for POINTSMAN_DEMO=1
```

## The agent's local files (undocumented; verified 2026-11-29 on agent CLI 2.1.x)

- `~/.claude/sessions/<pid>.json`: one per running session. Fields used: `pid`, `sessionId`, `cwd`,
  `name`, `status` (`busy` | `idle`), `entrypoint` (`cli` | `claude-desktop`), `statusUpdatedAt`.
  Files can outlive their process, so `pid` is checked with `kill(pid, 0)`.
- `~/.claude/projects/<cwd, non-alphanumerics → "-">/<sessionId>.jsonl`: the transcript. Long paths
  may not match the rule, so `findTranscript` falls back to scanning project dirs. Only `type: user |
  assistant` lines matter; `message.content` is a string (your prompt) or blocks: `tool_use {name,
  input}`, `tool_result {tool_use_id, is_error, content}`, `text`. `isMeta`/`isSidechain` lines are
  plumbing/subagents. Lines carrying images can be huge: read tails (512 KB) for the live view.
- Agent task lists: `TaskCreate {subject}` whose result says `Task #N created successfully: …`, then
  `TaskUpdate {taskId, status}`; older sessions use `TodoWrite {todos: [{content, status}]}`.
- `~/.claude/plugins/installed_plugins.json`: `{plugins: {"id@market": [{scope, installPath, version}]}}`;
  enabled flags in `~/.claude/settings.json` `enabledPlugins`; skills in `<installPath>/skills/*/SKILL.md`
  and `~/.claude/skills/*/SKILL.md`; MCP in `<installPath>/.mcp.json` and `~/.claude.json`.

## Decisions (and why)

- **Electron, not Tauri:** no Rust toolchain on the dev machine; node-pty for terminals is easiest here.
- **Observe first:** reads existing sessions instead of being yet another launcher (launchers are a
  crowded space; conflict/stuck detection and history-based suggestions are not).
- **Polling every 2 s**, not hooks: zero setup. Hooks are the upgrade path for instant updates and for
  approving commands from the app.
- **Suggested installs are typed, never run.** The user presses Enter.
- **Checklist in localStorage** (per machine). Office vs personal: folder path matching `personal` etc.
  (`boards.ts`), with per-project overrides from the UI.
- **Design:** aluminium device chassis + split-flap boards + engineering-drawing sheets; tokens in
  `styles/base.css`. Fonts are system ones (DIN Condensed for flaps, Marker Felt for boards).
- **Demo mode** exists so README screenshots never show real work.

## Known gaps

- "Start agent with a task" and the native folder picker were not tested end to end.
- Stuck detection is heuristic: 3 failed tool calls in a row, or one file edited 5× in 20 steps.
- `dl` showed up as a "missing tool" from a one-off typo; missing tools aren't filtered by frequency.
- Skill usage counts only `Skill` tool calls and slash commands; plugins that work through hooks look unused.
- No packaged release yet (`npm run build:mac` untested); Windows/Linux untested.
- Desk scene is fixed at 1320×700 and scaled; very wide windows leave empty space below.

## Next steps (suggested order)

1. Today: a timeline of today's activity per session (from journey timestamps).
2. Hooks adapter: instant updates and approve/deny risky commands from the app.
3. Packaged `.dmg` + GitHub release.
4. Adapters for other coding agents (their session folders), behind the same `SessionView` shape.
