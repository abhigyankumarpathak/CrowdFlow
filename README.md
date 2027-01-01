# CrowdFlow

CrowdFlow helps event organizers compare staffing and layout plans before the doors open. Start from an example or an empty venue, build the space, watch a simulated crowd move through it from above or in 3D, and see how to share the same staff, or move a few tables, for shorter waits.

Built for the Diamond Challenge 2027, Business Innovation track. **Try it:** https://crowdflow-wil6.onrender.com

For a plain-language explanation of what the site does and how, read [How CrowdFlow works](HOW_IT_WORKS.md).

## What it does

- **Examples:** seven estimated layouts that play in one click (food distribution, campus career fair, outdoor festival, stadium entrance, school orientation, conference, and a spring fair in a park), or an empty venue for your own event
- **Event setup:** attendance, length, arrival pattern, opening time, staff, service times, visitor groups with their own stops, and the kind of crowd
- **Venue builder:** a catalog with pictures, search and favorites; places, doors, walls, furniture and scenery at real size; painted floors that can be slow or closed; walkways, including one-way; lines shaped by hand with rope posts; names, colors and icons on anything; resize, turn, group, lock, duplicate, undo and zoom; indoors or outdoors with color themes; saved pieces to reuse in any plan
- **Import from a picture:** Claude reads a photo, sketch or floor plan into a venue you check before saving, with a daily limit; or use your own AI chat for free with our prompt
- **Simulation:** people arrive alone or in groups, walk around obstacles at their own pace, slow down in crowds, wait in line, get served and leave. **Lifelike visitors** judge lines by how they look, give up or come back later, visit booths, skip things and get tired, hungry or need a restroom
- **Two views, one run:** the top view and the 3D view show the same simulation. Follow any person to see their traits and last decisions, with a 3D camera that follows them. **Present full screen** for showing a plan to others. Play at any speed and jump to any moment. 3D works best with 8 GB of memory (RAM) or more and a recent graphics chip; on older computers the top view runs smoothly
- **Crowd density:** how crowded each spot has been over time, in people per square meter, or its busiest minute, or right now, in both views
- **Results:** waits, longest lines, people finished and not finished, a dashboard of charts, a CSV download and a printable summary
- **Compare staffing and layout:** tries every way to share the same staff, and small moves of tables and places, then shows the best plan side by side with yours
- **Accounts and sharing:** sign in with a username or Google, keep plans on every device, share a view-only link, and invite people to edit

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

- Results are estimates that depend on the numbers you enter. They have not been compared with real events. `docs/accuracy.md` compares the model with research where we could.
- CrowdFlow does not show that a venue is safe, and the crowd density colors are display settings, not safety limits. Follow your venue's rules and the fire code. Emergency exits are drawn only; evacuations are not simulated.
- Group sizes, walking speeds and pauses are estimates and can't be changed yet. Lifelike behavior numbers can be changed, and most are our estimates.
- With Lifelike visitors off, people can walk through another station's line.
- Saved pieces are kept in the browser they were saved in.
- An account is optional. Without one, plans are linked to one browser.
- Forgotten passwords can't be reset yet.
- If two people change the same part of a plan at the same moment, the last change is kept.
