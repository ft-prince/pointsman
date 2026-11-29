# Pointsman: handoff

The state of the project right now. Update this whenever a step changes it (see `AGENTS.md`).
Last updated: 2026-11-29, after the v0.2 rebuild (one list instead of six screens).

## What it is

A local desktop app (Electron, macOS first) that watches every coding-agent session on this machine,
from the terminal and from the desktop app, and shows who's working on which file, who's stuck, who
needs you, and when two agents edit the same file. It also lists installed skills/plugins/MCP servers
with usage, spots tools agents tried to run that aren't installed, searches GitHub for more, and has
built-in terminals to start agents. Repo: https://github.com/ft-prince/pointsman (public, MIT).

## Screens (v0.2)

The owner found v0.1 (six screens, six visual languages) confusing and bulky. v0.2 is one quiet window.

| View | File | Data |
|---|---|---|
| Agents (home): every live session grouped by project; needs-you first; Go; click a row to open it | `screens/Agents.tsx`, grouping/wording in `format.ts` | snapshot, `journey.get(id)` (only for open rows and waiting rows) |
| Tools (wrench in the top bar) | `screens/Toolbox.tsx` | `toolbox.*` |

- Go = `sessions.focus(sessionId)`: main looks up the pid in its own last snapshot, walks parent processes to the
  topmost `.app` (`focus.ts`), and selects the exact tab by tty in Terminal/iTerm via AppleScript, else
  `open -a <app>`. First use asks macOS for Automation permission for Terminal/iTerm.
- New agent = `sessions.startAgent(cwd)`: opens a Terminal window, `cd <cwd> && claude`.
- Menu bar: app icon + number of agents that need you.
- Design: `styles/app.css` (header comment has the rules). Warm neutrals, system fonts, hairline lists,
  ONE signal colour `--signal` only for needs-you (waiting, stuck, file clash). Icons: `components/Icon.tsx`.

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
                                                                     ├─ focus.ts    Go (jump to a session's tab/app) + New agent (macOS)
                                                                     ├─ pty.ts      node-pty terminals (unused by the UI since v0.2)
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
- **Suggested installs are copied, never run.** The user pastes them.
- **Pointsman sends you to sessions, it doesn't host them** (v0.2). The embedded console, Desk, Board,
  Journey and Today screens were removed; they're in git history before the v0.2 commit.
- **Design:** quiet Mac utility, one signal colour (see `styles/app.css`).
- **Demo mode** exists so README screenshots never show real work.

## Known gaps

- Go was checked by reading the real process tree (Terminal.app → tty, desktop app → `/Applications/Claude.app`)
  and unit tests; the AppleScript tab switch and New agent were not clicked end to end in a live window yet.
- Desktop-app sessions: Go brings the app forward; it can't open the specific conversation.
- Other terminals (VS Code, Ghostty, Warp) only come to the front, no tab selection.
- Unused leftovers: `pty.ts`, `pty:*` IPC, `plans.get`, deps `node-pty`, `@xterm/*`. Remove them, or bring back a
  console if the owner wants one.
- Stuck detection is heuristic: 3 failed tool calls in a row, or one file edited 5× in 20 steps.
- Missing tools aren't filtered by frequency (one-off typos show up).
- Skill usage counts only `Skill` tool calls and slash commands; plugins that work through hooks look unused.
- No packaged release yet (`npm run build:mac` untested); Windows/Linux untested.

## Next steps (suggested order)

1. Owner tries v0.2 on real sessions: does Go land on the right tab? Fix what's off.
2. Menu-bar dropdown listing who needs you (today the tray only opens the window).
3. Hooks adapter: instant updates and approve/deny from the app.
4. Packaged `.dmg` + GitHub release.
