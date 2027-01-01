# CrowdFlow: product and technology

**Try it:** https://crowdflow-wil6.onrender.com. No account needed.

## The problem

Poor planning and overcrowding can turn an ordinary event into a disaster. The 1989 Hillsborough stadium crush killed 97 people. In 2010, 347 people died on a crowded bridge during Cambodia's Water Festival in Phnom Penh. In December 2024, at least 67 people died in three crowd crushes at holiday charity events in Nigeria (35 in Ibadan, 22 in Okija and 10 in Abuja), where crowds had gathered for food and gifts. Smaller events such as food drives, church events and campus fairs face the same pressures on a smaller scale: long lines, blocked entrances and crowding that nobody saw coming.

Organizers usually plan with a guess. They rarely have a way to test a plan before the doors open.

## What CrowdFlow does

CrowdFlow lets an organizer try an event before it happens. It is built first for **food distribution leads** and second for **campus event coordinators**: busy people with no training in simulation.

1. **Describe the event:** how many people are coming, when they arrive, how many staff or volunteers there are, and how long each visitor takes at each place.
2. **Build the venue:** place entrances, exits, walls, tables and the places people visit (check-in, pickup, food, restrooms, booths, stages, security and more). Start from a ready-made scenario, from an empty room, or from a picture of the venue.
3. **Watch a simulated crowd:** every expected visitor walks, waits, gets served and leaves, from above or in 3D. A crowd density map colors the floor by how crowded each spot has been over time.
4. **Get an answer:** CrowdFlow tests every way to share the same staff and says which works best, in plain words. It shows both plans side by side with the same crowd, and applies the better one with one click that can be undone.

**The question it answers first:** with six volunteers, how many should handle check-in and how many should hand out food?

In CrowdFlow's food distribution scenario (400 people, six volunteers, a two-hour window), the answer is **"Move 1 person from Pickup to Check-in."** Averaged over 30 simulated events with the same arrivals:

| Measure | 3 at check-in, 3 at pickup | 4 at check-in, 2 at pickup | Change |
|---|---|---|---|
| Middle wait | 22 min 33 sec | 19 min | 16% lower |
| Long wait (19 in 20 wait less) | 1 hr 5 min | 59 min 50 sec | 8% lower |
| Finished per hour | 140 | 164 | 17% higher |
| Not finished | 108 | 58 | 46% lower |

No extra staff, no extra cost: the same six people, placed differently. These are simulated estimates for an example layout, not measurements from a real event.

## How the simulation works

- **People, not averages.** CrowdFlow creates every expected visitor. People come alone or in groups of up to four, walk at different speeds, stay with their group and wait until everyone in it is served.
- **Walking.** People find routes around obstacles on a half-meter grid (the A* path-finding method) and slow down in crowds using Weidmann's published relation between crowd density and walking speed.
- **Lifelike visitors.** People judge a line by how long it looks, sometimes guess wrong, skip long lines, come back later, leave partway, switch lines, stop at booths, get hungry, thirsty or tired, and leave for real reasons. Each behavior is based on published research where it exists (for example, restroom visit times from Rawls' 1988 study and the pull of a crowd from Milgram and colleagues, 1969). Every number has a default, a range and a source, or is labeled "our estimate".
- **Fair comparisons.** One seeded random generator drives everything, so the same plan always gives the same result. Compared plans face exactly the same visitors, and only staffing changes. A recommendation uses 30 paired simulated events and is then confirmed on new ones.
- **Honest outcomes.** Every person ends in exactly one outcome: finished, left early (with a reason) or still there when the event ended. "Not finished" is always shown, so long lines are never hidden.
- **Crowd density.** Colors show simulated people per square meter: green under 1, yellow 1 to 2, orange 2 to 3.5, red over 3.5. These are display settings, not safety limits.

## How we checked it

- **Arithmetic.** With check-in at 60 seconds and pickup at 30, three and three volunteers move 180 people an hour, and four and two move 240: 33.3% more with the same six people. CrowdFlow matches both figures exactly. This checks the code, not a real event.
- **Capacity by hand.** For each scenario we worked out by hand what each place can serve and compared it with the simulation. For example, three check-in volunteers at 60 seconds each can serve at most 360 people in two hours, so at least 40 of 400 cannot finish. The simulation agrees.
- **Research comparisons.** Sixteen behaviors were compared with published studies. The details, including what we could not verify, are in [docs/accuracy.md](accuracy.md).

## Technology

| Part | What we use | Why |
|---|---|---|
| Website | React, Vite, Tailwind CSS | Fast to load, works on phones and laptops |
| Top view | HTML Canvas | Draws 500 moving people smoothly |
| 3D view | Three.js (WebGL) | Reads the same simulation as the top view, so the two views never disagree. Loads only when opened |
| Charts | Chart.js | Lines, waits and crowding over time, each with a table of numbers |
| Database and accounts | Convex, with its own sign-in system | Live editing with invited editors, and view-only links |
| Hosting | Render | |
| Simulation | Our own engine in plain JavaScript | Runs in the browser, with no server time per run |

**Privacy.** An account is optional and needs only a username and password, or a Google sign-in: no names or emails. From Google, CrowdFlow keeps only an anonymous account number. **Import from a picture** can read the picture with Anthropic's Claude: the browser sends a smaller copy with location data removed, CrowdFlow's server passes it on for that one reading and never stores it, and daily and monthly limits cap the cost. Organizers who prefer can use their own AI chat instead, so the picture goes only to the service they choose. Either way CrowdFlow checks the resulting layout file and shows a preview before saving.

## What CrowdFlow can and cannot claim

CrowdFlow **compares plans under stated assumptions** and shows where lines and crowding are likely to build. It helps organizers ask better questions before an event.

It **does not** certify that a venue is safe, prevent injuries, predict exact attendance or replace venue and fire-code rules. It does not simulate emergencies or evacuations; emergency exits are only drawn. Its results depend on the numbers the organizer enters, and they have not yet been compared with measurements from real events. CrowdFlow has no customers or sales yet, and we make no claims of savings.
