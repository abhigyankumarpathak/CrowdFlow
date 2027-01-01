# Test results: ready-made examples

These are simulated results, not measurements. Every example is an estimated layout, not a real venue, and its numbers are estimates chosen to look like a typical event of that kind.

**How they were made.** Each example was run with the staffing comparison the app uses: 30 simulated events per staffing plan, on seeds 1 to 30, so every plan faces the same 30 crowds (paired trials). Every way to share the same staff is tried when there are few enough; larger events start from the current plan and try one-person moves until none helps. Plans are ranked by the 95th-percentile wait, then the median wait, and a plan that leaves more people unfinished is never recommended. All examples have Lifelike visitors and needs (restrooms, hunger, thirst and tiredness) turned on, as new plans do. Model version 6, run on 2026-12-31.

**Trade-offs** lists anything that gets worse. Besides longer lines, the app now reports when a place that gives up staff serves clearly fewer people (at least 5 people and 5% fewer). That matters with Lifelike visitors, because people skip a slow optional stop instead of joining its line, so its line can look shorter while fewer people are served. Places that do the same job, such as two gates, are counted together.

**Columns.** Waits are time in line before service starts, added up over every stop, averaged over the 30 events. *Long wait* is the 95th percentile: 19 in 20 people waited less. *Longest line* is the most people in one line at once. *Finished* counts people who completed every required stop; *not finished* counts people who left early plus people still there when the event ended.

## Food distribution

400 people, 6 staff. 5 staffing plans tested.

| Plan | Staff | Median wait | Long wait (95th) | Longest line | Finished | Not finished |
|---|---|---|---|---|---|---|
| As set up | Check-in 3, Pickup 3 | 22 min 33 s | 1 hr 5 min | 99 | 292 | 108 |
| Recommended | Check-in 4, Pickup 2 | 19 min 0 s | 59 min 50 s | 95 | 342 | 58 |

**Trade-offs:** nothing in the table gets worse. The longest line at Pickup grows from 8 to 23, where the moved volunteer came from.

**What the app says:** “Move 1 person from Pickup to Check-in. 19 out of 20 people would wait 59 min 50 sec or less in total, down from 1 hr 5 min. About 58 people would not finish before the event ends, down from 108 people. The trade-off: the longest line grows at Pickup from 8 to 23 people.”

Moving one volunteer from pickup to check-in is the answer the app was built around: check-in is the slow step, so the same six people serve more. Pickup's line grows a little, as expected.

## Campus career fair

600 people, 3 staff. 2 staffing plans tested.

| Plan | Staff | Median wait | Long wait (95th) | Longest line | Finished | Not finished |
|---|---|---|---|---|---|---|
| As set up | Registration 2, Information desk 1 | 6 min 5 s | 13 min 32 s | 40 | 576 | 24 |

**No clear improvement:** no other way to share the same staff beat the plan as set up by enough to matter (10 seconds and 5% off the long wait, or 1% more people finishing), so the app says to keep it.

Registration and the information desk already have enough staff for these crowds.

## Outdoor festival

1,500 people, 11 staff. 210 staffing plans tested.

| Plan | Staff | Median wait | Long wait (95th) | Longest line | Finished | Not finished |
|---|---|---|---|---|---|---|
| As set up | Bag check 3, Food trucks 3, Food stand 3, Merchandise 1, First aid 1 | 3 min 11 s | 25 min 21 s | 78 | 1437 | 63 |
| Recommended | Bag check 4, Food trucks 2, Food stand 3, Merchandise 1, First aid 1 | 2 min 1 s | 24 min 44 s | 71 | 1468 | 32 |

**Trade-offs:** nothing in the table gets worse. The longest lines at Water station (32 to 36) and Restrooms east (62 to 66) grow a little, because more people get through bag check sooner. About 135 fewer meals are served at the food trucks and food stand together (932 instead of 1,067), because more people skip food when the lines look long.

**What the app says:** “Move 1 person from Food trucks to Bag check. 19 out of 20 people would wait 24 min 44 sec or less in total, down from 25 min 21 sec. About 32 people would not finish before the event ends, down from 63 people. The trade-off: the longest line grows at Water station from 32 to 36 people and at Restrooms east from 62 to 66 people. Also, about 135 fewer people get served at Food trucks and Food stand (932 instead of 1,067), because more people skip them or give up there.”

One person moves from a food truck to bag check, the first stop for everyone. An organizer should weigh the fewer meals served against about 31 more people finishing.

## Stadium entrance

2,000 people, 16 staff. 53 staffing plans tested.

| Plan | Staff | Median wait | Long wait (95th) | Longest line | Finished | Not finished |
|---|---|---|---|---|---|---|
| As set up | Bag check north 4, Bag check south 4, Gate A 1, Gate B 1, Gate C 1, Concessions 3, Team store 1, Guest services 1 | 3 min 45 s | 14 min 48 s | 91 | 1595 | 405 |
| Recommended | Bag check north 5, Bag check south 4, Gate A 1, Gate B 1, Gate C 2, Concessions 1, Team store 1, Guest services 1 | 1 min 44 s | 7 min 56 s | 72 | 1825 | 175 |

**Trade-offs:** nothing in the table gets worse, but about 165 fewer fans are served at concessions (89 instead of 254).

**What the app says:** “Move 1 person from Concessions to Bag check north and 1 person from Concessions to Gate C. 19 out of 20 people would wait 7 min 56 sec or less in total, down from 14 min 48 sec. About 175 people would not finish before the event ends, down from 405 people. The trade-off: about 165 fewer people get served at Concessions (89 instead of 254), because more people skip it or give up there.”

Most fans arrive in the last half hour, faster than three single-person gates can scan. The recommendation takes two people from concessions and puts them on a bag check and a gate, and about 230 more fans finish before the event ends. Concessions' longest line actually gets shorter (51 to 36), because fans who see a slow line skip food, which is optional, rather than join it. The real cost is about 165 fewer fans served at concessions, the trade-off an organizer would weigh. Gates A and B serve fewer people too, but only because fans move to the faster Gate C, so the app does not count that as a loss.

## School orientation

500 people, 6 staff. 10 staffing plans tested.

| Plan | Staff | Median wait | Long wait (95th) | Longest line | Finished | Not finished |
|---|---|---|---|---|---|---|
| As set up | Check-in 3, Student ID cards 2, School store 1 | 2 min 24 s | 23 min 54 s | 79 | 493 | 7 |

**No clear improvement:** no other way to share the same staff beat the plan as set up by enough to matter (10 seconds and 5% off the long wait, or 1% more people finishing), so the app says to keep it.

The longest line is at the restrooms right after the welcome talk ends, when everyone leaves at once. More stalls, or a break in the talk, would be the fix; staffing can't help because the restrooms have no staff.

## Conference

800 people, 10 staff. 84 staffing plans tested.

| Plan | Staff | Median wait | Long wait (95th) | Longest line | Finished | Not finished |
|---|---|---|---|---|---|---|
| As set up | Badges A to L 3, Badges M to Z 3, Coffee bar 3, Help desk 1 | 2 min 34 s | 23 min 12 s | 91 | 780 | 20 |
| Recommended | Badges A to L 3, Badges M to Z 2, Coffee bar 4, Help desk 1 | 2 min 44 s | 20 min 40 s | 91 | 785 | 15 |

**Trade-offs:** the median wait rises from 2 min 34 s to 2 min 44 s, and the longest line at Badges A to L grows from 23 to 26 as some people switch over from the slower M to Z desk. The two badge desks together serve about the same number of people.

**What the app says:** “Move 1 person from Badges M to Z to Coffee bar. 19 out of 20 people would wait 20 min 40 sec or less in total, down from 23 min 12 sec. About 15 people would not finish before the event ends, down from 20 people. The trade-off: the longest line grows at Badges A to L from 23 to 26 people.”

The recommendation moves one person from a badge desk to the coffee bar. The long wait falls, but the median wait rises by about 10 seconds because the badge desk now goes slower. The restroom rush after the keynote is the longest line, as at the orientation.

## Spring fair in the park

1,200 people, 5 staff. 6 staffing plans tested.

| Plan | Staff | Median wait | Long wait (95th) | Longest line | Finished | Not finished |
|---|---|---|---|---|---|---|
| As set up | Taco stand 2, Lemonade 2, Welcome tent 1 | 2 min 41 s | 12 min 29 s | 24 | 1172 | 28 |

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
| Optimization | Compared staffing on the food distribution (5 seconds) and the stadium (about 1 minute); ran the layout search on the food distribution (22 seconds) | Both answer in plain words with the trade-offs: the food answer lists Pickup's longer line, and the stadium answer lists about 165 fewer people served at Concessions. Stop ends a comparison. |
| Before and after | Watched the staffing suggestion side by side | The table matches the demo script: middle wait 22 min 33 sec to 19 min, finished per hour 140 to 164, not finished 108 to 58. |
| Accounts and sharing | Made an owner and an invited editor (throwaway accounts), a view link, and opened it without an account | The visitor sees the plan and **Save my own copy**, with no usernames and nothing to edit. The editor can change and save the plan, is told only the owner can change sharing, and isn't offered Delete. |
| Controls | Played, paused, reset, changed speed, jumped along the progress bar back and forth | The clock, lines and counts match the moment chosen. |

## What these results can and cannot say

They compare plans under the same assumptions and show where lines are likely to form. They do not predict a real event's waits, and they do not show that any layout is safe. Follow your venue's rules and the fire code.
