# Pointsman: launch posts

Repo: https://github.com/ft-prince/pointsman
All screenshots and clips come from demo mode (`POINTSMAN_DEMO=1 npm run dev`). Never post real sessions.

---

## Show HN

**Title**

```
Show HN: Pointsman – a Mac control desk for running several coding agents at once
```

**First comment**

```
Hi HN. I run five or six coding agents most days, across Terminal, iTerm and a desktop app. The work was fine. The coordination wasn't: an agent would wait forty minutes for a "yes" in a tab I wasn't looking at, or two would quietly edit the same file.

Pointsman is the signal box I wanted. It reads the session files the agent CLI already keeps in your home folder (read-only, every 2 seconds, tails only) and shows:

- who's working, who's stuck, who's waiting for you (only those are in colour)
- when two agents touch the same file
- a live "wall" of every agent's latest steps; type an order into a tile and it goes to that agent
- Go: one click to the right Terminal/iTerm tab, dock tab or app window
- tokens and an estimated cost per agent
- every listening port, which agent started it, and a Stop button
- ⌘K for everything, a menu-bar count, a notification when one starts waiting

The experimental part: a commander agent reads a situation report and proposes orders, which you Send or Dismiss. And teams: a lieutenant plus up to 4 soldiers that message each other through Pointsman. Each message is stamped with who said it and typed only when the receiver is idle. Guards hold loops and floods. There's an Ask mode where every message waits for you.

Local-first: no account, no telemetry. The only network use is GitHub search via your own gh CLI, and Google searches that open in your browser.

Caveats: macOS only for now (Windows/Linux builds exist but are untested). It reads one agent CLI's files today; adapters for others are on the roadmap. No .dmg yet, so it's npm install && npm run dev. Electron + node-pty, MIT.

Try it without your own sessions: POINTSMAN_DEMO=1 npm run dev.

I'd love to hear how you run several agents today, and what breaks first.
```

---

## Product Hunt

**Name:** Pointsman

**Tagline (≤ 60 chars)**

```
One calm desk for every coding agent you run
```

(44 characters.)

**Description**

```
Pointsman is a free, open-source Mac app for people who run several coding agents at once. See who's working, stuck or waiting for you. Jump to any agent, send it an order, watch them all on a live wall, see what each one costs. A commander proposes orders you approve. Nothing leaves your Mac.
```

**First comment (maker)**

```
Hi Product Hunt.

A pointsman works in a signal box and throws the points so two trains never meet on the same track. That's the job I wanted done for my coding agents.

Once you run more than two or three, the agents aren't the problem. You are: you miss the one waiting for a yes, and you don't notice two editing the same file. Pointsman puts them all on one desk:

• Needs-you first, and the only thing in colour
• A live wall of every agent, with an order box on each tile
• Go: one click to that agent's tab or window
• Cost per agent, every open port, ⌘K for everything
• A commander that proposes orders. You press Send or Dismiss.
• Teams: a lieutenant and soldiers that message each other, every line stamped with who said it

It only reads files already on your Mac. No account, no telemetry. Free and MIT licensed.

It's young: Mac only, run from source for now. Tell me what you'd want on the desk next.
```

---

## X / Twitter thread (6 posts, each < 270 characters)

**1/6**

```
I run five coding agents at once. The agents were fine. I wasn't.

One waited 40 minutes for a "yes" in a tab I never looked at. Two edited the same file.

So I built a signal box. It's called Pointsman. Free, open source, Mac. (1/6)
```

**2/6**

```
Pointsman reads the session files your agent CLI already keeps on your Mac.

It shows who's working, who's stuck, who needs you. Only the ones that need you are in colour.

Two agents on one file? You'll see it before they collide.
```

**3/6**

```
The Wall: every agent as a live tile, like a CCTV wall. Latest steps, errors, replies.

Type an order into a tile. It goes straight to that agent, in its own Terminal, iTerm or dock tab.

Or press Go and land in that tab.
```

**4/6**

```
A commander agent reads a situation report of all your agents and proposes orders.

It never types into a session itself. You press Send or Dismiss.
```

**5/6**

```
Teams: a lieutenant and up to 4 soldiers that message each other through Pointsman.

Every message is stamped with who said it. Delivered only when the receiver is idle. Loops and floods are held. Ask mode makes each one wait for you.
```

**6/6**

```
Also: cost per agent, every open port and who started it, ⌘K, a menu-bar count.

No account. No telemetry. Nothing leaves your Mac.

MIT. Try the demo: POINTSMAN_DEMO=1 npm run dev

github.com/ft-prince/pointsman
```

---

## LinkedIn

```
Running one coding agent is easy. Running five is a coordination job.

That's where I kept slipping. Not on the code. On the traffic. An agent waits forty minutes for a "yes" in a tab I'm not looking at. Two agents edit the same file. I lose track of which one is doing what.

So I built Pointsman, a free, open-source control desk for the Mac. It's named after the railway pointsman, who throws the points so trains don't collide.

What it does:
• Shows every coding agent on your Mac: who's working, who's stuck, who needs you
• Warns when two agents are about to edit the same file
• A live wall of every agent, where you can type an order to any of them
• One click to jump to an agent's terminal tab or window
• Tokens and estimated cost per agent
• A commander agent that proposes orders. You approve each one.
• Teams of agents that message each other, every message stamped with who sent it

It's local-first. It reads files that are already on your Mac. No account, no telemetry, nothing sent anywhere.

It's early (Mac only, run from source), and I'd like feedback from anyone who runs several agents a day.

github.com/ft-prince/pointsman
```

---

## Reddit: r/macapps

Post as a self-post. Say up front it's your own app and it's free. Answer questions in the thread.

**Title**

```
[Open source] Pointsman – a free Mac app to keep track of several coding agents at once
```

**Body**

```
I made this, it's free and MIT licensed, no account, no telemetry.

If you run coding agents in Terminal or iTerm, you've probably come back to a tab to find one waiting for an answer for half an hour. I had five running and kept missing them, so I built a small Mac app to watch them.

What it does:

- Lists every agent session on your Mac, grouped by project. The ones waiting for you or stuck come first.
- Menu-bar count of agents that need you, plus a notification when one starts waiting.
- "Go" jumps to the right Terminal/iTerm tab or app window.
- A live wall of all agents. You can type a short order into a tile and it's sent to that agent (only when the agent is idle, never into a permission prompt).
- Shows every listening port and which agent started it, with Open and Stop.
- Estimated cost per agent.
- ⌘K to find anything. Dark mode follows the system.

Privacy: it only reads the session files the agent CLI already keeps in your home folder. Network is only used if you search GitHub or Google from inside the app.

Limits, honestly: macOS only, it supports one agent CLI today (more on the roadmap), and there's no .dmg yet. You run it from source with npm. Built with Electron.

Repo and screenshots: https://github.com/ft-prince/pointsman

Happy to answer questions, and bug reports are very welcome.
```
