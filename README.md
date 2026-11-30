<p align="center">
  <img src="assets/logo-lockup.svg" alt="Pointsman" width="300" height="64">
</p>

<p align="center"><strong>A control desk for your coding agents.</strong></p>

<p align="center"><img src="assets/screenshot-agents.png" alt="Pointsman: agents grouped by project on the left, the assistant docked on the right" width="900"></p>

<p align="center"><img src="assets/screenshot-board.png" alt="The board: cards in Todo, Running, Review and Done, with cost per project and an autopilot" width="900"></p>

<p align="center">
  <img src="assets/screenshot-new-agent.png" alt="New agent: a model and effort recommendation for the task" width="600">
</p>

<p align="center"><sub>Screenshots use the built-in demo data (<code>POINTSMAN_DEMO=1</code>).</sub></p>

Pointsman watches every coding-agent session on your machine, terminal or desktop app, and shows who's working on which file, who's stuck, who needs you, and when two agents are about to edit the same file. Its board lets you hand work to agents like to teammates: file a task, an agent takes it on its own branch, and it comes back to you for review. Named after the railway pointsman who switches the tracks so trains don't collide.

## The board

- **File a card.** Describe a task and pick a folder; start it now or leave it in Todo. Its agent opens in a dock tab, on the model and effort the task needs.
- **Your inbox.** When the agent stops, the card moves from Running to Review on its own, and the Board tab counts what's waiting. Nothing is Done until you accept it.
- **Handoffs that keep the context.** Open a card for its changes (the git diff since it started) and its full run log: every prompt, command, error and reply. Accept it, or send it back with a note and the same agent picks up where it stopped.
- **Its own branch.** In a git project each card works in its own worktree on branch `pointsman/<card>`, so cards side by side never touch your files or each other's. Accepting keeps the work on that branch; merging is up to you (the card copies the command).
- **Autopilots.** Repeat work every day, on weekdays or once a week: each run files a card, starts it on its own branch and lands in Review. They run while Pointsman is open.
- **Cost** per card, per project on the board, and per project on the Agents list.

## Everything else

- **One window.** Your agents on one side, a dock with an always-on assistant and your terminals on the other. Drag the dock to the left, right or bottom, resize it, or hide it.
- **Agents, grouped by project.** The ones waiting for you or stuck come first, and they're the only things in colour. Each row shows the model it runs on.
- **Wall.** Switch Agents from List to Wall for a wall of live tiles, like a CCTV wall: every agent's latest steps, errors and replies as they happen. Type an order into a tile (or tap Continue, Run the tests, Explain what you're doing) and it goes straight to that agent, in the dock, Terminal or iTerm.
- **Go.** Takes you to that agent: its dock tab, its Terminal or iTerm tab, or its app window.
- **New agent.** Pick a folder, describe the task, and Pointsman recommends a model (Haiku, Sonnet, Opus, Fable) and effort (low to max), with the reason and the price. Change either if you like; the agent starts in the dock.
- **End an agent** with the stop button next to Go. Pointsman asks first; the agent's work is saved and you can pick it up later.
- **Ports.** Every port open on your Mac, which program and project it belongs to, and which agent started it. Open it in your browser or stop it.
- **Discover.** What's new on GitHub (plugins, skills, MCP servers, coding agents), and one box to find something for a task: ask the assistant, search GitHub, or search Google.
- **The assistant** finds plugins and tools, says which model fits a task, and shows you the install command. It waits for your yes before installing anything.
- **Squads.** A team is a lieutenant agent with a mission that calls in up to four soldier agents; they message each other through Pointsman, stamped and only at the prompt. Battalions put several teams under one objective.
- **Skills and tools.** Installed skills, plugins and MCP servers with how often your agents used them, and tools they tried to run that aren't installed.
- **Copy brief.** A handoff note for any agent (folder, branch, task list, files, its last words) to paste into another.
- **Menu bar** shows how many agents need you (click it to jump straight to one), and a notification tells you the moment one starts waiting or gets stuck.
- **⌘K** finds anything: an agent, a port, a view, an action, or a session to resume.
- **Ended recently.** Agents you ended or closed in the last week, each one click from picking up where it left off.
- **Dark mode** follows your Mac.
- **Keys:** ⌘K find anything, ⌘N new agent, ⌘1–⌘5 Agents, Board, Ports, Discover, Tools, ⌘J show or hide the dock, ⌘T new terminal.

## Private by default

- Pointsman reads the session files your agent CLI already keeps in your home folder, and never writes there.
- The board lives in one file in Pointsman's own data folder. Card worktrees sit in `.pointsman/` inside your repo, kept out of `git status` by the repo's local exclude file.
- No account, no telemetry.
- Network only when you ask: GitHub search and trending through your `gh` CLI, and Google searches that open in your browser.

## Get it

Download the `.dmg` for your Mac (Apple silicon `arm64` or Intel `x64`) from [Releases](https://github.com/ft-prince/pointsman/releases). It isn't signed yet: the first time, open it from System Settings → Privacy & Security → Open Anyway.

## Run from source

```bash
npm install
npm run dev              # run the app with hot reload
```

```bash
npm test                 # tests
npm run typecheck        # type check
POINTSMAN_DEMO=1 npm run dev   # made-up demo data, handy for screenshots
```

`npm run build:mac` builds both Mac installers into `dist/`. macOS is the first target. Windows and Linux builds are available via `npm run build:win` and `npm run build:linux`. They are untested.

## Under the hood

- Polls the agent's local session files every 2 seconds.
- Reads only the tail of each session log for the live view.
- Reads the whole log only when you open a journey or a card's run log.
- A card moves to Review when its agent is back at its prompt after working, or its tab ends.
- Anything it can't parse is skipped.

## Roadmap

- Push updates via agent hooks instead of polling.
- Approve risky commands from the app.
- Adapters for more coding agents.
- Autopilots that run while Pointsman is closed.
- A 3D desk.

## License

MIT. See [LICENSE](LICENSE).
