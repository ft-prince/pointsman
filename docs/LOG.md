# Log

Every step, newest at the bottom. Format:

```
## YYYY-MM-DD · short title
- Did: what changed (files)
- Why: the reason or the request
- Checked: tests / typecheck / lint / build / what you looked at
- Next: what's open, or "nothing"
```

## 2026-11-29 · Idea and research
- Did: scoped a local "control desk" for coding-agent sessions. Searched GitHub for prior art.
- Why: the owner runs several agent sessions (terminal + desktop app) and loses track of them.
- Checked: launchers/GUIs are crowded (vibe-kanban ~29k★, opcode ~22k★, claudecodeui ~15k★,
  claude-squad ~9k★); file-conflict warnings, stuck detection and history-based skill/tool suggestions
  had nothing above ~20★. Decided to lead with those and observe existing sessions.
- Next: prototype.

## 2026-11-29 · v0 radar
- Did: Electron + React + TS scaffold (electron-vite). `src/main/radar.ts` (lights, stuck, collisions),
  `sources.ts` (reads `~/.claude/sessions` + transcript tails), a card grid UI, a menu-bar tray.
- Why: prove the data is there. It is: session files carry `status` busy/idle and a `name`.
- Checked: 8 tests; launched against 6 real sessions (2 terminal, 4 desktop).
- Next: real design, more screens.

## 2026-11-29 · Name, contract, parallel build
- Did: named it Pointsman ("signalbox" was already an agent tool on GitHub). Wrote `src/shared/api.ts`
  as the backend/UI contract. A backend agent built `history.ts`, `toolbox*.ts`, `github.ts`, `pty.ts`,
  `ipc.ts`, `demo.ts`; the UI was designed in parallel. A third agent made the logo, README, LICENSE
  and the GitHub repo.
- Why: owner asked for design + backend at the same time, and the repo started early.
- Checked: backend smoke test against real data: 237 skills, 2 plugins, 6 MCP, 5 missing tools,
  journey in 44 ms, PTY echo. node-pty's `spawn-helper` needed `chmod +x` (now in postinstall).
- Next: finish UI.

## 2026-11-29 · v0.1 screens (commit 08bc4ad)
- Did: Desk, Board, Journey, Today, Toolbox, Console. Design system in `src/renderer/src/styles/`.
  Fixed desk objects that were inline spans (zero size), moved the mug and lamp, set conflict notes to
  session names. Demo screenshots in `assets/`.
- Why: owner's brief: MechForAll-style hardware look + engineering drawings, a desk with Mac, monitor,
  keyboard, mouse, office whiteboard and personal board; run commands; show plugins.
- Checked: 28 tests, typecheck 0 errors, lint clean, build ok; Playwright screenshots of every screen in
  demo and real mode, shell command run in the console. README/description/commits checked for the
  vendor name: none.
- Next: see HANDOFF "Next steps".

## 2026-11-29 · Handoff docs and log rule
- Did: `AGENTS.md` (how to work here), `docs/HANDOFF.md` (current state), this log, and
  `.githooks/pre-commit` that blocks code commits without a LOG entry; `npm install` enables it
  (`prepare` script sets `core.hooksPath`).
- Why: owner wants every step saved so any other agent can pick up the work.
- Checked: hook rejects a code-only commit and accepts one with a LOG entry.
- Next: nothing.

## 2026-11-29 · Redesign proposal: "Needs you" + agent lanes
- Did: static mockup `docs/design/mockup.html` with images `docs/design/mockup-{agents,popover,today}.png`.
  Agents screen = "Needs you" list (one sentence + one button each) above agent lanes (each agent's steps
  left→right: ⚑ you asked, ○ read, ● edited, ▢ ran, ✗ failed, pulsing dot = now); clicking a lane opens its
  steps in place with the agent's last reply and a nudge box. Menu-bar popover shows only "Needs you" +
  "Working". Today = one list with Office/Personal filters + agents' plans with progress bars. Terminal
  becomes a bottom drawer; nav cut to Agents · Today · Toolbox; ⌘K command box.
- Why: owner found the v0.1 UI confusing and blocky (six screens, six visual languages, split-flap tiles,
  heavy panels, abstract rail drawing).
- Checked: rendered with Playwright at 2× and reviewed; mockup uses made-up data only.
- Next: owner approves or adjusts the mockup, then rebuild the renderer around it (keep the backend and
  `src/shared/api.ts` as is; the desk scene becomes optional or goes).

## 2026-11-29 · v0.2: one list instead of six screens
- Did: rebuilt the renderer. `screens/Agents.tsx` (projects → agents, needs-you first, Go, open a row for
  last prompt/steps/reply, file-clash warning), `screens/Toolbox.tsx` restyled (a helper agent), `styles/app.css`
  (new design, replaces base/desk/drawing/flap/screens.css), `components/Icon.tsx`, `format.ts` (+ tests).
  Deleted Desk, Board, Journey, Today, Console screens and their components. Backend: `src/main/focus.ts`
  (+ tests) and contract `sessions.focus` / `sessions.startAgent` in `src/shared/api.ts`, preload, `ipc.ts`
  (pid comes from main's own snapshot, cwd must be a directory, demo mode no-ops). Tray shows the
  needs-you count. Demo journeys now differ per agent. README, AGENTS map, old mockup removed.
- Why: owner: "so confusing so bulky"; wants one place that says which agent needs them and gets them there.
- Checked: 37 tests, typecheck, eslint, `electron-vite build` all pass. Ran the built app with
  POINTSMAN_DEMO=1 and captured it over the DevTools protocol at 1280×820 and 960×640 (list, opened row,
  Tools): nothing clipped. Real process tree read for one terminal and one desktop session.
- Next: owner tries Go on real sessions; see HANDOFF next steps.

## 2026-11-29 · v0.3: dock with terminals and assistant, model advisor, Discover
- Did: one-place workspace. `components/Dock.tsx` (+ `dockLayout.ts`): tabs for the assistant and terminals, left /
  right / bottom by dragging the grip or 3 buttons, splitter resize, hide; remembered. `termRegistry.ts`,
  `components/Terminal.tsx`, `useTerminals.ts` (xterm per tab, light theme; assistant started once on launch, picks
  up running shells after a reload). `advisor.ts` (+13 tests) and `components/NewAgentDialog.tsx`: live model/effort
  recommendation with reason and price, overrides; starts `claude --model --effort --name 'task'` in the dock.
  `screens/Discover.tsx` + `github.ts trending()` (+13 tests): task box (ask assistant / GitHub / Google) and GitHub
  trending by topic and range. Model id per session from the transcript (`radar.ts`, shown on rows). Contract:
  `ModelAlias`, `Effort`, `AgentStart`, `PtyInfo.pid/kind`, `FocusResult`, `discover.*`; `sessions.startAgent`
  removed (agents start in the dock). Go returns `{ptyId}` for agents running in a dock tab. Demo mode never starts
  real agents (made-up assistant transcript). Two helper agents built the advisor/dialog and Discover in parallel;
  a fresh reviewer checked the diff.
- Why: owner wants everything in one place: terminals, a always-on helper session that finds plugins and installs
  them on request, trending tools, and advice on which model and effort to use.
- Checked: tests, typecheck, eslint, build pass; demo app captured at 1440×900 and 1280×820: agents + dock right,
  dock bottom, New agent dialog, Discover with live GitHub trending. Model guidance taken from the current model
  table (prices 2026-11). CLI flags verified with `claude --help` (`--model`, `--effort`, `--name`,
  `--append-system-prompt`).
- Review fixes (fresh reviewer): agents start with `exec` so quitting one ends its tab and "Ask the assistant" can
  never type into a bare shell; closed tabs can't be resurrected by late output; task/name control characters become
  spaces and a leading "-" is dropped (no CLI option injection); trending rethrows gh failures so the page says so;
  close/ask use fresh state and one assistant start at a time; splitter handles pointercancel.
- Next: owner uses it daily; tune `ASSISTANT_PROMPT` and advisor keywords from real tasks.

## 2026-11-29 · Fix: New agent dialog overflowed with long folder paths
- Did: `styles/dialog.css` keeps the folder select inside the dialog (width 100%, ellipsis, no sideways scroll);
  options read "name · ~/path" (`folderLabel` in `format.ts`, + test), full path on hover.
- Why: owner's screenshot: a long path pushed the field and the Choose button out of the dialog.
- Checked: tests, typecheck, lint; demo build with an injected long path: field stays inside, text ends in "…".
- Next: nothing.

## 2026-11-29 · Auto model and effort in New agent
- Did: `components/NewAgentDialog.tsx`: "Auto" is the first, default choice for model ("Picks Sonnet") and effort
  ("Auto (medium)"), following `advise()` live as you type; picking a model or effort overrides only that one; picking
  Auto again goes back. Replaces the "Use recommendation" button. Summary reads "Auto picks: …" / "Auto would pick: …".
- Why: owner: "that thing should be auto".
- Checked: tests, typecheck, lint; demo build: "Fix a typo in the README" → Auto picks Haiku, low.
- Next: nothing.

## 2026-11-29 · Notify when an agent needs you
- Did: `src/main/alerts.ts` (+ 4 tests): sessions that moved into waiting/stuck since the last 2 s tick, worded for a
  notification. `index.ts` shows a macOS notification for each (click opens the window); none on the first tick (no
  burst at launch) and none while the Pointsman window is focused.
- Why: owner wants one place without watching it; the menu-bar number alone is easy to miss.
- Checked: tests, typecheck, lint. Not seen live: demo data never changes state; needs a real agent to finish a turn.
- Next: owner confirms the notification shows (macOS may ask to allow notifications for the app the first time).

## 2026-11-29 · Keyboard shortcuts
- Did: `App.tsx`: ⌘N new agent, ⌘1/⌘2/⌘3 Agents/Discover/Tools, ⌘J show/hide the dock, ⌘T new terminal; listened
  in the capture phase so a focused terminal doesn't swallow them; off while the dialog is open. Shown in tooltips
  and the README.
- Why: owner wants to work fast from one place; mouse-only was slow.
- Checked: tests, typecheck, lint; demo build: keys sent to the focused terminal switched views, toggled the dock and
  opened the dialog.
- Next: nothing.

## 2026-11-29 · Monitor: watch every agent live and give it orders
- Did: contract `FeedItem`, `SessionView.recent`, `SendResult`, `sessions.send`. `radar.ts feedItems()` (+ test):
  last 15 steps per session from the transcript tail (skips meta lines, command wrappers, thinking).
  `focus.ts sendToSession()` (+ `isForeground` test): types into a dock tab, Terminal tab or iTerm session by tty,
  only if the agent is the foreground process; `ipc.ts` validates the order (≤ 2000 chars, control chars → spaces).
  `screens/Monitor.tsx` + `monitor.ts` (+ tests) + `styles/monitor.css` (a helper agent): tile wall, needs-you first
  with a signal outline, live feed with fade-in, quick orders, order box; desktop tiles point to Go. View at ⌘2.
  Demo feeds in `demo.ts`.
- Why: owner: "monitoring my agents like CCTV and giving orders to them".
- Checked: 84 tests, typecheck, lint, build; demo build at 1600×1000: wall renders, an order shows "Sent". Real
  process check: the Terminal agent is `S+` (foreground), desktop agents have no tty. Not tried: a real order into
  Terminal (needs the owner's Automation permission). The drive disconnected mid-step; App.tsx wiring was redone.
- Next: owner sends a real order to a Terminal agent and to a dock agent.

## 2026-11-29 · Fix: Go and orders didn't reach Terminal agents
- Did: `focus.ts ps()` now passes one `-o field=` per column. `-o ppid,comm=` still printed a "PPID" header, so the
  parent walk read the header as data: no app found, Go ran `open -a PPID`, orders were refused. New
  `focus.process.test.ts` runs the real `ps` on the test process (fails if a header sneaks in).
- Why: owner: "the order didn't reach my terminal agent". The dev log showed `open -a PPID`.
- Checked: tests, typecheck, lint. End to end on this Mac: a throwaway Terminal tab running `cat` received
  "hello from pointsman" via `sendToSession`; in raw mode the tab got `hello from pointsman^M^M` (text + Enter, then a
  harmless second Enter), which is what an agent's prompt needs to submit. Windows closed afterwards.
- Next: owner retries an order and Go on a real Terminal agent.

## 2026-11-29 · One Agents view: List or Wall
- Did: removed the separate Monitor tab; Agents has a List / Wall switch (`components/LayoutSwitch.tsx`, remembered
  as `pointsman.agentsLayout`). List gets a title row; the wall's header says "Agents" with All / Needs you + the
  switch. Views back to Agents · Discover · Tools (⌘1-3). New list/wall/check icons.
- Why: owner asked to rethink the UI; the same agents in two tabs repeated the "confusing" problem.
- Checked: tests, typecheck, lint; demo build screenshots of both layouts with the dock open.
- Next: order delivery status.

## 2026-11-29 · Order delivery status
- Did: `screens/Monitor.tsx` OrderBar: Sending… → "Sent “…”. Waiting for it to show up in its history…" →
  "Delivered: it got “…”" (when the order appears as a `you` line in the agent's feed), or after 20 s "hasn't shown
  up yet… check with Go". `isDelivered()` in `monitor.ts` (+ 2 tests). Replaces the bare "Sent".
- Why: owner's order didn't arrive and the UI couldn't tell them; now delivery is proven from the agent's own history.
- Checked: tests, typecheck, lint; demo build: a quick order shows the waiting line (demo agents never receive it).
- Next: owner sends a real order and sees "Delivered".

## 2026-11-29 · Token usage and cost estimates (data side)
- Did: `src/main/usage.ts`: pure `usageFromLines` (dedupes by message id, skips non-claude models) and
  `mergeUsage`; `sessionUsage(path)` reads a transcript once in 4 MB chunks, then only appended complete lines
  (restarts if the file shrinks, one read in flight per path). `sources.ts` attaches `usage` to each SessionView
  (`toView` stays pure). `src/renderer/src/cost.ts`: `PRICES` (longest model-id prefix wins), `totalTokens`,
  `costOf`, `formatTokens`, `formatCost`. Demo sessions got varied usage. No UI uses it yet.
- Why: owner wants to see what each agent costs.
- Checked: `usage.test.ts` (dedupe, missing fields, synthetic, merge, incremental reads with a partial last line,
  truncation) and `cost.test.ts`; npm test, typecheck, eslint on the touched files. Read-only run on the newest
  real transcript (35 MB): 177 replies, first read 64 ms, next read 0 ms; repeated lines of one id never differed.
- Next: show tokens/cost on the agent card and wall (renderer work).

## 2026-11-29 · Live screens on the wall
- Did: `termRegistry.ts` keeps the last 200k chars of each tab's output and `openMirror()` opens a read-only xterm
  copy at the tab's own size (follows its resizes). `components/LiveScreen.tsx` scales the copy to the tile and
  slides it to keep the cursor line (the agent's prompt) in view; click opens the real dock tab. Wall tiles for
  agents running in a dock tab (session pid == tab pid; agents are exec'd) get Screen / Steps. Demo: `demo-live.ts`
  (split out of demo.ts, which was over 400 lines) adds a demo session per agent tab so the live screen shows in demo
  mode, with "home" instead of the real home folder's name.
- Why: owner asked for everything from the last round: watching agents like CCTV, with their real screens.
- Checked: tests, typecheck, lint, build; demo build: the assistant's tile shows its screen, following the cursor.
  Agents typed into a dock shell by hand (not exec'd) still show Steps only.
- Next: nothing.

## 2026-11-29 · Filters for GitHub results
- Did: contract `RepoSort`, `REPO_LANGUAGES`, `RepoFilter`; `toolbox.search` and `discover.trending` take an optional
  filter (ipc.ts validates sort/language against lists, stars 0..1M; trending days 0 = any time). `github.ts repoArgs()`
  builds the gh args for both (+ tests). `components/RepoFilters.tsx`: Sort (most stars / recently updated / most
  forks), Stars (any / 10+ / 100+ / 1k+), Language, and for Trending Created (week / month / 3 months / any time).
  One filter state in Discover for both search and Trending; changing it re-runs the search.
- Why: owner: GitHub results were only "famous and stars"; wanted filter options.
- Checked: tests (124), typecheck, lint, build; `gh search repos ... --stars ">=100" --language Go --sort updated`
  works; demo build: Recently updated + 100+ + This month lists fresh plugins.
- Next: nothing.

## 2026-11-29 · Fix: opened rows showed markup and raw tool names
- Did: `format.ts` `cleanPrompt` (pasted blocks → "[pasted text]", markup tags dropped) and `toolsSummary` /
  `toolDisplayName` ("mcp__Server__browser_batch" → "browser batch", counts merged) (+ tests); used in the opened row.
- Why: owner's screenshot showed `<pasted_content id=…>` and long `mcp__…` names in "You asked" / "It then".
- Checked: tests, typecheck, lint.
- Next: nothing.

## 2026-11-29 · End agents, and a Ports view
- Did: contract `PortInfo`, `sessions.end`, `ports.list/stop`. `ipc.ts registerStops`: native confirmation sheets in
  main, then SIGTERM (agents: terminal/dock only; ports: only a pid that holds a listed port). End button (stop icon)
  on list rows and wall tiles; a dock agent's tab closes after. `src/main/ports.ts` (+ tests incl. a real-socket smoke
  test) and `screens/Ports.tsx` + renderer `ports.ts` (+ tests) by a helper agent; App polls ports every 10 s, nav
  shows the count; "Open" opens http://localhost:<port> (index.ts now allows that). Demo ports in `demo-live.ts`.
  Agent name column widened so tokens/cost fit.
- Why: owner: "an option to stop and close it" and "show how many ports are running, stop them, and which app".
- Checked: tests (143+), typecheck, lint, build; real lsof run found 7 ports (postgres, a python server with its
  folder, Chrome, Raycast…) in 55 ms; demo build: Ports view and stop buttons render. Not clicked: the native
  confirmations (they block automation).
- Next: owner tries End on a terminal agent and Stop on a dev server.

## 2026-11-29 · Dark mode
- Did: (helper agent) `styles/app.css` dark tokens under `prefers-color-scheme: dark` (warm near-black, inverted primary
  button, lighter signal with dark text for contrast) and every hard-coded light colour in app/dialog/monitor CSS moved
  to tokens (`--paper`, `--primary-*`, `--backdrop`, `--selection`, …); `termRegistry.ts` dark xterm theme, switched
  live on every terminal and mirror when the system changes; `Logo.tsx` light edge in dark; window background follows
  `nativeTheme` (index.ts).
- Why: owner asked for a better UI; the Mac is often in dark mode.
- Checked: typecheck, tests, lint, build; demo screenshots in dark of Agents, Wall, dialog, Discover, Ports, Tools and
  the dock terminal; light mode unchanged.
- Next: nothing.

## 2026-11-29 · ⌘K, resume recent sessions, menu-bar menu
- Did: contract `RecentSession`, `AgentStart.resume`, `UiCommand`, `recent.list`, `ui.onCommand`. ⌘K box
  (`Palette.tsx`, `palette.ts` + tests, `paletteItems.ts`, `styles/palette.css`). Recent sessions (`src/main/recent.ts`
  + tests, renderer `recent.ts` + tests, `RecentSessions.tsx`; started by a helper agent that hit a usage limit, finished
  and checked here); Resume → `claude --resume <uuid>` in a dock tab (`pty.ts` + test). Menu-bar menu (`trayMenu.ts` +
  tests, index.ts). App split: `hooks.ts`, `components/Summary.tsx` (App back under 400 lines). Demo: `DEMO_RECENT`, and
  the demo dock session shows "~" instead of the real home path.
- Why: owner: "add more features and make the UI better" — one keyboard way to everything, a way back into ended
  agents, and who-needs-me without opening the window.
- Checked: tests, typecheck, lint, build; real recent scan: 30 sessions, all with folder and model, 52 ms (1 ms cached);
  demo build: ⌘K "shop" lists agents, ports and resumable sessions; Ended recently under the list; dark mode. Not
  clicked: the menu-bar menu (native menus block automation).
- Next: owner tries Resume on a real ended session and the menu-bar menu.

## 2026-11-30 · Handoff briefs, task lists, relay marking (branch feat/handoff, worktree ../claudeforus-next)
- Did: `brief.ts` (+ tests) and `CopyBrief.tsx`: "Copy brief" on opened rows (button) and wall tiles (icon) copies a
  handoff note that labels where each fact comes from. `usePlans` + `PlansContext` (hooks.ts): agents' own task lists
  in the opened row (done items struck through) and "tasks N/M done" on tiles. `ASSISTANT_PROMPT`: relayed words must
  name their source.
- Why: feedback from agents the owner runs: no handoff note, no idea which files a peer touches or what's verified vs
  claimed, relayed messages looked like the user's words. Built in a separate worktree so the owner's running app on
  main wasn't disturbed.
- Checked: tests (167), typecheck, lint, build; demo instance on port 9335: opened row shows the task list and Copy brief.
  Not done: clicking Copy brief (would overwrite the owner's clipboard).
- Next: owner merges feat/handoff into main when ready.

## 2026-11-30 · Commander, lieutenants, soldiers (branch feat/handoff)
- Did: `src/main/commander.ts` (+ tests): situation report, proposals inbox, commander prompt; index.ts writes the report
  every 5 ticks and attaches proposals to the snapshot; ipc `commander:dismiss`; dock tab and session name "Commander".
  `components/Orders.tsx` + `styles/orders.css`: "From the commander" with Send / Dismiss on both Agents layouts.
  `lieutenant.ts` (+ 8 tests, helper agent): one status line per project under its header. Demo: a proposal, and its
  own data folder (`Pointsman-demo`) so demo reports never reach a real commander.
- Why: owner: an always-on commander that monitors and orders without affecting sessions, lieutenants per project,
  soldiers per session.
- Checked: tests (178), typecheck, lint, build; demo instance (port 9335): Commander tab, the proposal with Send /
  Dismiss, lieutenant lines; demo situation.md content read back.
- Next: a fresh whole-app review is running; fix what it finds.

## 2026-11-30 · Teams: lieutenants and soldiers that talk (branch feat/handoff)
- Did: contract (`Role`, `TeamMode`, `TeamMember`, `TeamMessage`, `Team`, `RadarSnapshot.teams`, `teams.*`,
  `pty.onCreated`, `AgentStart.system`, `PtyInfo.team`). `team-rules.ts` (+ 7 tests): member prompts, roster, inbox
  parsing (only members / commander; spawn only from the lieutenant), guards. `teams.ts`: create, add soldier, Auto/Ask,
  approve/dismiss, stop, per-tick routing that delivers only to idle targets (else queued). ipc: team handlers (Stop
  asks natively); validators moved to `ipc-validate.ts` (ipc.ts was 401 lines). Commander's report lists teams with
  roster/inbox paths. UI (helper agent): Teams tree, message log with Send/Dismiss for waiting, New team dialog; ⌘K
  "New team"; demo team.
- Why: owner: a tree of agents where soldiers talk, lieutenants order and the commander checks, continuously.
- Checked: tests (204), typecheck, lint, build; demo instance: team tree, Auto/Ask, log with a queued message.
  Not run: a real team of live agents (needs the owner's go; it starts real agent sessions).
- Next: fix the whole-app review findings.

## 2026-11-30 · Whole-app review fixes (branch feat/handoff)
- Did: from a fresh read-only review of the whole app. Main: `will-navigate` blocked + drops ignored (main.tsx);
  `sessions:send` refuses unless the session is idle; Quit confirms when dock agents run; `isSameProcess` checks
  `procStart` against `TZ=UTC ps -o lstart` (+ real-ps test); tick overlap guard; transcript-miss cache (10 s);
  caches pruned when sessions end (`pruneUsage`, tail cache); tighter task-list needles; missing cwd throws; `search()`
  rethrows; notification click jumps to the agent; unnamed sessions take their last prompt as name (+ test).
  Renderer (helper agent): ⌘K highlight by id, stable wall order, LiveScreen measures once per frame, muted text
  ≥ 4.5:1 in light and dark, one `plainError`, shared `CopyButton`.
- Why: owner asked to make the whole app the best it can be; several findings mattered more once teams act on their own.
- Checked: tests (212), typecheck, lint, build; demo wall and list render.
- Next: owner tries a real team and merges feat/handoff when happy. Still open from the review: journey/plans read
  whole transcripts (incremental reading), scrollback lost after closing the window, IPC validator tests.

## 2026-11-30 · Battalions, real team test, launch fix, faster history, marketing kit (branch feat/handoff)
- Did: battalions (contract, routing across a battalion's lieutenants, UI grouping, New team field, commander report);
  Teams on the wall layout too; agents launched as `$SHELL -l -i -c 'exec claude …'` instead of typed (`shellArgs` +
  tests); "Needs you in its tab" for team members stuck before starting (`isAskingInTab` + tests); incremental
  `history.ts` (helper agent; 414 ms → 1.6 ms per update on a 120 MB transcript, equivalence tests); `pruneHistory`
  wired; `marketing/` launch kit (helper agent).
- Why: owner asked for battalions, to test everything for real first, optimise, and marketing.
- Checked: tests, typecheck, lint, build. REAL test (separate instance, its own data folder `--user-data-dir`, throwaway
  folder /tmp/pm-team-test, Haiku low): run 1 found the typing race (lieutenant never started); run 2 after the fix:
  the agent starts, then waits on its own "trust this folder?" question for the new folder, which Pointsman must not
  answer for the user. The test continues once the owner answers it in the test window.
- Next: finish the real test (soldier spawn, messages, report to commander); landing page (helper running).

## 2026-11-30 · Real team test passes end to end (branch feat/handoff)
- Did: four fixes found only by running a real team (separate instance, own `--user-data-dir`, throwaway folder,
  Haiku low): (1) agents launched as the shell's command, not typed (earlier entry); (2) `cleanEnv`: tabs no longer
  inherit agent-host variables (33 `CLAUDE*` vars incl. session id, messaging socket/token, account email) so agents
  register their own session file; (3) `completeLines`: the first inbox message is no longer skipped; (4) the
  commander starts in Pointsman's data folder instead of `~` (home-folder trust is per session). Tests for each.
- Checked: run 4, real agents: lieutenant created hello.txt and asked for a soldier → Pointsman started soldier-1 →
  soldier-1 checked the file and messaged "PASS …" → delivered to the lieutenant (idle) → lieutenant messaged the
  commander "Mission done … verified by soldier-1" (queued only because that test commander sat on the home-folder
  trust question; fixed by (4)). ~20 s, all through the inbox, stamped, logged. Trust questions were answered by the
  owner, never by Pointsman. Test agents stopped and folders removed. tests (all), typecheck, lint, build pass.
- Next: landing page review; owner merges feat/handoff.

## 2026-11-30 · Landing page (branch feat/handoff)
- Did: `site/` (helper agent): a signal-box landing page whose hero is an interactive toy teaching the product (stuck
  agent → lamp → pull the lever → stamped order travels → agent moves; file clash → points switch; team messages hop
  between tracks), chain-of-command section with Auto/Ask and the guards, timetable of features, privacy line,
  how it works, FAQ, download. Railway enamel palette with one signal colour, Overpass. Here: short-desktop media rule
  so the whole control deck fits above the fold at 1440×900; reviewed at 1440×900 and a 375-wide phone viewport.
- Why: owner asked for a unique landing page at the craft level of mechforall.space, not AI-looking.
- Checked: rendered in Chrome desktop and mobile emulation; no vendor or model names in site/. Still rough: a stamp
  token briefly overlaps a label mid-flight; Safari untested; no hosting yet.
- Next: owner reviews the page (`python3 -m http.server 8765 --directory site`) and merges feat/handoff.

## 2026-11-30 · Commander can switch an agent's model
- Did: `src/main/commander.ts`: the situation report now lists each agent's model, and the commander's standing
  instructions say it can switch an agent's model by proposing the order `/model <haiku|sonnet|opus|fable>`; when the
  user presses Send it is typed into that agent's prompt like any order (idle agents only). It also says it can't
  change its own model (the user types /model in its terminal). Test: `commander.test.ts` checks the model line.
- Why: owner asked the docked commander to switch models and it said it couldn't, though orders already reach agents.
- Checked: test, typecheck, lint, build. Not yet tried live: needs the app restarted (main-process change) and a new
  commander. `/effort` left out: not confirmed as a typed command.
- Next: owner restarts the app, starts the assistant, asks it to move an idle agent to another model.

## 2026-11-30 · Army look for the app, flat 2D (branch feat/signal-box-ui)
- Did: restyled the app as a field command post to match the landing page's world, pushed further to army on the
  owner's ask. Tokens in `styles/app.css` (olive drab `--enamel`, khaki `--brass`, cream, iron, field-paper ground,
  one `--signal`); new `styles/signalbox.css` (olive top bar with stencilled mono nav, stencil page titles, shield
  unit patches numbering each project via a CSS counter on `.section.line`, lamps in housings, key buttons, iron
  dock head, dispatch toast). Helper agent A: Wall tiles as olive units with khaki dog-tag name plates on a map grid
  (`monitor.css`), rank insignia star/bar/chevron + battalion flag and bracket (`Icon.tsx`, `Teams.tsx`,
  `teams.css`). Helper agent B: dialogs as field order forms (`dialog.css`), ⌘K as a command console
  (`palette.css`), orders as dispatch slips (`orders.css`), Ports/Discover/Tools as rosters with mono numerals
  (`styles/screens.css`, Ports column headings + pid). Commander icon is now the star (Dock, Orders).
- Why: owner asked for the UI to look like the landing page, "army look", in 2D.
- Checked: test (230), typecheck, lint, build; demo screenshots (POINTSMAN_DEMO=1) of list, wall, teams, dialog,
  palette, ports, discover, tools in light and dark; contrast of cream/khaki/red on olive measured >= 4.5:1 (tile red
  is a lighter #ffa184 on olive).
- Open: Overpass not bundled (system fonts; needs a download the owner approves); the commander's project path shows
  the full demo userData path; tile header crowds the project/model text at narrow widths.

## 2026-11-30 · Map layout: each project a line, agents ride it (branch feat/signal-box-ui)
- Did: a third Agents layout, Map (`screens/FieldMap.tsx`, `styles/fieldmap.css`, placement in `fieldmap.ts` with
  `fieldmap.test.ts`). Each project is a line on an olive board; each agent is a box on its own painted line, placed
  by tasks done (its task list) or else by tokens against the busiest agent; the label under it says which. Projects
  that need you come first; red boxes need you, dashed ones are idle. Click a box for an order slip under the board
  (Go, plus the Wall's order form, now exported as `OrderBar` from `Monitor.tsx`, with delivery confirmation).
  Orders and Teams sit above it like on the Wall (`commandAbove` in `App.tsx`). Layout choice persists (list/wall/map).
- Why: owner asked for the landing page's track view in the app: control the terminals and see how much each worked.
- Checked: test (233), typecheck, lint, build; demo screenshots of the Map in light and dark; boxes stay on the line at
  both ends (anchored by their own width).

## 2026-11-30 · Contrast and polish fixes from a design review
- Did: light `--signal` is now #b83615 (red text passed only 3.4-3.9:1 before; now 5.2 on surface, 4.57 on ground,
  white on it 5.87). New `--signal-on-enamel` #ffa184 (one red for "needs you" on olive: top-bar pill, Wall tiles,
  Map) and `--enamel-hover`, replacing hard-coded values. Map: the selection ring is a box-shadow and the label moved
  down so it no longer covers "32M tokens"; the board is a painted slab (4px radius, hard edge) not a card; the legend
  is plain mono; the project label's hover shows name and folder. Removed the side-bar accents flagged by the design
  hook (advice slip in `dialog.css`, roster sheets in `screens.css`, Map slip, toast): full outlines instead.
- Why: a read-only review by another session measured WCAG fails; the side bars read as AI-made.
- Checked: test (233), typecheck, lint, build. Not re-screenshotted on main.

## 2026-11-30 · Last side-bar accents removed
- Did: ⌘K selected row is outlined instead of a left bar (`palette.css`); commander orders lose their left bar
  (`orders.css`); Map rows are 56px tall so the label under a box has room (`fieldmap.css`).
- Why: the re-measure by the reviewing session passed every contrast fix and pointed at these two remaining side bars.
- Checked: test, lint; no `inset 3px/4px 0 0` side accents left in styles/.

## 2026-11-30 · Fixes from the owner's screenshot of the real app
- Did: (1) `signalbox.css` is imported from `App.tsx` instead of `main.tsx`: the running dev app kept a stale
  `main.tsx` and never loaded it (top bar not olive, no stencils) while component-imported CSS updated fine.
  (2) `markCommander` in `src/main/commander.ts`, applied in the tick (`index.ts`): the commander's own session is
  labelled "Commander" and its "waiting" (it ends replies with a question) shows as idle, so "need you", the tray,
  notifications and the Map stop counting it. Tests in `commander.test.ts`.
- Checked: test (235), typecheck, lint, build. Needs an app restart (main-process change).

## 2026-11-30 · Mac installers
- Did: `electron-builder.yml` cleaned of template leftovers (camera/microphone usage strings, example.com publish URL,
  linux maintainer); DMGs per chip named `Pointsman-<version>-<arch>.dmg`; developer-tools category.
  `npm run build:mac` builds `dist/Pointsman-1.0.0-arm64.dmg` and `-x64.dmg` (~135 MB each). Unsigned and not
  notarized (no Developer ID on this Mac), so macOS asks the user to allow it in Privacy & Security on first open.
- Checked: both apps carry node-pty prebuilds for darwin arm64 and x64, spawn-helper executable; launched the packaged
  arm64 app in demo mode with its own data folder: window renders, a terminal opens.
- Note: `npm run build:mac` rewrites `out/`, which stops a running `npm run dev`; restart it afterwards.
- Next: owner decides whether to publish a GitHub release (the landing page's Download links point at /releases).

## 2026-11-30 · New logo and app icon
- Did: the mark keeps the turnout and signal lamp, now on an olive shoulder patch with a khaki edge
  (`assets/logo.svg`, copied to `site/assets/logo.svg`; `components/Logo.tsx` draws the same; README lockup
  `assets/logo-lockup.svg` in stencil caps). `build/render-icon.sh` renders it with headless Chrome into
  `build/icon.png`, `build/icon.icns` (all sizes via iconutil) and `resources/icon.png` (window/tray).
- Checked: looked at the 1024 icon; lint, typecheck; rebuilt both DMGs with it.

## 2026-12-01 · Board, autopilots, cost per card and project, full run log
- Did: the owner wants Pointsman to work like a shared task board for agents (issues assigned to agents, review
  before done), kept local. New **Board** view (⌘2; Ports/Discover/Tools are now ⌘3-5):
  - Cards in Todo / Running / Review / Done (`screens/Board.tsx`, `components/CardDetail.tsx`, `styles/board.css`,
    helpers `board.ts` + test). New card = the New agent dialog in card mode (`kind="card"`: Add to Todo / Start now).
  - Main: `src/main/board.ts` (state, saved to `<userData>/board.json`, sync write via temp + rename; a broken file
    is kept as `board.json.bak`), pure moves in `board-rules.ts` + tests. Start spawns a dock agent tab with the card
    as its task and records HEAD. Every tick `follow` moves a running card to Review when its agent is idle after
    being busy (or replied after the turn started: a quick turn can fall between two ticks), or its tab ended.
    Cards that were running when Pointsman quit come back in Review ("Pointsman restarted").
  - Review: Changes = `git diff` since the start commit + untracked files (`src/main/git.ts`, execFile, no external
    diff/textconv/fsmonitor, output capped; test against a real temp repo). Run log = every step of the session's
    transcript (`src/main/runlog.ts`, last 4 MB, ≤ 2000 steps, works for ended sessions; test). Accept → Done.
    Send back types your note into its idle agent (rechecked before Enter; notes starting with / ! # refused), or
    resumes the session with the same model/effort if its tab ended.
  - **Autopilots**: daily / weekdays / weekly at HH:MM (`components/NewAutopilotDialog.tsx`, `isDue` in
    board-rules). When due (and Pointsman is open) they file and start a card; model/effort from the advisor.
    Not run for a slot before they were created or turned back on (`enabledAt`).
  - Cost: per card (on the card and its detail), board total and per project (top of Board), and per project on the
    Agents list heads. Board tab shows how many cards wait for review.
  - Contract: `Card`, `NewCard`, `Autopilot`, `NewAutopilot`, `Cadence`, `CardDiff`, `RadarSnapshot.cards/autopilots`;
    API `board.*`, `autopilots.*`, `log.get`. IPC split: `ipc-board.ts`, `ipc-teams.ts` (moved out of `ipc.ts`),
    `ipc-util.ts` (`logged`, `confirm`); validators `newCard`, `newAutopilot`, `cardNote` (+ first `ipc-validate.test.ts`).
    `components/TopBar.tsx` + `views.ts` taken out of App.tsx (both App and ipc.ts were over 400 lines).
  - Demo: `demo-board.ts` shows a card in every column (snapshot only; their buttons don't work in demo).
- Why: owner pointed at a board-style agent workspace on GitHub and asked for "board, cost, autopilots, and the rest
  you think" (run log was my pick).
- Checked: test (267), typecheck, lint, build. Screenshots of the Board (light) and an opened card (dark) in demo.
  Real end to end twice with a Haiku card in this repo: Start → Running → Review ("Finished") on its own in < 5 s,
  Send back → Running → Review, diff and run log read, Accept, Remove; a double Start spawned one tab and refused the
  second; a "/help" note was refused. A reviewer pass found a double-start race, quick turns stuck in Running,
  Enter without a recheck, untrusted git config, lost writes on quit, re-enabled autopilots firing at once: all fixed.
- Next: owner tries a real card and an autopilot. Open: autopilots only run while Pointsman is open; the diff shows
  everything in the folder since the start, including other agents' or your own changes there.

## 2026-12-01 · Each card in its own git worktree
- Did: New card has "Own branch" (on by default; autopilot cards always). In a git folder, Start makes a worktree
  at `<repo>/.pointsman/worktrees/<card id>` on branch `pointsman/<card id>` from HEAD (`addWorktree` in
  `src/main/git.ts`), adds `/.pointsman/` to the repo's own `.git/info/exclude` (never committed), and runs the
  agent there with standing instructions to commit on that branch and not merge/rebase/push. Diff reads the
  worktree; once closed, `base..branch`. Accept and Remove close it (`closeWorktree`: end its agent, commit leftovers
  with --no-verify, `git worktree remove`); the branch is never deleted. Done cards show the branch and copy a
  `git -C <repo> merge <branch>` command (copied, never run). All of Pointsman's git calls now run with
  `core.hooksPath=/dev/null` (worktree add would run the repo's post-checkout hook). Card fields `isolate`,
  `worktree`, `branch`; `NewCard.isolate` (validated). Fixed "It's asking you something" showing on Review cards.
- Why: the board's diff mixed everything in a folder (parallel cards, your own edits); owner said "do what's best".
- Checked: test (268; `git.test.ts` builds a real repo: worktree, clean main status, exclude line, diff, close keeps
  the work on the branch, main folder untouched, second worktree for one card refused), typecheck, lint, build.
  Live with a Haiku card in this repo: the agent started in the worktree with no folder-trust question (the repo's
  trust covers it), created and committed a file on its branch, card went to Review on its own; the diff showed only
  that file; my uncommitted edits in the main folder never appeared in it; Accept removed the worktree and kept the
  commit on the branch. Test branch deleted afterwards.
- Next: a fresh worktree has no node_modules / .env: agents that need them install or copy them (their choice,
  visible in the tab). Live sessions in a worktree show under the card id as project on the Agents list.

## 2026-12-01 · Landing page: the board, inbox, handoffs, squads, skills
- Did: `site/index.html`: new section "The board" (`#taskboard`, in the top nav): file a card, your inbox (Review
  and the tab count), handoffs that keep the context (changes, run log, Send back, Copy brief), its own branch,
  autopilots. "Teams and battalions" is now "Squads"; new timetable row "Skills and tools" (Tools screen); cost
  covers cards and projects; the FAQ on typing into agents mentions autopilots. Only what the app does today.
- Why: owner (relayed by the commander) asked the site to show the new inbox, handoffs, squads and skills.
- Checked: served `site/` locally, screenshots of the new section in light and dark at 1440 px. The id `board` was
  already the hero's signal box (`app.js`), so the section uses `taskboard`.
- Next: README and docs, version bump, installers.

## 2026-12-01 · README for the board
- Did: `README.md`: a "The board" section (cards, inbox, handoffs, own branch, autopilots, cost), squads, skills and
  Copy brief in "Everything else", ⌘1–⌘5, where the board and worktrees live under "Private by default", a "Get it"
  section for the DMGs (unsigned: Open Anyway), `npm run build:mac`, the second "How it works" renamed "Under the
  hood". New `assets/screenshot-board.png` (demo data, 1440 wide, dock hidden so no vendor command is in the shot).
- Why: the owner asked README and docs to match the new features.
- Checked: no vendor name in README or site (`grep -i`). Noticed: at 1280 px the app's top bar wraps the summary and
  the Demo badge onto two lines (not fixed here).
- Next: version bump and installers.

## 2026-12-01 · Version 1.1.0, leaner installers
- Did: version 1.1.0 (`package.json`, `package-lock.json`; `electron-builder.yml` takes the version from there and
  names the DMGs `Pointsman-<version>-<arch>.dmg`). `electron-builder.yml` now leaves repo-only files out of the
  app: `docs/`, `site/`, `marketing/`, `assets/`, `.githooks/`, `.impeccable/`, `.pointsman/` (card worktrees) and
  `AGENTS.md` / `CLAUDE.md`. The 1.0.0 app.asar carried all of them (and with them the vendor's name).
- Why: owner asked to bump the version and builder config and rebuild the installers.
- Checked: nothing at runtime reads those folders (only a comment in `Logo.tsx` mentions `assets/logo.svg`; the icon
  comes from `resources/` and `build/`).
- Next: `npm run build:mac`, check the asar contents.

## 2026-12-01 · Mac installers 1.1.0 built
- Did: `npm run build:mac` → `dist/Pointsman-1.1.0-arm64.dmg` (133 MB) and `dist/Pointsman-1.1.0-x64.dmg` (137 MB).
  Unsigned, not notarized (no Developer ID on this Mac): users allow it once in Privacy & Security.
- Checked: app.asar holds only LICENSE, node_modules, out, package.json, resources (no docs/site/agent notes);
  Info.plist version 1.1.0; node-pty prebuilds for darwin arm64 and x64 in both apps; the packaged arm64 app
  launched in demo mode and its Board showed all four columns and six cards.
- Next: owner decides whether to attach the DMGs to a GitHub release (the site's Download points at /releases).
