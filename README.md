<p align="center">
  <img src="assets/logo-lockup.svg" alt="Pointsman" width="300" height="64">
</p>

<p align="center"><strong>A control desk for your coding agents.</strong></p>

<p align="center"><img src="assets/screenshot-desk.png" alt="The Pointsman desk: departures sign, monitor with live sessions, laptop console, office whiteboard, personal cork board, toolbox" width="900"></p>

<p align="center">
  <img src="assets/screenshot-board.png" alt="Board: split-flap departures and the rail drawing with a conflict" width="440">
  <img src="assets/screenshot-journey.png" alt="Journey: a session drawn as a route with a held leg" width="440">
</p>

<p align="center"><sub>Screenshots use the built-in demo data (<code>POINTSMAN_DEMO=1</code>).</sub></p>

Pointsman watches every coding-agent session on your machine, terminal or desktop app, and shows who's working on which file, who's stuck, who needs you, and when two agents are about to edit the same file. Named after the railway pointsman who switches the tracks so trains don't collide.

## What's on the desk

| Part | What it does |
|---|---|
| **Desk** | Home. A 2D drawing of your desk; every object opens a part of the app. |
| **Board** | Split-flap departures board of live sessions, plus a rail drawing where files are stations and conflicts are marked. |
| **Journey** | Each session drawn as a route: your prompts are stations, the agent's work runs between them, and loops are marked as "held". |
| **Today** | Office whiteboard and a personal cork board: your checklist and each agent's own task list. Start an agent on a task in one click. |
| **Toolbox** | Installed skills, plugins and MCP servers, with how often you used them. Tools your agents tried to run that aren't installed. Search GitHub for more. Installs are typed into the console and only run when you press Enter. |
| **Console** | Built-in terminals. Start an agent in any folder. |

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
