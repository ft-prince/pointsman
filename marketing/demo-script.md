# Pointsman: 45-second demo

A screen recording for the README, Product Hunt gallery, X and the landing page.

## Setup

```bash
POINTSMAN_DEMO=1 npm run dev
```

- Demo mode only. It shows made-up projects (`shop-api`, `landing`, `garden-app`), never real work, and never starts a real agent.
- Window about 1440 × 900, light mode, dock on the right. Hide desktop icons and the Dock. Turn on Do Not Disturb.
- Record at 60 fps. Export 1920 × 1200 (or 1080p with a light crop). Cursor visible, slight highlight on clicks.
- On-screen text: the app's own type (system sans, or Overpass), ink `#1c1b19` on a `#f5f4f1` band at the bottom, one word at most in signal `#d9441f`. No animated emoji, no swooshes.
- Voice-over: one calm voice, unhurried. About 100 words total. Music optional: soft, low, no drop.

## Shot list

| Time | Shot | On-screen text | Voice-over |
|---|---|---|---|
| 0:00–0:04 | Black, then the logo (the signal-box lever and red lamp) on warm off-white. Fade into the Agents list. | **Pointsman** | "Five coding agents. One of you." |
| 0:04–0:10 | Agents list, grouped by project. Slow push-in on the top rows: *new hero section* and *watering reminders* (waiting, red lamp), *refund webhooks* (stuck: "3 failed tool calls in a row"). | Who needs you comes first. | "Pointsman shows who's working, who's stuck, and who's waiting for you. Only those are in colour." |
| 0:10–0:15 | Hover *new hero section*, click **Go**. The dock tab for that agent comes forward. | One click to the right tab. | "Press Go and you're in that agent's tab." |
| 0:15–0:22 | Switch List → **Wall**. Tiles stream steps. Click into the *refund webhooks* tile's order box, type `Run the tests`, press Enter. Status goes Sending → Sent. | A live wall. Orders on every tile. | "The Wall shows every agent live. Type an order and it goes straight to that one." |
| 0:22–0:28 | Back to the list. **From the commander** card at the top: "Order the rows by (created_at, id)…" with its reason. Cursor hovers **Send**, clicks. | The commander proposes. You decide. | "A commander reads the whole desk and proposes orders. Nothing goes out until you press Send." |
| 0:28–0:35 | Open the **Teams** tree: lieutenant, soldier-1, soldier-2 on "Ship cursor pagination for orders". Message log scrolls: "Tests fail on duplicate created_at…" then the lieutenant's reply, each stamped with its sender. Toggle Auto → Ask. | Teams that talk. Every line signed. | "Or put agents in a team. They message each other, and every message says who sent it." |
| 0:35–0:40 | ⌘2 **Ports** (3000, 5173, 5432, 8080 with the agent that started each), then ⌘K, type `shop`: agents, ports and a session to resume. Cost per agent visible on a row. | Ports. Costs. ⌘K. | "Ports, costs, and one box to find anything." |
| 0:40–0:45 | Pull back to the full window, then cut to the logo and URL on warm off-white. Red lamp blinks once. | **One calm desk for every coding agent you run.** Free · open source · nothing leaves your Mac. github.com/ft-prince/pointsman | "Pointsman. Free, open source, and nothing leaves your Mac." |

## Notes for the edit

- Keep cuts on the beat of the voice, not the music.
- If the clip runs silent (X autoplay, Product Hunt), the on-screen lines carry the story by themselves. Keep them on screen ≥ 2 seconds each.
- Short cut (15 s) for X: shots 0:04–0:10, 0:15–0:22, 0:40–0:45.
- Never record a non-demo session. Check the title bar and the dock tabs show only demo names before exporting.
