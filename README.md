<p align="center">
  <img src="assets/logo-lockup.svg" alt="Pointsman" width="300" height="64">
</p>

<p align="center"><strong>A control desk for your coding agents.</strong></p>

<p align="center"><img src="assets/screenshot-agents.png" alt="Pointsman: agents grouped by project, the ones that need you marked, a Go button on each" width="900"></p>

<p align="center">
  <img src="assets/screenshot-open.png" alt="An agent opened in place: what you asked, what it did, its last reply" width="440">
  <img src="assets/screenshot-tools.png" alt="Tools: missing tools, skills with usage, plugins" width="440">
</p>

<p align="center"><sub>Screenshots use the built-in demo data (<code>POINTSMAN_DEMO=1</code>).</sub></p>

Pointsman watches every coding-agent session on your machine, terminal or desktop app, and shows who's working on which file, who's stuck, who needs you, and when two agents are about to edit the same file. Named after the railway pointsman who switches the tracks so trains don't collide.

## How it works

- **One list.** Every running agent, grouped by project. The ones waiting for you or stuck come first, and they're the only things in colour.
- **Go.** Takes you to that agent's own terminal tab (Terminal, iTerm) or its app window. Pointsman doesn't copy your terminal; it sends you to it.
- **Open a row** to see what you last asked, what it did since, and its last reply.
- **Two agents on one file** shows up as a warning under that project.
- **New agent** opens a Terminal window in the folder you pick and starts the agent there.
- **Menu bar** shows how many agents need you.
- **Tools** (the wrench): installed skills, plugins and MCP servers with how often you used them, tools your agents tried to run that aren't installed, and GitHub search. Install commands are copied for you to paste; nothing runs on its own.

## Private by default

- Pointsman reads the session files your agent CLI already keeps in your home folder.
- No account, no telemetry.
- The only network call is GitHub search, and only when you ask for it. It uses your `gh` CLI.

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
