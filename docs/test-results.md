# Test results: ready-made examples

These are simulated results, not measurements. Every example is an estimated layout, not a real venue, and its numbers are estimates chosen to look like a typical event of that kind.

**How they were made.** Each example was run with the staffing comparison the app uses: 30 simulated events per staffing plan, on seeds 1 to 30, so every plan faces the same 30 crowds (paired trials). Every way to share the same staff is tried when there are few enough; larger events start from the current plan and try one-person moves until none helps. Plans are ranked by the 95th-percentile wait, then the median wait, and a plan that leaves more people unfinished is never recommended. All examples have Lifelike visitors and needs (restrooms, hunger, thirst and tiredness) turned on, as new plans do. Model version 8, run on 2027-01-01. Version 8 gives every example place a set side that people come to, folds lines into lanes with dividers, keeps lines away from doors and other places, moves waiting people to quiet spots, and has people count the crowd already walking to each of two same-job places.

**Trade-offs** lists anything that gets worse. Besides longer lines, the app now reports when a place that gives up staff serves clearly fewer people (at least 5 people and 5% fewer). That matters with Lifelike visitors, because people skip a slow optional stop instead of joining its line, so its line can look shorter while fewer people are served. Places that do the same job, such as two gates, are counted together.

**Columns.** Waits are time in line before service starts, added up over every stop, averaged over the 30 events. *Long wait* is the 95th percentile: 19 in 20 people waited less. *Longest line* is the most people in one line at once. *Finished* counts people who completed every required stop; *not finished* counts people who left early plus people still there when the event ended.

## Food distribution

400 people, 6 staff. 5 staffing plans tested.

| Plan | Staff | Median wait | Long wait (95th) | Longest line | Finished | Not finished |
|---|---|---|---|---|---|---|
| As set up | Check-in 3, Pickup 3 | 22 min 31 s | 1 hr 5 min | 98 | 291 | 109 |
| Recommended | Check-in 4, Pickup 2 | 19 min 11 s | 59 min 52 s | 96 | 341 | 59 |

**Trade-offs:** nothing in the table gets worse. The longest line at Pickup grows from 8 to 23, where the moved volunteer came from.

**What the app says:** “Move 1 person from Pickup to Check-in. 19 out of 20 people would wait 59 min 52 sec or less in total, down from 1 hr 5 min. About 59 people would not finish before the event ends, down from 109 people. The trade-off: the longest line grows at Pickup from 8 to 23 people.”

Moving one volunteer from pickup to check-in is the answer the app was built around: check-in is the slow step, so the same six people serve more. Pickup's line grows a little, as expected.

## Campus career fair

600 people, 3 staff. 2 staffing plans tested.

| Plan | Staff | Median wait | Long wait (95th) | Longest line | Finished | Not finished |
|---|---|---|---|---|---|---|
| As set up | Registration 2, Information desk 1 | 5 min 33 s | 13 min 26 s | 37 | 579 | 21 |

**No clear improvement:** no other way to share the same staff beat the plan as set up by enough to matter (10 seconds and 5% off the long wait, or 1% more people finishing), so the app says to keep it.

Registration and the information desk already have enough staff for these crowds.

## Outdoor festival

1,500 people, 11 staff. 210 staffing plans tested.

| Plan | Staff | Median wait | Long wait (95th) | Longest line | Finished | Not finished |
|---|---|---|---|---|---|---|
| As set up | Bag check 3, Food trucks 3, Food stand 3, Merchandise 1, First aid 1 | 3 min 8 s | 24 min 44 s | 55 | 1435 | 65 |

**No clear improvement:** no other way to share the same staff beat the plan as set up by enough to matter (10 seconds and 5% off the long wait, or 1% more people finishing), so the app says to keep it.

In version 7 the app moved two people from the food stand to bag check and the food trucks. In version 8 the plan as set up already does better: its long wait is 24 min 44 s instead of 26 min 29 s, and its longest line is 55 instead of 72. The bag check line now folds beside the check instead of running toward the entrance. The crowd leaving the main stage now splits between the two restrooms, whose longest lines are about the same (52 each). The restrooms have no staff, so staffing can't shorten those lines.

## Stadium entrance

2,000 people, 16 staff. 53 staffing plans tested.

| Plan | Staff | Median wait | Long wait (95th) | Longest line | Finished | Not finished |
|---|---|---|---|---|---|---|
| As set up | Bag check north 4, Bag check south 4, Gate A 1, Gate B 1, Gate C 1, Concessions 3, Team store 1, Guest services 1 | 3 min 34 s | 14 min 22 s | 90 | 1609 | 391 |
| Recommended | Bag check north 4, Bag check south 5, Gate A 1, Gate B 2, Gate C 1, Concessions 1, Team store 1, Guest services 1 | 1 min 30 s | 7 min 57 s | 72 | 1837 | 163 |

**Trade-offs:** nothing in the table gets worse, but about 167 fewer fans are served at concessions (89 instead of 256).

**What the app says:** “Move 1 person from Concessions to Bag check south and 1 person from Concessions to Gate B. 19 out of 20 people would wait 7 min 57 sec or less in total, down from 14 min 22 sec. About 163 people would not finish before the event ends, down from 391 people. The trade-off: about 167 fewer people get served at Concessions (89 instead of 256), because more people skip it or give up there.”

Most fans arrive in the last half hour, faster than three single-person gates can scan. The recommendation takes two people from concessions and puts them on a bag check and a gate, and about 228 more fans finish before the event ends. Concessions' longest line actually gets shorter (51 to 36), because fans who see a slow line skip food, which is optional, rather than join it. The real cost is about 167 fewer fans served at concessions, the trade-off an organizer would weigh. Gates A and C serve fewer people too, but only because fans move to the faster Gate B, so the app does not count that as a loss.

The bag checks and gates are served from the side facing the entrances, so fans line up on the way in and staff face them.

## School orientation

500 people, 6 staff. 10 staffing plans tested.

| Plan | Staff | Median wait | Long wait (95th) | Longest line | Finished | Not finished |
|---|---|---|---|---|---|---|
| As set up | Check-in 3, Student ID cards 2, School store 1 | 2 min 19 s | 23 min 37 s | 77 | 493 | 7 |

**No clear improvement:** no other way to share the same staff beat the plan as set up by enough to matter (10 seconds and 5% off the long wait, or 1% more people finishing), so the app says to keep it.

The longest line is at the restrooms right after the welcome talk ends, when everyone leaves at once. More stalls, or a break in the talk, would be the fix; staffing can't help because the restrooms have no staff.

## Conference

800 people, 10 staff. 84 staffing plans tested.

| Plan | Staff | Median wait | Long wait (95th) | Longest line | Finished | Not finished |
|---|---|---|---|---|---|---|
| As set up | Badges A to L 3, Badges M to Z 3, Coffee bar 3, Help desk 1 | 2 min 37 s | 22 min 59 s | 93 | 781 | 19 |
| Recommended | Badges A to L 3, Badges M to Z 2, Coffee bar 4, Help desk 1 | 2 min 39 s | 21 min 3 s | 95 | 785 | 15 |

**Trade-offs:** the median wait rises by 2 seconds (2 min 37 s to 2 min 39 s), under the 5 seconds the app calls worse. The longest line, at the restrooms after the keynote, grows from 93 to 95. The line at Badges A to L grows from 22 to 26: with one fewer person at Badges M to Z, some people go to the A to L desk instead. The two badge desks together serve about the same number of people (785 instead of 781).

**What the app says:** “Move 1 person from Badges M to Z to Coffee bar. 19 out of 20 people would wait 21 min 3 sec or less in total, down from 22 min 59 sec. About 15 people would not finish before the event ends, down from 19 people. The trade-off: the longest line grows at Badges A to L from 22 to 26 people.”

The recommendation moves one person from a badge desk to the coffee bar. The long wait falls by about 2 minutes. The restroom rush after the keynote is the longest line, as at the orientation.

## Spring fair in the park

1,200 people, 5 staff. 6 staffing plans tested.

| Plan | Staff | Median wait | Long wait (95th) | Longest line | Finished | Not finished |
|---|---|---|---|---|---|---|
| As set up | Taco stand 2, Lemonade 2, Welcome tent 1 | 2 min 34 s | 15 min 27 s | 25 | 1171 | 29 |

**No clear improvement:** no other way to share the same staff beat the plan as set up by enough to matter (10 seconds and 5% off the long wait, or 1% more people finishing), so the app says to keep it.

Food and the welcome tent keep up with a steady flow of visitors.

## Final check on the live site

Every feature was used on https://crowdflow-wil6.onrender.com on 2026-12-31 in Chrome, driven by a script, with no errors in the browser console.

| Feature | What was done | Result |
|---|---|---|
| Event setup | Opened all eight starting points; changed attendance, staff and arrival pattern; set 15 and 15 staff with a total of 35 | Each example opens and plays. Problems show in red above the settings tabs, with a dot on the tab to fix. Up to 100 staff are accepted and saved. |
| Venue editor | Resized, turned, moved with arrow keys, undid and redid, zoomed with buttons and Control-scroll, panned; added a place from the catalog by keyboard | Every change applied and undid. Focus moves to **Put one in a free spot** after choosing from the catalog. |
| Places and visitor paths | Added a second check-in, an exhibitor booth and a visitor group | The second check-in works as an alternative ("People use this or Check-in 2, whichever looks quicker"). A new visitor group starts with the first group's stops, so the plan keeps working. Results list each group. |
| Import from a picture | Pasted a venue file, changed its real width, created a plan; pasted a broken file and one without an exit; replaced and undid | Preview, rescaling, plain-language problems, a fix request to copy, and undo all worked. |
| Crowd simulation | Played the food distribution in the top view and 3D; followed a person with **Follow someone** | Both views show the same run. The person panel shows traits, goal and decisions. |
| Heat map | Turned it on in the top view and 3D | Colors and legend show in both; the legend says they are display settings, not safety limits. |
| Analytics | Opened the Summary, Charts, By place and Behavior tabs | Cards, six charts with table views, tables by place and visitor group, and Lifelike visitor numbers all show. |
| Optimization | Compared staffing on the food distribution (5 seconds) and the stadium (about 1 minute); ran the layout search on the food distribution (22 seconds) | Both answer in plain words with the trade-offs: the food answer lists Pickup's longer line, and the stadium answer lists about 165 fewer people served at Concessions (167 in model version 8). Stop ends a comparison. |
| Before and after | Watched the staffing suggestion side by side | The table matches the demo script: middle wait 22 min 33 sec to 19 min, finished per hour 140 to 164, not finished 108 to 58. |
| Accounts and sharing | Made an owner and an invited editor (throwaway accounts), a view link, and opened it without an account | The visitor sees the plan and **Save my own copy**, with no usernames and nothing to edit. The editor can change and save the plan, is told only the owner can change sharing, and isn't offered Delete. |
| Controls | Played, paused, reset, changed speed, jumped along the progress bar back and forth | The clock, lines and counts match the moment chosen. |

## What these results can and cannot say

They compare plans under the same assumptions and show where lines are likely to form. They do not predict a real event's waits, and they do not show that any layout is safe. Follow your venue's rules and the fire code.
