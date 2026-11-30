# Pointsman: handoff

The state of the project right now. Update this whenever a step changes it (see `AGENTS.md`).
Last updated: 2026-12-01, after the Board (cards worked by agents, review, autopilots, run log).

## What it is

A local desktop app (Electron, macOS first) that watches every coding-agent session on this machine,
from the terminal and from the desktop app, and shows who's working on which file, who's stuck, who
needs you, and when two agents edit the same file. It also lists installed skills/plugins/MCP servers
with usage, spots tools agents tried to run that aren't installed, searches GitHub for more, and has
built-in terminals to start agents. Repo: https://github.com/ft-prince/pointsman (public, MIT).

## Screens (v0.3)

One window: a main view beside a **dock**. Views are tabs in the top bar.

| Part | File | Data |
|---|---|---|
| Agents (home): live sessions grouped by project, needs-you first, Go, open a row in place; model shown per agent | `screens/Agents.tsx`, `format.ts` | snapshot, `journey.get(id)` |
| Agents → Wall layout (List / Wall switch, remembered in localStorage): a wall of live tiles, one per agent: its last 15 steps (you / tool / error / said), state, Go, quick orders and an order box | `screens/Monitor.tsx`, `monitor.ts`, `styles/monitor.css` | `SessionView.recent` (from `feedItems` in `radar.ts`), `sessions.send` |
| Board (⌘2): cards Todo → Running → Review → Done, each worked by an agent in a dock tab; Review shows the git diff since it started and the full run log, Accept / Send back; cost per card and per project; Autopilots below | `screens/Board.tsx`, `components/CardDetail.tsx`, `NewAutopilotDialog.tsx`, `board.ts`, `cadence.ts`, `styles/board.css` | `snap.cards/autopilots`, `board.*`, `autopilots.*`, `log.get` |
| Ports (⌘3): every TCP port listening on this Mac (your processes): program, command, folder, and the agent it runs under; Open in the browser, Stop | `screens/Ports.tsx`, `ports.ts` (renderer helpers) | `ports.list` / `ports.stop` (`src/main/ports.ts`, polled every 10 s by App) |
| Discover: "find something for a task" (ask the assistant / GitHub / Google) + GitHub trending by topic; one filter row (sort, stars, language, created) for both | `screens/Discover.tsx` | `discover.trending`, `discover.webSearch`, `toolbox.search/installCommand` |
| Tools: installed skills, plugins, MCP, missing tools | `screens/Toolbox.tsx` | `toolbox.*` |
| Dock: the assistant + terminal/agent tabs; left, right or bottom (drag the grip onto an edge, or the 3 layout buttons), resizable, hideable; remembered in localStorage | `components/Dock.tsx`, `components/Terminal.tsx`, `termRegistry.ts`, `useTerminals.ts`, `dockLayout.ts` | `pty.*` |
| New agent dialog: folder, task; model and effort default to Auto (follows the advisor live), or pick one | `components/NewAgentDialog.tsx`, `advisor.ts` | starts a pty with `agent: AgentStart` |

- **Board** (`src/main/board.ts` state + I/O, `board-rules.ts` pure + tests, IPC `ipc-board.ts`): saved to
  `<userData>/board.json` (sync temp + rename on every change; unreadable → kept as `.bak`). Start: HEAD recorded
  (`git.ts headCommit`), agent spawned in a dock tab with title + task (`cardPrompt`), `turnAt` set. Tick: `follow`
  moves Running → Review when the agent is `idle` after being seen busy or after a reply newer than `turnAt`, or when
  its tab is gone; usage and edited files copied onto the card each tick. Running cards become Review on launch.
  Send back: idle tab → type + recheck idle + Enter; no tab → `--resume <session>` with the note, same model/effort.
  Done cards are dropped after 30 days. **Own branch** (default; autopilots always): Start makes
  `<repo>/.pointsman/worktrees/<id>` on `pointsman/<id>` (excluded via `.git/info/exclude`), the agent runs there;
  Accept/Remove end its agent, commit leftovers, remove the worktree; branches are never deleted (Done shows a
  copyable merge command). Git runs with hooks and fsmonitor off. Diff: `git diff --no-ext-diff --no-textconv <base> --` + untracked, run with
  `core.fsmonitor=false`, capped at 8 MB / 400 KB shown. Run log: `runlog.ts`, transcript found by `<session>.jsonl`
  under the projects dir, last 4 MB.
- **Autopilots**: `isDue` (board-rules): enabled, today matches the cadence, time passed, and not run since that slot
  (nor created/re-enabled after it). Due ones file + start a card from the tick. Only while Pointsman runs.
- **Assistant:** started on launch in the dock (`claude --model sonnet --effort medium --name 'Pointsman assistant'
  --append-system-prompt …`). "Ask the assistant" types the request into it and presses Enter (or starts it with the
  request as its first task). In demo mode agents never start; a made-up transcript is shown (`DEMO_ASSISTANT_TEXT`).
- **Go:** main walks the agent's parent processes; if one is a dock shell it returns `{ptyId}` and the UI switches
  to that tab; else Terminal/iTerm tab by tty, else `open -a <app>` (`focus.ts`).
- **Advisor rules** (`advisor.ts`, prices as of 2026-11): Haiku 5.5 low for small mechanical jobs; Sonnet 5.5 medium
  by default (everyday coding); Opus 5.5 high for multi-file refactors, migrations, architecture, hard debugging;
  Fable 5.2 high for long, from-scratch or research work. "careful/thorough/production/critical" adds one effort
  level, capped at xhigh. Keyword rules, not a model call: cheap, offline, predictable.
- **Live screens:** a wall tile for an agent running in a dock tab (session pid == tab pid, true for everything
  started from Pointsman because agents are exec'd) shows Screen / Steps. Screen = `LiveScreen.tsx`: a read-only
  xterm copy from `openMirror()` in `termRegistry.ts`, at the tab's own columns (replayed from the last 200k chars of
  output, resized with the tab) and scaled down with CSS to the tile; click opens the real tab.
- **Orders** (`sessions.send` → `sendToSession` in `focus.ts`): typed into a dock tab (pty write), a Terminal tab
  (`do script … in tab`, plus an empty one to submit) or an iTerm session (`write text`), found by tty. Refused unless
  the agent is the foreground process of its terminal (`ps -o stat` has "+"), so text can't reach a shell prompt;
  refused for the desktop app (no way to type into it). Text: control characters become spaces, max 2000 chars.
  Each tile tracks its last order: Sending → Sent, waiting → Delivered once it appears as your message in the agent's
  history (`isDelivered` in `monitor.ts`), or "hasn't shown up yet" after 20 s (busy, or a prompt is waiting).
- **End agent** (stop button on rows and tiles; not for desktop-app agents): `sessions.end` shows a native
  confirmation in main, then SIGTERM to the agent (resumable with `claude --resume`); a dock agent's tab closes.
- **Ports:** `lsof -nP -iTCP -sTCP:LISTEN` parsed by `parseLsof`; command/cwd/agent per pid cached 30 s; the agent is
  found by walking the program's parent processes to a live session pid. `ports.stop` re-lists, only accepts a pid
  that holds a port, asks natively, then SIGTERM. Demo mode shows `DEMO_PORTS` and never stops anything.
- **Battalions**: a named group of teams with one objective (`Battalion`, `Team.battalion`, `RadarSnapshot.battalions`;
  New team has an optional battalion field). Lieutenants in a battalion message each other as `lieutenant@<team id>`
  (`otherTeam` in team-rules.ts, `deliverAcross` in teams.ts, same battalion only). Teams show grouped by battalion
  on both Agents layouts (list and wall). The commander's report lists battalions first.
- **Agents start as the shell's command** (`shellArgs` in pty.ts: `$SHELL -l -i -c 'exec claude …'`), not typed into
  a shell: typing raced shell startup and long team instructions lost their Enter (found in a real team test).
- New tabs get a scrubbed environment (`cleanEnv` in pty.ts drops every `CLAUDE*` / `ANTHROPIC_*` variable): when
  Pointsman itself is launched from inside an agent session, agents it starts would otherwise inherit that host's
  session id, messaging socket and token and never register as their own session (no `~/.claude/sessions/<pid>.json`).
- The commander runs in Pointsman's data folder, not `~`: the agent asks to trust the home folder again every session.
- Team inbox: only newline-terminated lines count (`completeLines`); an empty inbox used to count as one line and the
  first message was skipped.
- A team member with no session 15 s after its tab started shows "Needs you in its tab" (`isAskingInTab`): the agent's
  first-run "trust this folder?" question in a new folder looks exactly like that. Pointsman never answers it.
- Transcript history (journeys, task lists) is read incrementally (`history.ts`, `history-keep.ts`): ~1.6 ms per
  update on a 120 MB transcript instead of ~414 ms; state pruned with the other caches.
- `site/`: the landing page (has a "The board" section, `#taskboard`; the id `board` belongs to the hero's signal box) (static, no build: `python3 -m http.server --directory site`). Concept: the visitor is the
  commander at a railway signal box; the hero is a working toy (agents on lines, a stuck one lights a lamp, pull a
  lever to send a stamped order, points switch on a file clash, teammates message each other). Railway palette
  (stone, green enamel, cream, brass) + the one signal colour; Overpass. Sections: what it does (timetable), chain of
  command, private by design, how it works, FAQ, download sign. Checked in Chrome at 1440/1024/390, dark, reduced
  motion; not checked in Safari. Not hosted yet.
- `marketing/`: messaging, GitHub copy, launch posts, demo script, og-image (no vendor name anywhere).
- **Teams** (`src/main/teams.ts` state + routing, `team-rules.ts` pure rules + tests; UI `components/Teams.tsx`,
  `NewTeamDialog.tsx`, `teams.ts`): a team = a lieutenant agent with a mission + up to 4 soldiers, all dock tabs started
  by main (announced to the renderer over `pty:created`). Each member gets standing instructions (`memberPrompt`,
  passed as `AgentStart.system`, main-only) naming the roster (`<data>/teams/<id>/roster.md`, rewritten on change) and
  the inbox (`inbox.jsonl`) where members (and the commander) append `{"from","to","text"}` or, lieutenant only,
  `{"from","spawn":"<task>"}`. Each tick Pointsman reads new lines, `decide`s (auto: deliver; ask: wait for the user;
  guards hold loops, > 6/min floods, ended targets, a 5th soldier) and types delivered messages stamped
  "[Message from X (role) via Pointsman]", only when the target's session is idle (else queued). Team state is in
  memory. Stop team asks natively then kills every member.
- **Commander / lieutenants / soldiers.** The docked assistant is the **Commander** (`src/main/commander.ts`): every 5
  ticks Pointsman writes `situation.md` (all agents by project: state, session id, stuck reason, last step, tasks,
  edited files, clashes) to its data folder (`app.getPath('userData')`, `-demo` suffix in demo mode; never ~/.claude),
  and reads `proposals.jsonl`, where the commander appends `{"sessionId","text","reason"}` lines. Valid proposals for
  live sessions ride on the snapshot (`RadarSnapshot.proposals`) and show as **From the commander** at the top of
  Agents (list and wall, `components/Orders.tsx`) with Send (goes through `sessions.send`, same safety checks) and
  Dismiss (`commander.dismiss` removes the line). The commander never types into a session itself. **Lieutenant** =
  one status line per project (`lieutenant.ts projectStatus`, problems first), computed, not another agent.
- Safety (review fixes): the window never navigates (dropped files/links are ignored); orders and team messages are
  typed only when the target's session is `idle` (never into a permission menu); Quit asks before ending dock agents;
  a session counts only if its process started at the file's `procStart` (`isSameProcess`, guards reused pids); a
  missing folder is an error, not `~`; GitHub search errors surface.
- IPC argument checks now live in `src/main/ipc-validate.ts` (pure); `ipc.ts` only wires handlers.
- **Copy brief** (`brief.ts` + tests, `components/CopyBrief.tsx`; on opened rows and wall tiles): a markdown handoff
  note per agent (folder, branch, state, last request marked as the user's own words, its task list, files touched,
  last reply marked as the agent's unchecked claim) to paste into another agent. Agents' task lists (`plans.get`,
  polled every 10 s in `hooks.ts usePlans`, shared via `PlansContext`) show in opened rows and as "tasks 3/5 done" on
  tiles. The assistant's standing prompt now says to name who said anything it relays.
- **⌘K command box** (`components/Palette.tsx`, ranking in `palette.ts`, commands in `paletteItems.ts`): go to / end
  agents, actions, views, open / stop ports, resume recent sessions.
- **Ended recently** (under the Agents list, `components/RecentSessions.tsx`; `src/main/recent.ts listRecent`): sessions
  from the last 7 days that aren't running (≤ 30, mtime-cached; 30 real sessions in ~50 ms). Resume opens a dock tab
  with `claude --resume <uuid>` in its folder (`AgentStart.resume`, uuid-checked in ipc.ts).
- **Menu-bar menu** (`trayMenu.ts` + index.ts): Needs you (click jumps to the agent), Working, Open, New agent…, Ports,
  Quit; rebuilt only when it changes. Window commands go over `ui:command`.
- App hooks live in `hooks.ts` (toast, inventory, ports, recent); the top-bar summary in `components/Summary.tsx`.
- Menu bar: app icon + number of agents that need you. A macOS notification fires when an agent starts waiting or gets
  stuck (`alerts.ts`, not on the first tick, not while Pointsman is focused); clicking it opens the window.
- Keys (App.tsx, capture phase so terminals don't swallow them): ⌘K find anything, ⌘N new agent, ⌘1-5 views, ⌘J dock, ⌘T terminal.
- Design: a field command post, flat 2D. Tokens in `styles/app.css` (olive drab `--enamel`, khaki `--brass`, cream,
  iron, field-paper ground, one `--signal`); the dressing (olive top bar, stencil labels, shield unit patches, lamps,
  key buttons, iron dock head) in `styles/signalbox.css`; wall/teams/dialog/palette/orders in their own files.
  Dark strips rescope tokens locally (`.topbar`, `.dock-head`, `.mon-tile`). Terminals keep their own paper theme.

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
                                                                     ├─ github.ts   gh search, trending, install command strings
                                                                     ├─ focus.ts    Go (jump to a session's tab/app) + New agent (macOS)
                                                                     ├─ pty.ts      dock terminals, agent command line (agentCommand), assistant prompt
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
- Token usage: assistant lines carry `message.{id, model, usage}` with `input_tokens`, `output_tokens`,
  `cache_read_input_tokens`, `cache_creation_input_tokens`. One reply is logged as several lines (one per
  content block) with the same id and identical usage, so count each id once; skip `model: "<synthetic>"`.
  `src/main/usage.ts` reads each transcript once, then only appended bytes (`SessionView.usage`). Cost
  estimates are renderer-side (`src/renderer/src/cost.ts`, list prices as of 2026-11).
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
- **One place** (v0.3): terminals came back as a dock beside the list, so the owner can work without switching
  apps. Desk, Board, Journey and Today stay removed (git history before v0.2).
- **Model advice is rules, not an LLM call:** offline, free and instant; the assistant handles fuzzy questions.
- **Design:** field command post, flat 2D, one signal colour (see `styles/app.css` and `styles/signalbox.css`).
- **Demo mode** exists so README screenshots never show real work.

## Known gaps

- Go was checked by reading the real process tree (Terminal.app → tty, desktop app → `/Applications/Claude.app`)
  and unit tests; the AppleScript tab switch and New agent were not clicked end to end in a live window yet.
- Desktop-app sessions: Go brings the app forward; it can't open the specific conversation.
- Other terminals (VS Code, Ghostty, Warp) only come to the front, no tab selection.
- Unused leftover: `plans.get` (no screen uses agent task lists since v0.2).
- The assistant starts a real agent session on every launch (closing its tab stops it; the dock offers to restart).
- "Ask the assistant" types into the agent's prompt; if the assistant is mid-reply the text queues as its next message.
- Trending = repos *created* in the window, sorted by stars (GitHub has no trending API).
- Stuck detection is heuristic: 3 failed tool calls in a row, or one file edited 5× in 20 steps.
- Missing tools aren't filtered by frequency (one-off typos show up).
- Skill usage counts only `Skill` tool calls and slash commands; plugins that work through hooks look unused.
- Cards without "Own branch" (or outside git) diff "everything in the folder since the card started".
- A card's worktree starts without node_modules / .env; its agent sets up what it needs. Its live session shows on
  the Agents list under the card id as project.
- Autopilots only run while Pointsman is open (no launchd job); a missed day catches up once on next launch.
- Demo board cards are snapshot-only; their buttons fail with "That card is gone."
- Send back checks idle from the 2 s snapshot; the recheck before Enter narrows but doesn't close that gap.
- At 1280 px the top bar wraps the summary and the Demo badge onto two lines.
- Installers 1.1.0 build with `npm run build:mac` (`dist/Pointsman-1.1.0-{arm64,x64}.dmg`), unsigned; not attached to a GitHub release yet.

- Orders: a tiny gap between the foreground check and the typing (if the agent quits in that moment the text
  reaches the shell). Terminal/iTerm ask for Automation permission the first time.

## Next steps (suggested order)

1. Owner tries v0.2 on real sessions: does Go land on the right tab? Fix what's off.
2. Owner tries the dock + assistant daily: does "Ask the assistant" land well? Tune `ASSISTANT_PROMPT`.
3. Menu-bar dropdown listing who needs you (today the tray only opens the window).
3. Hooks adapter: instant updates and approve/deny from the app.
4. Packaged `.dmg` + GitHub release.
