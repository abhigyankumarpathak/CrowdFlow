# How CrowdFlow works

CrowdFlow helps event organizers plan staff and layout before the doors open. You describe your event and draw the venue. CrowdFlow simulates the crowd, shows where lines form, and recommends how to share the staff you already have.

**Try it:** https://crowdflow-wil6.onrender.com. You don't need an account.

This describes the site as it is now. [What comes next](#what-comes-next) lists what isn't built yet.

## The short version

1. You enter how many people are coming, when they arrive, how many staff you have and how long each person takes to serve.
2. You place entrances, exits, walls, tables, displays and the places people visit on a floor plan.
3. CrowdFlow creates a virtual person for every expected attendee and works out each one's trip through the venue.
4. It measures the waits and lines.
5. It repeats the event with your staff shared in different ways, then tells you which way works best.

**CrowdFlow doesn't track real people or use cameras, and it doesn't use AI to guess.** It calculates what would happen from the numbers and layout you enter. Better inputs give better answers.

## What you can do on the site

| Feature | What it does |
|---|---|
| Event setup | Start from a ready-made scenario (food distribution, campus career fair, outdoor festival, stadium entrance, school orientation, conference, or a spring fair in a small park that shows off the builder; all are estimated layouts, not real venues) or an empty room, then set attendance, event length, how people arrive, total staff, and each place's staff, service time and share of visitors |
| Venue editor | Add places, doors, walls, furniture and scenery (trees, plants, benches, bins, lights, signs, fences, banners and shade tents) from a catalog with pictures, search, favorites and recently used items. Each piece follows the pointer in its real size and shows red where it doesn't fit; click as many times as you like to place several. Scenery that takes up floor space blocks the way; banners and shade tents don't. Paint floors (grass, pavement, carpet, wood, stage, sand or gravel): a floor only changes the look unless you make it slow to walk on (people walk a quarter slower there and go around it when the way around is short; our estimate) or closed (it blocks the way like a wall). Lay walkways people prefer to walk on, and make any walkway one-way: people walk against its arrow only when there is no other way. Shape any place's line by hand: click where it goes, corner by corner, and it gets rope posts in both views. The line follows your corners as far as the way is free and moves and turns with its place. The place's panel says how many people its line holds and warns when more than that have waited there in the run, because the extra people stand bunched at the end of the line. Drag and delete objects. Give any object its own name (shown on signs and banners), color and icon (information, food, drinks, restroom, first aid, music, star, heart, arrow or attention), with text kept readable. Hold Shift and click to select several, then move, duplicate, group, lock or delete them together, or save them as a piece, such as a check-in area with its sign and tables, to add to any plan later from Saved pieces in the catalog (pieces are kept in this browser; a place in a piece keeps its settings and takes one staff member from the busiest team, so the staff total stays the same); a group is picked and moved as one, and a locked object stays where it is. Drag a corner to resize, turn objects a quarter turn, or type their size. Arrow keys move the selected object. Zoom in up to 8× with the buttons, a pinch or Control-scroll, and drag the floor to look around. Under Size and look, change the floor plan's size from 10 to 150 meters on each side, make the venue indoors (walls and a floor) or outdoors (grass inside a low fence), and pick its colors: Classic, Warm, Cool, Bright or Evening. Colors change the floor, walls and tables in both views; places, signs and people keep their own colors, and names always sit on white tags so they stay readable |
| Undo | Undo and redo any change to a plan, from the buttons at the top or with ⌘Z and ⇧⌘Z (Ctrl+Z and Ctrl+Y). Quick typing in one field, or moving one object again, counts as one step |
| Import from a picture | Start a plan from a photo, sketch or floor plan, from its own section near the top of the plans page. Claude reads the picture for you (a few readings a day), or you copy our prompt into an AI chat you already use and bring back the file it writes. Either way CrowdFlow checks the result, shows a preview, and lets you set the real width before you save. [More below](#import-from-a-picture) |
| Simulation | Watch the crowd with play, pause, reset and skip to end. Pick 1×, 5×, 10× or 60×, or type any speed from 0.1× to 1,000×. Drag the progress bar to jump to any moment, forward or back |
| Follow a person | Click anyone to see their traits, what they're trying to do and their last five decisions |
| Present full screen | Fill the screen with the top view or 3D, for showing a plan to others. Play, pause, jump along the event and change speed from one bar, which also shows how many people have finished, how many are in the venue and the longest line. The bar fades while the event plays and comes back when you move the mouse or press a key. Space plays and pauses; Escape leaves. On phones that can't fill the screen, the view covers the page instead |
| 3D view | Watch the same run in 3D from an orbiting camera, from overhead, walking through the room at eye level, or following one person. **Walk** starts a few meters from the longest line, facing it. **Follow** keeps the camera with the person you picked: drag to look around them, and click someone else to switch. Picking someone in the orbit or overhead view switches to Follow, and letting them go switches back. Staff stand behind each station. People take steps that match how fast they really move, so they shuffle in a crowd and stand still when stopped. While they wait they shift their weight, glance around, fold their arms or check a phone, they sit at seating areas, children play at activities and the audience claps at a show. This is only drawing: it never changes the results. Editing stays in the top view. 3D can be laggy on older computers: it works best with 8 GB of memory (RAM) or more and a graphics chip from the last few years (our estimate from testing; the graphics chip matters most). If 3D stays slow for a few seconds while playing, or the browser is drawing without the graphics chip, the view says so and offers **Switch to top view**, which shows the same simulation |
| Crowd density | Color the floor by how crowded each spot has been over time: the average number of people per square meter since the event began. You can also show each spot's busiest minute, or how crowded it is at this moment. In both views. [More below](#crowd-density) |
| Results | See average, middle and long waits, the longest line, the busiest spot, people finished per hour, and people not finished. Charts show the line at each place over time, how long people waited, people arriving, finishing and leaving over time, and the busiest spot over time, for everyone or one visitor group. Every chart can show its numbers as a table |
| Compare staffing | Find the best way to share the same number of staff. Watch your plan and the suggested one side by side, in step, with exactly the same arrivals, see how every measure changed (results that got worse are labeled as clearly as those that got better), and use the suggested staffing with one click, which you can undo |
| Layout suggestions | Let CrowdFlow try small moves and quarter turns of your places, tables and displays, plus other ways to share your staff, and tell you in plain words what to change, how much it helps and what gets worse. Watch it side by side and use it with one click, which you can undo. [More below](#how-it-suggests-layout-changes) |
| Download results | Download a spreadsheet (CSV) with the plan, every result and the staffing comparison, or print a one- to two-page summary or save it as a PDF |
| Accounts | Open your plans on any device. This is optional |
| Sharing | Send a view-only link, or invite people to edit with you live |

## How it figures out where people will be

Every virtual person follows the same basic steps: **arrive, walk, wait, get served, go to their next station, leave.** CrowdFlow works out where each person is by following those steps through the event.

People aren't identical, though. Arrival times, walking speeds, routes, pauses, stations and service times all vary, picked at random within sensible limits.

### 1. When each person arrives

You choose a pattern, and each person gets an arrival time that fits it:

- **Steady:** spread evenly
- **Early rush:** most people come near the start
- **Waves:** three busy periods
- **Custom counts:** you enter how many people arrive in each time period

For the first three patterns, arrivals stop for the last 10% of the event so people have time to finish.

Some people come alone and others come together. About half of the arrivals are one person, and the rest are groups of two to four. The crowd is mostly adults, with some children and older adults.

A group stays together. Its members walk side by side at the pace of the slowest person, stand together in line, and wait until everyone has been served before moving on.

### 2. Places and which ones each person visits

A place is one of four kinds:

- **Served by staff**, such as check-in or food: a line, staff and a service time. Only these use the staff total.
- **Self-service**, such as restrooms or a water station: a line and a number of spots, with no staff.
- **Stay a while**, such as an exhibitor booth or seating: room for a number of people who stay for a time.
- **Scheduled**, such as a talk on a stage: open between two times, with no line. People who arrive early wait there for it to start, and everyone leaves together when it ends. People who arrive after it ends move on without it.

You add places from the catalog on the floor plan. Their starting numbers are estimates to change, not measurements.

**Visitor paths** are optional. Each visitor group has a share of attendance and its own list of stops. A stop can list several places that do the same job, such as two food stands; people pick the one where the line plus the walk looks quickest. A stop that fewer than 100% of the group make is optional.

Without visitor paths, it works as follows.

For each station, you set the share of visitors who stop there. At 90%, each group has a 90% chance of going, decided at random, so some skip it. At 100%, everyone goes.

Everyone visits at least one station. People who choose several visit them in the order you list them.

### 3. The route each person walks

CrowdFlow divides the floor plan into half-meter squares. Squares covered by a wall, table, booth or station are blocked.

It then finds a short, open route using **A\*** (say "A star"), a well-known method also used in games and maps. People don't walk through objects or squeeze past their corners.

To make the walking more human:

- **Different routes:** there are six slightly different ways to walk between any two places, and people prefer a little space beside walls and tables. The crowd spreads out instead of following one track.
- **Different speeds:** adults average 1.35 meters per second, children 1.15 and older adults 1.0. Each person varies around that, from 0.7 to 1.8.
- **Crowding:** people slow down when an area gets busy, using a well-known relation between crowding and walking speed (Weidmann, 1993). This makes walks longer, so it affects the results.
- **Short pauses:** on about one walk in seven, people stop for a few seconds, as if to look around or check a phone.
- **Personal space:** people step around each other, turn gradually and shuffle forward in line one after another. This only changes how they look, not the results.

If you have several entrances, people are divided between them at random. When they leave, they use the closest exit. If an object blocks the only way through, CrowdFlow tells you instead of running the simulation.

### 4. Where lines form

Each station has one line, and people are served in the order they join it.

- If a staff member is free, the next person is served right away.
- If everyone is busy, the person waits.
- **A line grows when people arrive faster than the staff can serve them.**

CrowdFlow draws the line in the open space in front of the station, with half a meter per person.

- **Which side people come to.** Each place has a **People come to** setting, under the place's settings when you select it on the plan. Pick the top, bottom, left or right side, or leave it on **The best side (automatic)**. Automatic picks a long side that people reach first from the entrance, as long as a line of about 10 meters fits there. Staff stand behind the counter, facing that side. A restroom's door is on that side, shown as a doorway in both views. Turning a place a quarter turn turns its side with it. The examples set the side for every place.
- **Lines with Lifelike visitors on.** A staffed place's line runs straight out from its counter for 6 meters, then folds back and forth in lanes 1 meter apart, like a queue at an airport. Places without staff, such as restrooms, fold every 3 meters. A line folds away from the entrance when there is room that way. When a long line runs out of room to the side, it continues in a second block of lanes further out, folding back the other way, so nobody piles up at the end. **Booths are different:** people wait in rows along the booth's front, up to four rows deep, the way a crowd gathers at a stand, not in single file. Lines never form within 2.5 meters of an entrance or exit, or in the space right in front of another place. Once a line has folded, **dividers** (posts with a rope) appear between its lanes in both views. They show where a real event would put stanchions. They only guide the drawing; they don't change any result.
- **Lines with Lifelike visitors off** go wherever there is the most room, as in older plans.

If the line is too long for that space, the extra people appear as a number, such as "+12 more."

If you turn on **Some people give up on long lines**, you set how many minutes people wait on average, and each group's patience varies around that. A group that runs out of patience leaves. A group that reaches a line that looks too long may also skip that station, decided at random. Both are counted as **gave up**, and are included in the people not finished. This is off at first.

### 5. How long each person takes

You enter an average, such as 60 seconds. Real people vary, so some virtual people take less time and some take more, around that average.

Normally each person takes one turn. For each station, you can choose **Serve families and groups together** instead, so a family of four takes one turn. This can shorten lines a lot, so pick what matches your event.

### 6. Leaving

After their last station, people walk to the exit. Every person ends in exactly one of three ways: **finished**, **left early** (with a reason) or **still there** when the event ended. Not finished means left early plus still there, and that number is always shown.

### 7. Lifelike visitors

**Lifelike visitors**, in the Visitors section, makes people act more like real visitors. New plans start with it on, along with restrooms, hunger, thirst and tiredness. Turn it off for the simplest model, where everyone follows their path and waits their turn; plans saved before it existed stay off and give exactly the results they always gave. With it on:

- **People judge lines by what they can see.** They count the people in line, guess how long it will take (usually too long) and compare that with how long they're willing to wait. The longer a line looks, the likelier they skip it.
- **Patience depends on what's at the end.** Someone who needs food at a distribution waits far longer than someone at a festival booth. Waiting alone, or in a line that has stopped moving, uses up patience faster.
- **People leave lines partway, not at a fixed time.** Leaving is likeliest in the middle of a wait and rare near the front. People with many others behind them stay; the last person in line leaves more easily.
- **People switch** to a line that looks shorter when two places do the same job, counting the walk over. A group may keep one member in line while others go to the restroom.
- **After giving up, most people don't go home.** They try another place, go somewhere else first and come back later, or leave only after repeated bad waits, or when out of time or energy.
- **Booths can be visited.** People notice booths near their route, glance as they pass or stop for a short look or a longer visit. Crowds draw people in, up to a point. Most people skip most booths, and interest fades with each stop. Booths right inside the entrance get fewer stops.
- **Restrooms, hunger, thirst and tiredness** are a separate choice. People need restrooms every few hours, get hungry and thirsty, tire from walking and standing, and rest at seats.
- **Lines can form before the doors open.** Set **Places open at minute** to a later time and early arrivals wait in line until then.
- **Talks:** people arrive just before the start, a few come late or leave early, and the rest leave together at the end, each group walking off from where it stood. The audience stands in rows in front of the stage, never on it.
- **People waiting** to try a line again, or for the rest of their group, step aside to a quiet spot at least 1.5 meters from other waiting groups, out of lines, counters and doorways. Nobody stands in one spot for more than about 3 minutes: they move to another spot, and with 5 or more minutes to fill they browse a booth or sit down instead.
- **A group stays together at a place.** At a place people stay a while, such as a picnic area or family games, a group leaves together after one shared time, so nobody waits long for the others.
- **One keeps the place in line only when it's worth it:** when the restroom trip, with its line and the walk there and back, should be over before the group reaches the front.
- **Staff space stays clear.** People don't walk through the space behind a counter where its staff stand, unless there's no other way.
- **People see where others are heading.** When two places do the same job, such as two restrooms, people count the crowd already walking to each one, not just the line. So a crowd leaving a talk splits between the restrooms instead of all picking the same one.

Every number behind this behavior is under **Behavior numbers**, with its default, its range and where it comes from. Most are our estimates, and each one says so. Click any person on the plan, in the top view or 3D, or press **Follow someone** (which works from the keyboard), to follow them and see their traits, what they're trying to do and their last five decisions with reasons.

Under Lifelike visitors, finishing means completing every **required** stop. Skipping an optional stop doesn't stop someone from finishing; skipped stops are counted separately. `docs/accuracy.md` compares the behavior with published research.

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

## Surprising things the simulation shows

Some results surprise people the first time. They come from the example scenarios with seeds 1 to 5, and most rest on estimates, so read them as patterns to look for, not measurements. `docs/accuracy.md` has the full figures.

**About waits**

- **A shorter wait doesn't always mean a better event.** At the food distribution, turning on Lifelike visitors cuts the middle wait from 43.6 to 22.8 minutes, but fewer people finish (293 instead of 351). Lines are shorter because people give up, skip lines or come back later. That's why "not finished" always shows next to the waits.
- **A shorter line can hide a loss.** In the stadium example, taking two people from concessions makes its longest line *shorter* (51 to 36), because fans who see a slow line skip food, which is optional, instead of joining. So the staffing answer also counts how many people each place serves, and says so when a place that gives up staff serves clearly fewer (at least 5 people and 5% fewer): "about 167 fewer people get served at Concessions". Places that do the same job, such as two gates, are counted together, so people moving to the faster gate is not called a loss. The results table's *Served* column counts people whose service began, not people who joined a line and gave up.
- **The worst waits can get longer while the typical wait gets shorter.** At the same food distribution, the wait that 19 out of 20 people beat rises from 58 to 68 minutes. People who need the food stay in very long lines.
- **More patient visitors wait longer, but almost as many leave.** Making everyone half again as patient doubles the food distribution's middle wait (13.6 to 30.8 minutes), while the share not finished barely moves (30% to 27%).
- **Waiting feels longer alone, or when a line stops moving.** People alone and people in a stalled line use up patience faster than groups and people in a moving line.

**About lines**

- **People judge a line by how long it looks, not by how fast it moves.** One long line served by four staff can look worse than two short lines, even when it's faster. Extra staff count only partly when people decide whether to join.
- **People leave lines in the middle of a wait.** Few leave just after joining, because they've barely started, or near the front, because they're almost there. Leaving peaks partway through.
- **The last person in line leaves most easily.** With many people behind them, people stay. With nobody behind, leaving or switching is about twice as likely.
- **A crowd leaving at once splits up.** When a talk ends, everyone decides where to go in the same moment. If people counted only the lines they could see, all of them would pick the same empty restroom. Because they also count the people walking to each place, the crowd splits between the two.
- **Switching lines usually doesn't pay off.** At the festival, people who switched had waited longer overall than people who stayed. They tend to switch out of a line that was already bad, and the walk over costs time.
- **Giving up isn't the same as going home.** Most people who leave a line try another place, or come back later when it may be shorter. They leave the event only after repeated bad waits, or when they're out of time or energy.
- **Lines can start before the doors open.** In the food distribution, 44 to 52 people are already in line when it opens at minute 5. A 2025 study of food sites found about 56 on average.

**About staff and places**

- **Staff at the wrong place change nothing.** The event goes only as fast as its slowest place. Moving one volunteer from pickup to check-in at the example food distribution serves a third more people per hour, with the same six people.
- **Restrooms can decide a food distribution.** With restrooms, hunger, thirst and tiredness on, the restroom settings change how many people finish more than any other behavior number. With too few restroom spots for the crowd, restroom lines grow and some people leave. Going from two to four stalls in version 9 cut the food distribution's long wait by about a third.
- **Serving families together can shorten a line a lot,** because a family of four takes one turn instead of four.

**About booths**

- **Most people skip most booths.** At the career fair, only about 26% of visitors stop at more than half of the booths. Museum studies find about 30%.
- **A crowd draws a crowd, until it's too packed.** A few people at a booth make passers-by more likely to look and stop. Past a limit, people avoid it.
- **Booths right inside the entrance get ignored.** People are still finding their way in the first few meters, so booths within 4 meters of an entrance aren't noticed. This comes from studies of shops, and we haven't checked it for events.
- **Interest fades.** Each stop makes the next a little less likely, and the chance halves every 90 minutes.
- **People who are done may still stop at a booth on the way out.**

**About the simulation itself**

- **The same plan and seed always give the same event.** Playback speed, pausing and jumping along the progress bar never change the numbers. Jumping back replays the event from the start to that moment.
- **With Lifelike visitors on, comparing staffing takes longer.** Every person makes decisions and walks around other lines, so the festival comparison takes about 2 minutes instead of about 40 seconds.
- **People still inside at the end are never left out.** They count as "still there", part of the people not finished.
- **Plans saved before Lifelike visitors existed keep the simpler behavior,** so their results don't change.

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
| Long wait (19 out of 20 people) | 22 min 57 sec | 6 min 25 sec |
| People not finished | 49 | 0 |
| Longest pickup line | 4 people | 11 people |

**The recommendation:** move one person from pickup to check-in. The pickup line gets longer, but the event works much better overall.

These are simulated averages from example numbers, not measurements from a real event.

## How it suggests layout changes

"Look for a better layout" searches for small changes that use only what your plan already has:

1. **What can change:** places people visit, tables and displays can move 1.5 or 3 meters in any direction or turn a quarter turn. Staff can move from one staffed place to another. **Walls, entrances, exits, scenery, floors, walkways, places whose line you shaped by hand and anything you lock or group never move**, nothing is added or removed, and the total staff stays the same, with at least one person at every staffed place.
2. **Every route stays open.** A move is skipped if it would leave the venue, overlap something, cut anyone off from a place or an exit, or shorten any line's space.
3. **Where it looks:** the places with the longest lines and the objects next to the most crowded spot are tried first.
4. **Step by step:** each round tries every single change on a few simulated events and keeps the best one, but only if it clearly helps. A move that changes nothing is left out, so the answer stays short. Up to three rounds.
5. **Fair and checked:** the strongest plans, including the best staffing-only and layout-only ones, get **30 simulated events** each, with the same arrivals as your plan. The winner must be clearly better, then clearly better again on **30 new events** it wasn't chosen with. If no plan passes, it says to keep your layout.
6. **Ranked like staffing:** shortest long wait first, then shortest middle wait. A plan that leaves more people unfinished can't win.

The search runs in the background, so you can keep working. It takes under a minute for small events and a few minutes for large ones, and you can stop it at any time.

**What it found for the ready-made scenarios** (simulated averages of 30 events, then checked on 30 new ones):

| Scenario | Suggestion | Long wait (19 in 20) | Not finished |
|---|---|---|---|
| Food distribution | Move 1 person from pickup to check-in | 1 hr 5 min → 59 min 50 sec | 108 → 58 |
| Campus career fair | Turn registration a quarter turn and move one employer booth 3 m | 13 min 32 sec → 12 min 36 sec | 24 → 21 |
| Outdoor festival | Turn bag check, move the east restrooms 1.5 m and move 1 person from the food stand to bag check | 25 min 21 sec → 21 min 12 sec | 63 → 24 |

A move that helps in the simulation may not suit the real room, so check it on site.

## How we check the simulation

- **Known answer:** with a constant crowd and no walking, 3 and 3 staff should serve 180 people per hour, and 4 and 2 should serve 240. The simulation must match both.
- **Repeatable:** the same plan always gives the same result, even with the randomness. The random choices come from a fixed starting number, called a seed, so they can be replayed exactly. Changing the playback speed never changes the numbers.
- **Everyone counted:** each person ends as finished, left early or still there. Nobody disappears, gets stuck or is in two places at once.
- **Fair comparisons:** two staffing plans with the same seed meet exactly the same people with the same traits.
- **Compared with research:** `docs/accuracy.md` lists each behavior, its source, our result and the difference.

Automated tests cover each of these.

## Accounts, sharing and privacy

- **Without an account,** a plan belongs to the browser you made it in. Clearing the browser's data removes your access.
- **With an account,** your plans open on any device. Sign up with a username and password, or with Google. We don't ask for your name or email address, so we can't reset a forgotten password yet. With Google, CrowdFlow keeps only an anonymous number Google gives it to recognize you, never your name, email or picture, and you choose a username so people can share plans with you. If you already have a username account, **Add Google sign-in** on your account page lets you sign in either way.
- **View-only link:** anyone with the link can watch the plan and save their own copy, but can't change yours. You can turn it off at any time.
- **Invited editors** can change the plan with you live. Only the owner can share or delete it.

Access is checked on the server for every request, not just hidden on the page.

## What it's built with

| Part | Tool |
|---|---|
| Website | React, JavaScript and Tailwind CSS |
| Moving crowd | HTML Canvas from above, and Three.js (WebGL) for the 3D view |
| Database and accounts | Convex |
| Hosting | Render |

The simulation runs in your browser. The database only stores plans, accounts and staffing comparisons.

## Crowd density

Turn on **Crowd density** above the venue to color the floor by how crowded it is: people per square meter.

| Color | People per m² |
|---|---|
| Green | Under 1 |
| Yellow | 1 to 2 |
| Orange | 2 to 3.5 |
| Red | Over 3.5 |

**These colors are display settings to make busy areas easy to see, not safety limits.** They don't say whether an area is safe.

- **Over time**, what it shows first, is the average at each spot since the event began, so places where people keep gathering stand out and a group walking past barely shows. Early in an event most of the floor is green, because few people have come yet.
- **Busiest minute** shows the highest one-minute average each spot has had so far. **Right now** shows only the moment on screen, so a spot turns green again once people leave it. Under the legend, CrowdFlow names the busiest spot so far, how crowded it was and when.
- Crowding is measured every 10 seconds of the event, over about 2 by 2 meters around each square, counting only floor people can stand on.
- The simulation sometimes puts several people on one spot, for example everyone waiting to try a line again. Real people would spread out, so the crowd density map moves extra people to the nearest squares with room once a square is packed (5.4 people per m², where Weidmann's walking measurements show walking stops).
- The crowd density map only reads the simulation. Turning it on changes no result.

## Import from a picture

Drawing a venue by hand takes time, so you can start from a picture instead. Choose **Import from a picture** in the **Start from a picture of your venue** section of the plans page, or above a venue. There are two ways to read it.

**Read with AI** (the quickest way):

1. Choose or drop a photo, screenshot, sketch or floor plan.
2. If you know the real width of the venue, enter it: sizes decide how far people walk.
3. Choose **Read the picture**. It usually takes under a minute and a half.

CrowdFlow sends a smaller copy of the picture to Anthropic's Claude (Sonnet 5.6) to read. The copy is made in your browser: at most 1,568 pixels across, which is all the AI needs, and redrawn so location data saved with a photo is left out. CrowdFlow doesn't store or log the picture; it only counts readings. Avoid pictures that show faces or private details. If pieces are missing or in the wrong place, **Read it again more carefully** uses Claude Opus 5.6, which is slower.

Each person (an account, or a browser without one) can read 5 pictures a day. The whole site also has a daily and a monthly limit, so a shared link can't run up the cost. A reading that fails doesn't count.

**Use your own AI chat** (free, no limit, and the way to go when reading is unavailable):

1. Choose **Copy prompt**.
2. Paste the prompt into an AI chat you already use, such as Claude, ChatGPT or Gemini, and attach the picture. If the chat asks for a real measurement, give it one.
3. Bring the file back: drop it in, choose it, or paste the reply. This way the picture goes only to the chat you choose.

Either way, the result is treated as untrusted. CrowdFlow checks it in your browser and again when the plan is saved, and explains anything it can't use. With your own chat, it gives you a request to paste back to fix it. Pieces that stick out of the room are pulled inside, and names are cleaned up. Before you save, the preview shows the venue, anything missing (such as an exit), the chat's notes about its guesses and the real width, which rescales everything.

**The result is a starting point to check, not an exact copy.** The chat guesses sizes and positions, and it never guesses staff, service times or attendance; places start with one staff member and typical service times. You can create a new plan from the file or replace the venue of the plan you're in, and undo that right away.

## What it can't do yet

- With Lifelike visitors off, they can walk through another station's line; with it on, they go around other lines when there's another way.
- A plan has up to 12 places. With Lifelike visitors off and no visitor paths, people visit the places they choose in the order listed.
- People pick between places that do the same job only when a visitor path lists them as one stop.
- Group sizes, ages, walking speeds and pauses are our estimates. The behavior numbers for Lifelike visitors can be changed; most are also our estimates.
- The results haven't been compared with real events.

**CrowdFlow does not show that a venue is safe.** It compares plans using the numbers you enter. Always follow your venue's rules and the fire code.

## What comes next

The goal is for building an event to feel like building your own theme park in a game, with numbers you can plan with:

- More ways to decorate a venue
