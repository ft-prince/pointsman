# Working on Pointsman

Read this first, then `docs/HANDOFF.md` (where things stand) and the latest entries in `docs/LOG.md`
(what happened most recently). Those two files are how agents and people hand work to each other here.

## The rule: every step leaves a trace

After each meaningful step (a feature, a fix, a decision, a dead end worth knowing about):

1. **Append an entry to `docs/LOG.md`.** Newest at the bottom, using the format at the top of that file:
   what you did, why, what you checked, what's next or still open.
2. **Update `docs/HANDOFF.md`** if the step changed the state: architecture, data formats, decisions,
   known gaps, next steps. HANDOFF is always "the truth right now"; LOG is the history.
3. **Commit.** A pre-commit hook (`.githooks/pre-commit`) rejects commits that change code without a
   `docs/LOG.md` entry. `npm install` turns it on. Bypass only for pure typo fixes: `git commit --no-verify`.

Write for someone who has never seen this repo: name files, give exact commands, say what you verified.

## Commands

```bash
npm install                    # also enables the git hook
npm run dev                    # app with hot reload
POINTSMAN_DEMO=1 npm run dev   # made-up data (use for screenshots; never screenshot real sessions)
npm test                       # vitest
npm run typecheck              # node + web
npx eslint src                 # lint (prettier runs through eslint: npx eslint --fix src)
npx electron-vite build        # production build into out/
```

All four checks (test, typecheck, lint, build) must pass before a commit.

## Where things live

| Path | Owns |
|---|---|
| `src/shared/types.ts`, `src/shared/api.ts` | the contract between backend and UI. Change it deliberately and note it in LOG |
| `src/main/` | backend: reads the agent's local files, IPC, terminals (node-pty), GitHub search, demo data |
| `src/preload/` | exposes `window.pointsman` (the API in `api.ts`) to the UI |
| `src/renderer/src/` | the UI: `screens/` (Agents, Discover, Toolbox), `components/` (Dock, Terminal, NewAgentDialog), `advisor.ts` (model/effort picks), `styles/app.css` |
| `docs/` | HANDOFF and LOG |
| `assets/` | logo, README screenshots |

When several agents work at once, split by these folders and agree on `src/shared/` first.

## Rules

- **Brand:** the product name is Pointsman. README, repo description, topics, commit messages and UI copy
  never name the underlying agent vendor. Code may reference its folder and CLI where it has to
  (`~/.claude`, the `claude` command). No `Co-Authored-By` trailers in this repo.
- **Local first:** the only network use is what the user asks for: GitHub search/trending through `gh`, and Google
  searches that open in their own browser. Never send session contents anywhere.
- **Never run installs for the user.** Pointsman copies suggested commands to the clipboard. The docked assistant is
  an agent session in a visible terminal; its standing instructions (`ASSISTANT_PROMPT` in `pty.ts`) make it show
  the command and wait for the user's yes.
- **Never write to the agent's folder** (`~/.claude`); Pointsman only reads it.
- TypeScript strict, no `any`, validate every IPC argument in `src/main/ipc.ts`, files under 400 lines,
  pure logic in testable modules (`radar.ts`, `journey.ts`, `toolbox-parse.ts`) with tests next to them.
- Keep it simple: no abstraction with one implementation, no config nobody asked for.
