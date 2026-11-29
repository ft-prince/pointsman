<p align="center">
  <img src="assets/logo-lockup.svg" alt="Pointsman" width="300" height="64">
</p>

<p align="center"><strong>A control desk for your coding agents.</strong></p>

<p align="center"><img src="assets/screenshot-agents.png" alt="Pointsman: agents grouped by project on the left, the assistant docked on the right" width="900"></p>

<p align="center">
  <img src="assets/screenshot-new-agent.png" alt="New agent: a model and effort recommendation for the task" width="600">
</p>

<p align="center"><sub>Screenshots use the built-in demo data (<code>POINTSMAN_DEMO=1</code>).</sub></p>

Pointsman watches every coding-agent session on your machine, terminal or desktop app, and shows who's working on which file, who's stuck, who needs you, and when two agents are about to edit the same file. Named after the railway pointsman who switches the tracks so trains don't collide.

## How it works

- **One window.** Your agents on one side, a dock with an always-on assistant and your terminals on the other. Drag the dock to the left, right or bottom, resize it, or hide it.
- **Agents, grouped by project.** The ones waiting for you or stuck come first, and they're the only things in colour. Each row shows the model it runs on.
- **Wall.** Switch Agents from List to Wall for a wall of live tiles, like a CCTV wall: every agent's latest steps, errors and replies as they happen. Type an order into a tile (or tap Continue, Run the tests, Explain what you're doing) and it goes straight to that agent, in the dock, Terminal or iTerm.
- **Go.** Takes you to that agent: its dock tab, its Terminal or iTerm tab, or its app window.
- **New agent.** Pick a folder, describe the task, and Pointsman recommends a model (Haiku, Sonnet, Opus, Fable) and effort (low to max), with the reason and the price. Change either if you like; the agent starts in the dock.
- **End an agent** with the stop button next to Go. Pointsman asks first; the agent's work is saved and you can pick it up later.
- **Ports.** Every port open on your Mac, which program and project it belongs to, and which agent started it. Open it in your browser or stop it.
- **Discover.** What's new on GitHub (plugins, skills, MCP servers, coding agents), and one box to find something for a task: ask the assistant, search GitHub, or search Google.
- **The assistant** finds plugins and tools, says which model fits a task, and shows you the install command. It waits for your yes before installing anything.
- **Tools.** Installed skills, plugins and MCP servers with how often you used them, and tools your agents tried to run that aren't installed.
- **Menu bar** shows how many agents need you (click it to jump straight to one), and a notification tells you the moment one starts waiting or gets stuck.
- **⌘K** finds anything: an agent, a port, a view, an action, or a session to resume.
- **Ended recently.** Agents you ended or closed in the last week, each one click from picking up where it left off.
- **Dark mode** follows your Mac.
- **Keys:** ⌘K find anything, ⌘N new agent, ⌘1–⌘4 Agents, Ports, Discover, Tools, ⌘J show or hide the dock, ⌘T new terminal.

## Private by default

- Pointsman reads the session files your agent CLI already keeps in your home folder.
- No account, no telemetry.
- Network only when you ask: GitHub search and trending through your `gh` CLI, and Google searches that open in your browser.

## Run it

```bash
npm install
npm run dev              # run the app with hot reload
```

```bash
npm test                 # tests
npm run typecheck        # type check
POINTSMAN_DEMO=1 npm run dev   # made-up demo data, handy for screenshots
```

macOS is the first target. Windows and Linux builds are available via `npm run build:win` and `npm run build:linux`. They are untested.

## How it works

- Polls the agent's local session files every 2 seconds.
- Reads only the tail of each session log for the live view.
- Reads the whole log only when you open a journey.
- Anything it can't parse is skipped.

## Roadmap

- Push updates via agent hooks instead of polling.
- Approve risky commands from the app.
- Adapters for more coding agents.
- A 3D desk.

## License

MIT. See [LICENSE](LICENSE).
