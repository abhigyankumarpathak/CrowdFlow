# CrowdFlow demo script (about 2 minutes)

For recording a narrated screen demo of the live site: https://crowdflow-wil6.onrender.com

**Before recording**
- Use a laptop in a normal browser window (Chrome, Safari or Edge), at least 1280 pixels wide.
- Open the site once beforehand. Render can take up to a minute to wake the site after a quiet spell.
- Use a fresh browser window (or a private one) so the plans page shows the ready-made examples without old plans.
- For a cleaner recording of the simulation itself, **Present full screen** (next to Crowd density) fills the screen with the view and fades its controls while playing. Press Escape to return to the page for the staffing steps.
- Every number below is what the site itself produced for the food distribution example, checked on 2027-01-01 with model version 9. If the simulation is updated, play it through once and read the numbers off the screen instead.

| Time | Do this | Say this |
|---|---|---|
| 0:00 | Show the plans page. | "You're running a food distribution. Four hundred people are coming, and you have six volunteers. How many should check people in, and how many should hand out food? Most organizers guess. CrowdFlow lets you test it before the doors open." |
| 0:12 | Click **Food distribution**. | "This is a ready-made food distribution: a check-in table, a pickup table, restrooms and a rest area. Three volunteers at check-in, three at pickup." |
| 0:20 | Scroll to **Venue**. Choose **60×**, then **Play**. | "Every figure is one visitor. They come alone or with family, walk at their own pace, and wait in line. Watch check-in." |
| 0:32 | Let the check-in line build. Turn on **Crowd density**. | "The line at check-in keeps growing. Crowd density shows where people have crowded over the event so far: red means more than three and a half people per square meter on average. These colors are for spotting busy areas, not safety limits." |
| 0:45 | Click **3D view**, then **Walk**. Let it play for a few seconds. | "Here's the same simulation in 3D, standing where a volunteer would see the check-in line. It's one run, so it always matches the top view." |
| 0:55 | Scroll up to **How should you share your 6 staff?** Click **Compare staffing**. It takes a few seconds. | "Now let CrowdFlow test every way to share the same six volunteers. Each plan gets thirty simulated events with exactly the same visitors." |
| 1:05 | Point to the answer: **Move 1 person from Pickup to Check-in.** | "The answer, in plain words: move one volunteer from pickup to check-in." |
| 1:12 | Click **Watch side by side**. Choose **60×**, then **Play**. | "Here are both plans side by side, with the same crowd arriving at the same moments. On the right, the check-in line stays shorter." |
| 1:30 | Scroll to the table under the two views. | "Averaged over thirty events: the middle wait drops from about twenty and a half minutes to nineteen. Finished per hour rises from 147 to 170. And people who don't get through fall from 94 to 45, more than half. Same six volunteers, no extra cost." |
| 1:45 | Click **Use the suggested staffing**. Point to **Undo** in the bar that appears. | "One click applies it, and you can undo it." |
| 1:52 | Stay on the plan. | "CrowdFlow compares plans under the assumptions you enter. It doesn't certify a venue as safe, so always follow your venue's rules and the fire code. But it helps you find the problem before the doors open." |

## Numbers shown in this demo

From the live site's food distribution scenario, staffing comparison (30 simulated events per plan, same arrivals):

| Measure | 3 at check-in, 3 at pickup | 4 at check-in, 2 at pickup |
|---|---|---|
| Middle wait | 20 min 34 sec | 18 min 55 sec |
| Long wait (19 in 20) | 44 min 39 sec | 39 min 39 sec |
| Longest line | 99 | 97 |
| Finished per hour | 147 | 170 |
| Not finished | 94 | 45 |

## If something goes wrong

- **The site is slow to open:** Render is waking it. Wait and reload.
- **The comparison says "Keep your current staffing":** the plan was changed. Go back to **All plans**, open **Food distribution** again, and compare once more.
- **The 3D view doesn't start:** the browser has WebGL turned off. Skip that step; the top view shows the same simulation.
