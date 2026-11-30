# Pointsman: messaging

The voice: the pointsman himself. Short sentences. Calm, a little dry, never loud.
He throws the points so trains don't collide. That's the whole job, and he's good at it.

Words we don't use: revolutionary, supercharge, unleash, game-changer, 10x, magic, seamless.
We never name the company behind the agents. We say "coding agents" or "your agent CLI".

---

## One-line pitch (≤ 12 words)

**One calm desk for every coding agent you run.**

## Three alternative taglines

1. Many agents. One signal box.
2. See who's working, who's stuck, who needs you.
3. I throw the points. Your agents don't collide.

## 25-word description

Pointsman is a free, open-source Mac app for people who run several coding agents at once. See who's working, stuck or waiting, and jump straight there.

## 50-word description

Pointsman is a free, open-source control desk for your Mac. It watches every coding agent you run, shows who's working, stuck or waiting for you, and warns when two touch the same file. Jump to any agent, send it an order, or watch them all on a live wall. Nothing leaves your Mac.

---

## Three key benefits, one proof each

| Benefit | Proof |
|---|---|
| **You stop babysitting terminals.** The agents that need you come first, and they're the only thing in colour. | A menu-bar count and a Mac notification fire the moment an agent starts waiting or gets stuck. Click it and you land on that agent's tab. |
| **You run more agents without losing the thread.** | The Wall shows every agent's latest steps, errors and replies live, like a CCTV wall. Type an order into any tile and it goes straight to that agent. |
| **Nothing leaves your Mac.** | Pointsman only reads the session files your agent CLI already keeps in your home folder. No account, no telemetry. The network is used only when you search GitHub or Google yourself. |

---

## Who it's for

- Developers who keep three, five, ten coding agents running in Terminal, iTerm or the desktop app.
- People who've come back to a terminal to find an agent waited forty minutes for a "yes".
- Anyone who has watched two agents edit the same file at the same time.
- Tinkerers who want agents to work as a team (a lieutenant and a few soldiers) and still see every message.

## Who it's not for

- You run one agent at a time and you're happy. You don't need a signal box for one train.
- You want a hosted dashboard for a whole company. Pointsman is a single-Mac, single-person app.
- You need Windows or Linux today. Builds exist, but they're untested.
- You want a new agent. Pointsman doesn't replace yours. It watches, routes and asks.

---

## FAQ: the six objections

**Does it send my code or sessions anywhere?**
No. Pointsman reads the session files your agent CLI already writes to your home folder, and it never writes there. No account, no telemetry, no server. The only network calls are the ones you ask for: GitHub search through your own `gh` CLI, and Google searches that open in your browser.

**What does it cost?**
Pointsman is free. The model advice is a set of plain rules, not a model call, so it costs nothing. Two things do use your agent plan: the docked assistant (the commander) and any agents or teams you start. They're ordinary agent sessions, and Pointsman shows tokens and an estimated cost for each one so you can see where it goes.

**Which agents does it work with?**
Today: one popular terminal agent CLI and its desktop app, the one that keeps its sessions as files in your home folder. If you run it in Terminal, iTerm, the desktop app or Pointsman's own dock, Pointsman sees it. Adapters for more agents are on the roadmap.

**Is there a Windows version?**
Mac first. Windows and Linux builds can be made from the repo (`npm run build:win`, `npm run build:linux`), but nobody has tested them yet. Reports and fixes are welcome.

**Isn't a team of agents that message each other on "auto" a bit risky?**
It's fenced in. Every message is stamped with who sent it. A message is typed only when the receiving agent is idle, never into a permission prompt. Guards hold loops, floods (more than 6 messages a minute), messages to ended agents and a fifth soldier. Switch a team to Ask and every message waits for your Send. Stop team ends every member, after asking you. And the commander only proposes orders. You approve each one.

**Is it really free? What's the catch?**
MIT licence, on GitHub. No paid tier, no sign-up, no "pro" features held back. The catch: it's young. There's no packaged `.dmg` yet, so you run it from source with `npm install` and `npm run dev`.
