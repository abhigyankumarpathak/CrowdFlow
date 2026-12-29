# How CrowdFlow works

CrowdFlow helps event organizers plan staff and layout before the doors open. You describe your event and draw the venue. CrowdFlow simulates the crowd, shows where lines form, and recommends how to share the staff you already have.

**Try it:** https://crowdflow-wil6.onrender.com. You don't need an account.

This describes the current prototype. [What comes next](#what-comes-next) lists what isn't built yet.

## The short version

1. You enter how many people are coming, when they arrive, how many staff you have and how long each person takes to serve.
2. You place entrances, exits, walls, tables, booths and stations on a floor plan.
3. CrowdFlow creates a virtual person for every expected attendee and works out each one's trip through the venue.
4. It measures the waits and lines.
5. It repeats the event with your staff shared in different ways, then tells you which way works best.

**CrowdFlow doesn't track real people or use cameras, and it doesn't use AI to guess.** It calculates what would happen from the numbers and layout you enter. Better inputs give better answers.

## What you can do on the site

| Feature | What it does |
|---|---|
| Event setup | Set attendance, event length, how people arrive, total staff, and the staff, service time and share of visitors at each station |
| Venue editor | Add, drag and delete objects on a 30 × 20 meter floor plan |
| Simulation | Watch the crowd, with play, pause, reset, skip to end, and speeds from 1x to 60x |
| Results | See average, middle and long waits, the longest line, people finished per hour, and people not finished |
| Compare staffing | Find the best way to share the same number of staff |
| Accounts | Open your plans on any device. This is optional |
| Sharing | Send a view-only link, or invite people to edit with you live |

## How it figures out where people will be

Every virtual person follows the same basic steps: **arrive, walk, wait, get served, go to their next station, leave.** CrowdFlow works out where each person is by following those steps through the event.

People aren't identical, though. Each one gets their own arrival time, walking speed, route, pauses, stations and service times, picked at random within sensible limits.

### 1. When each person arrives

You choose a pattern, and each person gets an arrival time that fits it:

- **Steady:** spread evenly
- **Early rush:** most people come near the start
- **Waves:** three busy periods
- **Custom counts:** you enter how many people arrive in each time period

For the first three patterns, arrivals stop for the last 10% of the event so people have time to finish.

Some people come alone and others come together. About half of the arrivals are one person, and the rest are groups of two to four who walk in one after another. Groups matter because several people join a line at once.

### 2. Which stations each person visits

For each station, you set the share of visitors who stop there. At 90%, each person has a 90% chance of going, decided at random, so some skip it. At 100%, everyone goes.

Everyone visits at least one station. People who choose several visit them in the order you list them.

### 3. The route each person walks

CrowdFlow divides the floor plan into half-meter squares. Squares covered by a wall, table, booth or station are blocked.

It then finds a short, open route using **A\*** (say "A star"), a well-known method also used in games and maps. People don't walk through objects or squeeze past their corners.

To make the walking more human:

- **Different routes:** there are six slightly different ways to walk between any two places, and people prefer a little space beside walls and tables. The crowd spreads out instead of following one track.
- **Different speeds:** the average is 1.3 meters per second, but people range from a slow 0.8 to a quick 1.8. Groups walk at one speed.
- **Short pauses:** on about one walk in seven, people stop for a few seconds, as if to look around or check a phone.
- **Small drifts:** people sway a little from side to side and don't stand in perfectly straight lines. This only changes how they look, not the results.

If you have several entrances, people are divided between them at random. When they leave, they use the closest exit. If an object blocks the only way through, CrowdFlow tells you instead of running the simulation.

### 4. Where lines form

Each station has one line, and people are served in the order they join it.

- If a staff member is free, the next person is served right away.
- If everyone is busy, the person waits.
- **A line grows when people arrive faster than the staff can serve them.**

CrowdFlow draws the line back and forth in the open space beside the station, with half a meter per person. If the line is too long for that space, the extra people appear as a number, such as "+12 more."

### 5. How long each person takes

You enter an average, such as 60 seconds. Real people vary, so some virtual people take less time and some take more, around that average.

### 6. Leaving

After their last station, people walk to the exit. Anyone who hasn't been served at every station they chose when the event ends is counted as **not finished**. That number is always shown.

## What the results mean

- **Average wait:** total time in line at all stations, averaged over everyone. Walking and being served don't count as waiting.
- **Middle wait:** half of the people wait less than this.
- **Long wait:** 19 out of 20 people wait less than this. It shows how bad the event gets for the unluckiest people.
- **Longest line:** the most people waiting at one station at any moment.
- **Finished per hour:** people who completed all their stations, divided by the length of the event.
- **The station that limits the event:** the one that falls behind first, based on how many people it can serve and how many choose to stop there. Adding staff anywhere else won't fix the main bottleneck.

A station's capacity is simple math:

> staff × 3,600 ÷ seconds per person = people per hour

Three staff who take 60 seconds each can serve 180 people per hour.

## How it recommends staffing

1. It lists every way to share your staff, with at least one person at each station. Six staff at two stations can be shared five ways.
2. It simulates **30 events** for each way and averages the results. If there are more than 30 ways, a quick first round picks the strongest.
3. Every option faces **the same people**, with the same arrival times, speeds and choices, so the comparison is fair.
4. It picks the option with the shortest long wait. An option that leaves more people unfinished can't win.
5. It tests the winner again with a **new set of 30 events**, to check that the result wasn't luck.
6. It recommends a change only if the improvement is big enough to matter. Otherwise it says to keep your current staffing.

It also points out trade-offs, such as a line that gets longer somewhere else.

### Example

400 people come to a two-hour food distribution with six volunteers. Check-in takes 60 seconds and pickup takes 30. Everyone checks in, and 90% go to pickup.

| | 3 check-in, 3 pickup | 4 check-in, 2 pickup |
|---|---|---|
| Long wait (19 out of 20 people) | 23 min 27 sec | 5 min 45 sec |
| People not finished | 50 | 0 |
| Longest pickup line | 2 people | 8 people |

**The recommendation:** move one person from pickup to check-in. The pickup line gets longer, but the event works much better overall.

These are simulated averages from example numbers, not measurements from a real event.

## How we check the simulation

- **Known answer:** with a constant crowd and no walking, 3 and 3 staff should serve 180 people per hour, and 4 and 2 should serve 240. The simulation must match both.
- **Repeatable:** the same plan always gives the same result, even with the randomness. The random choices come from a fixed starting number, called a seed, so they can be replayed exactly. Changing the playback speed never changes the numbers.
- **Everyone counted:** each person is either finished or not finished. Nobody disappears.

Automated tests cover each of these.

## Accounts, sharing and privacy

- **Without an account,** a plan belongs to the browser you made it in. Clearing the browser's data removes your access.
- **With an account,** your plans open on any device. You only need a username and password. We don't ask for your name or email address, so we can't reset a forgotten password yet.
- **View-only link:** anyone with the link can watch the plan and save their own copy, but can't change yours. You can turn it off at any time.
- **Invited editors** can change the plan with you live. Only the owner can share or delete it.

Access is checked on the server for every request, not just hidden on the page.

## What it's built with

| Part | Tool |
|---|---|
| Website | React, JavaScript and Tailwind CSS |
| Moving crowd | HTML Canvas |
| Database and accounts | Convex |
| Hosting | Render |

The simulation runs in your browser. The database only stores plans, accounts and staffing comparisons.

## What it can't do yet

- People don't slow down, bump into each other or spread out in a crowd, so it doesn't measure crowding on walkways.
- There are up to three stations, and people visit the ones they choose in a set order.
- People don't give up and leave a long line, or pick a station because its line is shorter.
- Group sizes, walking speeds and pauses are our estimates. You can't change them yet.
- The results haven't been compared with real events.

**CrowdFlow does not show that a venue is safe.** It compares plans using the numbers you enter. Always follow your venue's rules and the fire code.

## What comes next

- Many more places, such as food, restrooms, stages, booths and security
- Different visitor groups with their own paths
- Making a venue from a picture
- More realistic crowds and a heat map of busy areas
- Charts, layout suggestions and side-by-side comparisons
