# CrowdFlow

CrowdFlow helps event organizers compare staffing plans before the doors open. Enter your event, draw the venue, watch a simulated crowd, and see how to share the same staff between stations for shorter waits.

This is a working prototype. **Try it:** https://crowdflow-wil6.onrender.com

For a plain-language explanation of what the site does and how, read [How CrowdFlow works](HOW_IT_WORKS.md).

## What it does

- **Event setup:** attendance, length, arrival pattern, staff, service times and how many visitors use each station
- **Venue editor:** add, drag and delete entrances, exits, walls, tables and displays, plus places from a catalog: staffed stations, self-service places such as restrooms, places to stay such as booths and seating, and scheduled talks
- **Simulation:** people arrive alone or in groups, choose stations, walk around obstacles at their own pace, wait in line, get served and leave
- **3D view:** watch the same simulation in 3D, from an orbiting camera, from overhead or walking through the room. The top view and the 3D view show one run, so they always match
- **Results:** waits, longest line, people served per hour and people not finished
- **Compare staffing:** tests ways to split the same staff and recommends the best one
- **Accounts and sharing:** keep plans on every device, share a view-only link, and invite people to edit

## Run it on your computer

You need Node.js 22 or newer.

```bash
npm install
```

In one terminal, start the database. It can run locally without a Convex account:

```bash
npx convex dev
```

In a second terminal, start the website, then open the address it prints:

```bash
npm run dev
```

Checks: `npm test`, `npm run lint` and `npm run build`.

## Put it online

`render.yaml` describes the site for [Render](https://render.com). The build also deploys the [Convex](https://convex.dev) functions.

1. In the Convex dashboard, create a project and generate a **production** deploy key.
2. In Render, create a Blueprint from this repository.
3. Paste the key into Render as `CONVEX_DEPLOY_KEY`. Never put it in this repository.

## How the simulation works

- Each group randomly decides which stations to visit, using the share you set for each one. They visit at least one, in order. Each station has one first-come, first-served line.
- About half of arrivals are one person. The rest are groups of two to four.
- Routes use A* pathfinding on a half-meter grid, with six variations so people don't all follow one track.
- Groups include children and older adults, stay together and walk at the pace of their slowest member, from 0.7 to 1.8 meters per second. Some pause on the way.
- People slow down in crowded areas, using Weidmann's relation between crowding and walking speed.
- Each station can serve people one at a time or a whole group in one turn.
- Giving up on long lines is optional and off at first. People who give up count as not finished.
- **Lifelike visitors** (on for new plans, and can be turned off) gives each group its own traits and its own random stream from the seed. People judge lines by how they look, leave lines partway, switch lines, visit booths, skip optional stops, and can need restrooms, food and rest. Every behavior number has a default, a range and a source in `src/sim/behavior.js`. Plans without the setting, such as older saved plans and the benchmark, are off and give results identical to before. See `docs/accuracy.md`.
- Every person ends as finished, left early (with a reason) or still there.
- All randomness comes from a seed, so the same plan always gives the same result.
- Service times vary around the average you enter.
- A wait is time in line, added up over all stations. People still waiting at the end count with their wait so far.
- Compared plans face the same people, over 30 simulated events each.
- As a check on the code, 60-second check-in and 30-second pickup give 180 people per hour with staff split 3 and 3, and 240 with 4 and 2.

## Limits

- Results are estimates that depend on the numbers you enter. They have not been compared with real events.
- CrowdFlow does not show that a venue is safe. Follow your venue's rules and the fire code.
- Group sizes, walking speeds and pauses are estimates and can't be changed yet. Lifelike behavior numbers can be changed, and most are our estimates.
- Crowding slows people down, but there is no crowding map yet. With Lifelike visitors off, people can walk through another station's line.
- Very long lines may be drawn as a "+ more" label when they don't fit.
- An account is optional. Without one, plans are linked to one browser.
- Forgotten passwords can't be reset yet.
- If two people change the same part of a plan at the same moment, the last change is kept.
