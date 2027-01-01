# How accurate is CrowdFlow?

CrowdFlow compares plans under stated assumptions. It does not predict exactly what will happen at a real event, and it does not certify that a venue is safe. This page lists what the simulation is checked against, what we measured, and which numbers are only our estimates.

All results below come from the automated tests (`npm test`) or from running the three ready-made scenarios with seeds 1 to 5. Model version 6, 2026-12-31. The sensitivity runs in section 5 were made with version 5; version 6 changed only how Lifelike visitors find routes, and the scenario figures moved by less than 1% when rerun.

**Version 7 (2027-01-01)** changed which side each place is served from, with Lifelike visitors on: a long side facing the entrance, with restroom doors on a long wall. The figures below were measured with version 6. Rerun with version 7 on seeds 1 to 5:

| Scenario | Middle wait | Long wait (95th) | Finished | Not finished |
|---|---|---|---|---|
| Food distribution | unchanged (22 min 47 s) | unchanged (67 min 44 s) | unchanged (293.4) | unchanged (106.6) |
| Career fair | 5 min 51 s to 5 min 37 s | 12 min 15 s to 11 min 46 s | 577.4 to 581.8 | 22.6 to 18.2 |
| Outdoor festival | 3 min 9 s to 3 min 8 s | 23 min 42 s to 26 min 52 s | 1,443.8 to 1,433.0 | 56.2 to 67.0 |

The festival's long wait rises about 13% and about 11 more people do not finish. Its bag check, food trucks, water station and restrooms all moved to a different side; we have not traced which change causes most of the rise. The behavior rates in the sections below were not rerun for version 7 and may differ by similar amounts for the career fair and festival.

**Version 8 (2027-01-01)** changed how lines look and where people stand, with Lifelike visitors on. Lines fold in lanes from the chosen side, and never form near doors or in front of other places. Each example place has a set side. People waiting step aside to spread-out quiet spots. People count the crowd heading to each place as well as its line (a new behavior number, 0.5 by default, our estimate). Rerun on seeds 1 to 5, from version 7:

| Scenario | Middle wait | Long wait (95th) | Finished | Not finished |
|---|---|---|---|---|
| Food distribution | 22 min 47 s to 23 min 0 s | 67 min 44 s to 63 min 39 s | 293.4 to 290.6 | 106.6 to 109.4 |
| Career fair | 5 min 37 s to 5 min 16 s | 11 min 46 s to 12 min 33 s | 581.8 to 583.8 | 18.2 to 16.2 |
| Outdoor festival | 3 min 8 s to 2 min 58 s | 26 min 52 s to 25 min 10 s | 1,433.0 to 1,435.0 | 67.0 to 65.0 |

Every change is under 10%, and about 3 people per example, in either direction. The behavior rates in the sections below were not rerun for versions 7 and 8.

**Version 9 (2027-01-01)** followed a third tester list, with Lifelike visitors on. Nobody stands in one spot for more than about 3 minutes (a new behavior number, `standMinutes`, our estimate); people with 5 or more minutes to fill browse a booth or sit down. A group at a stay-a-while place leaves after one shared time. One member keeps the place in line only when the restroom trip should end before the front. Audiences leave a talk from where each group stood. People wait at booths in rows along the front. Long lines fold away from the entrance and continue in a second block of lanes instead of piling up at the end. People keep out of the staff space behind counters. The examples changed too: four restroom stalls at the food distribution instead of two, registration and badge desks turned to face the entrance, a second restroom block at the orientation and the conference, more stalls at the festival, and the festival's family games moved away from the food truck line. Rerun on seeds 1 to 5, from version 8:

| Scenario | Middle wait | Long wait (95th) | Finished | Not finished |
|---|---|---|---|---|
| Food distribution | 23 min 0 s to 20 min 31 s | 63 min 39 s to 44 min 7 s | 290.6 to 306.0 | 109.4 to 94.0 |
| Career fair | 5 min 16 s to 6 min 3 s | 12 min 33 s to 13 min 27 s | 583.8 to 577.2 | 16.2 to 22.8 |
| Outdoor festival | 2 min 58 s to 2 min 46 s | 25 min 10 s to 21 min 30 s | 1,435.0 to 1,423.8 | 65.0 to 76.2 |

The food distribution's long wait falls by about a third, mostly because its restroom line no longer holds people up (four stalls instead of two). About 7 more people leave the career fair and 11 more leave the festival, about 1% of each crowd; most of them leave after repeated long waits. We tried a shorter wait before coming back to a line (8 minutes instead of 15), but twice as many people then gave up on a stop they came for, so it stays at 15. People still open the food distribution in a line of 44 to 52 (seeds 1 to 5). The behavior rates in the sections below were not rerun for versions 7 to 9.

## 1. The engine's arithmetic

This check is on the code itself, not on real-world behavior. Check-in takes 60 seconds, pickup takes 30, demand is continuous and walking is off. After warm-up the steady throughput must match the capacity of the slower station.

| Check-in staff | Pickup staff | Expected throughput | CrowdFlow |
|---|---|---|---|
| 3 | 3 | 180 per hour | 180 per hour |
| 4 | 2 | 240 per hour | 240 per hour |

Tested in `src/sim/simulation.test.js`. The test passes.

**Lifelike visitors off gives identical results.** With the setting off, the engine runs exactly the same code as before and draws no extra random numbers. Old plans and the benchmark give the same results to the last digit (`src/sim/legacy.test.js`, `src/sim/lifelike.test.js`).

**Fair comparisons.** Each group's traits come only from the seed and the group's number, never from staffing. A test checks that two staffing plans with the same seed meet exactly the same people with the same traits.

**Playback never changes results.** Jumping along the progress bar runs the engine in chunks without placing bodies. A test checks that this gives exactly the same positions and results as stepping one at a time (`src/sim/playback.test.js`).

## 2. Capacity by hand for each scenario

A staffed place can serve at most **staff × 3,600 ÷ seconds per person** people an hour. Multiplying by the hours it is open gives the most it can serve in the whole event. If more people need it than that, some cannot finish, however the crowd behaves. These are worked by hand and compared with the simulation with Lifelike visitors off (seeds 1 to 3), so behavior doesn't blur the arithmetic.

| Scenario | Place | Capacity per hour | Hours open | Most it can serve | People who need it | What the simulation shows |
|---|---|---|---|---|---|---|
| Food distribution | Check-in, 3 staff × 60 s | 180 | 2 (opens at minute 5 of 125) | 360 | 400 | At least 40 can't finish. The simulation leaves 49 not finished: the 40, plus 9 checked in but still at pickup or walking out at the end. |
| Food distribution | Pickup, 3 staff × 30 s | 360 | 2 | 720 | About 350 (90%) | Check-in lets through at most 180 an hour, so pickup runs under half full. Average pickup wait: under 10 seconds. |
| Food distribution | Check-in with 4 staff, pickup with 2 | 240 and 240 | 2 | 480 and 480 | 400 and about 360 | Both can keep up, which is why moving one volunteer helps. Pickup then runs near capacity at the busiest times, so its line grows (8 to 23 people in the comparison). |
| Career fair | Registration, 2 staff × 30 s | 240 | 3 | 720 | 600, in three waves | Enough over the day, but each wave arrives faster than 240 an hour. Lines build in waves; 30 people are still in line or walking at the end. |
| Career fair | Information desk, 1 staff × 45 s | 80 | 3 | 240 | About 45 | Far under capacity. Short waits. |
| Festival | Bag check, 3 staff × 20 s | 540 | 4 | 2,160 | 1,500, steady over 3.6 hours (about 420 an hour) | 77% busy. Short lines. |
| Festival | Food trucks, 3 staff × 60 s | 180 | 4 | 720 | About 620 | 86% busy, with random arrivals on top. Long lines, which is why the festival's long wait is 71 minutes with Lifelike visitors off. |
| Festival | Food stand, 3 staff × 60 s | 180 | 4 | 720 | About 400 | 56% busy. Moderate lines. |
| Festival | Merchandise, 1 staff × 60 s | 60 | 4 | 240 | About 190 | 80% busy. Lines at busy times. |

The simulation never serves more than a place's capacity, and it leaves at least as many people unfinished as the arithmetic says it must. Self-service places work the same way, with spots in place of staff: the festival's west restrooms have 6 spots × 3,600 ÷ 150 s = 144 visits an hour.

## 3. Lifelike visitors compared with research

"Target" is what the source reports. "CrowdFlow" is our result. Where a source was read only in a summary, it is marked **unverified** and the value is treated as our estimate.

| Behavior | Source | Target | CrowdFlow | Difference |
|---|---|---|---|---|
| People in line when a food distribution opens | Nutrition Policy Institute (2025), eight sites with lines | About 56 on average | 44 to 52 in version 9, 46 to 57 before (food scenario, seeds 1–5) | Within the range. Sites varied a lot. |
| Visible line length drives joining, not the true wait | Lu, Musalem, Olivares and Schilkrut (2013) | People respond to the count they can see. Adding servers changes little. | Joining depends on the head count. Extra servers count only partly (`serverAwareness` 0.6). | Direction matches. The size is our estimate. |
| Chance of not joining rises smoothly with line length | Lu et al. (2013), as above | A smooth rise, not a fixed threshold | Smooth S-shaped curve. Tested to rise steadily. | Matches. |
| Waits look longer than they are | Hornik (1984), **unverified** | About 36% overestimate | 36% average, with a wide spread | The value is taken from summaries only. |
| Leaving a line is likeliest partway through | Janakiraman, Meyer and Hoch (2011) | Low at first, highest in the middle, low near the front | The hazard peaks in the middle (tested). Food scenario: leaving per minute of waiting peaks between 2 and 20 minutes. | Shape matches. The size is our estimate. |
| More people behind you, less leaving | Zhou and Soman (2003) | Fewer people leave when many stand behind them | Leaving falls as people behind rise (tested) | Direction matches. The size is our estimate. |
| Being last makes leaving and switching likelier | Buell (2021), via Harvard Business School summary | About twice as likely. Press coverage reports up to four times; **unverified**. | Twice as likely (`lastPlace` 2) | Matches the summary. The paper was not read. |
| Switchers lose time | Buell (2021) | About 57 seconds longer on average | Festival: about 10 switches per run. Switchers waited 2.9 to 7.8 minutes from first joining a line; others waited 1.1 to 1.4. | Too few switches to compare fairly. Switchers had been in unusually long lines. |
| Share of visitors who stop at more than half the booths | Serrell (1998); pooled reanalysis by Asensio et al. | About 30% ("diligent visitors") | Career fair: 26%. Festival: 11%. | Career fair is close. At the festival, many visitors come for food and the stage, not booths. The target comes from museums. |
| Interest falls with each stop and over time | Bitgood, museum fatigue | Fewer and shorter stops later in a visit | Stop chance falls with each stop and halves every 90 minutes (our estimate) | Direction matches. The size is our estimate. |
| Crowds draw crowds | Milgram, Bickman and Berkowitz (1969) | 1 person looking up: 42% of passers-by look. 15 people: 86% look. | Look chance 1 − 0.64·e^(−0.1·crowd): 42% at 1, 86% at 15 | Fitted to the two published points. Past `crowdLimit` people avoid the booth (our estimate). |
| Restroom visit length | Rawls (1988), Virginia Tech | Women 153–181 s, men 84–113 s on average | Women 165 s, men 98 s on average, varied per person | Within the measured ranges. |
| How often adults need a restroom | MyHealth Alberta | About every 3–4 hours | Every 3.5 hours on average. Children more often (our estimate). | Matches. The restroom share of visitors was 24–38% in the scenarios. |
| Group walking speed | Moussaïd et al. (2010) | v = 1.26 − 0.04 × size m/s in light crowds | Each extra member slows a group by 3% | Matches population A. Population B in the paper slowed more (0.08 per member). |
| The area just inside an entrance | Underhill, Why We Buy, **unverified** | People ignore a 3–5 m "decompression zone" in stores | Booths within 4 m of an entrance are not noticed | Taken from summaries. Not checked for events. |
| Talks: arriving, leaving early, burst at the end | Brief, our estimate | People gather just before, some leave early, most leave at the end | Festival main stage: 28 people 10 min before, 114 at the start, latecomers until minute 120, 252 → 238 in the last 15 minutes, 0 at the end | Matches the expected shape. No measured target. |

## 4. The three scenarios, Lifelike visitors on and off

Averages over seeds 1 to 5. "Left early" means a person had a reason to leave. "Still there" means inside when the event ended. Both count as not finished.

| Scenario | Lifelike visitors | Finished | Left early | Still there | Median wait | 95th-percentile wait |
|---|---|---|---|---|---|---|
| Food distribution (400) | Off | 351 | 0 | 49 | 43.6 min | 58.2 min |
| Food distribution (400) | On | 293 | 88 | 19 | 22.8 min | 67.7 min |
| Campus career fair (600) | Off | 570 | 0 | 30 | 10.3 min | 23.0 min |
| Campus career fair (600) | On | 577 | 22 | 1 | 5.8 min | 12.3 min |
| Outdoor festival (1,500) | Off | 1,299 | 23 | 178 | 9.3 min | 71.3 min |
| Outdoor festival (1,500) | On | 1,444 | 56 | 0 | 3.1 min | 23.7 min |

What this shows:

- **With Lifelike visitors on, waits are shorter but more people leave.** Real visitors skip long lines, come back later or give up, so the median wait falls. Not finished still counts everyone who left.
- **At the food distribution, demand is higher than check-in can handle.** Three check-in volunteers serve at most 360 people in two hours, and 400 come. With the setting off, 49 people are still in line at the end. With it on, 88 leave and 19 are still there. Seed 1 gives these reasons for leaving: 54 gave up on something they came for, 15 were worn out, 8 were frustrated after long waits and 4 ran out of time. We have no measured target for how many people leave a food line. Treat this as an estimate.
- **Booth visits at the career fair** average 2.5 of 6 booths per person and 2.2 minutes per stop, and 56% of stops are real engagements. These come from our estimates and the stay set for each booth.
- **The festival** has many optional stops, and visitors skip about 1,200 of them per run. A skipped optional stop does not stop a person from finishing.

## 5. Which settings move the results most

Staffing and service times set capacity and matter most, as the benchmark shows. Among the behavior numbers, we changed each one to half and one and a half times its default, one at a time. We used the food distribution and career fair scenarios with Lifelike visitors and needs on, averaged over seeds 1 and 2. The largest effects were:

| Setting | Scenario | Not finished (half → 1.5×) | Median wait (half → 1.5×) |
|---|---|---|---|
| Hours between restroom visits | Food | 39% → 25% | 23.9 → 23.4 min |
| Children's energy | Food | 34% → 26% | 23.2 → 23.4 min |
| Restroom visit length, women | Food | 23% → 31% | 22.9 → 23.3 min |
| Energy lost per hour of standing | Food | 25% → 32% | 23.3 → 23.1 min |
| Bad waits before leaving | Career fair | 8% → 2% | 5.3 → 5.9 min |
| Patience for an ordinary line | Career fair | 7% → 3% | 3.7 → 7.2 min |
| Patience for an ordinary line | Food | 30% → 27% | 13.6 → 30.8 min |
| Extra patience for something they need | Food | 29% → 27% | 15.2 → 29.2 min |
| How much extra servers count | Food | 29% → 26% | 18.7 → 28.8 min |

What this means:

- **With needs on, restroom capacity matters a lot at the food distribution.** When these runs were made it had two restroom spots for 400 people (four since version 9). When people need to go more often, or each visit takes longer, restroom lines grow and more people leave. That is a useful warning for organizers, but the size of the effect rests on our estimates.
- **Energy settings change how many people leave worn out**, mostly in groups with children and people standing in long lines.
- **Patience mainly changes how long people wait, not how many finish.** More patient visitors stay in line longer, so the median wait doubles while the share not finished barely moves.
- With needs off, which is the default, the restroom and energy numbers have no effect.

## 6. What we could not verify

- Hornik (1984), the 36% overestimate: read only in summaries.
- Buell (2021), four times more quitting and twice as much switching: press coverage only. The HBS summary reports about twice as likely, which we use.
- Underhill's 3–5 m entrance zone: from summaries, and about stores, not events.
- Typical stay at trade-show or fair booths: no source found. The 1–3 minute short stop and the engagement length are our estimates.
- How many people leave food distribution lines: no measured source found.
- Group formation (side by side or V shape) is drawn only. It does not change results.

## Sources

- Lu, Y., Musalem, A., Olivares, M., Schilkrut, A. (2013). Measuring the Effect of Queues on Customer Purchases. *Management Science* 59(8). https://ideas.repec.org/a/inm/ormnsc/v59y2013i8p1743-1763.html
- Janakiraman, N., Meyer, R. J., Hoch, S. J. (2011). The psychology of decisions to abandon waits for service. *Journal of Marketing Research* 48(6).
- Zhou, R., Soman, D. (2003). Looking Back: Exploring the Psychology of Queuing and the Effect of the Number of People Behind. *Journal of Consumer Research* 29(4). https://mark.hkust.edu.hk/files/staff/Rongrong/mkrrzhou%20JCR%202003-Mar.pdf
- Buell, R. W. (2021). Last-Place Aversion in Queues. *Management Science*. https://pubsonline.informs.org/doi/10.1287/mnsc.2020.3619
- Maister, D. (1985). The Psychology of Waiting Lines. https://davidmaister.com/?p=747
- Hornik, J. (1984). Cited in summaries for a 36% overestimate of waits. Unverified.
- Milgram, S., Bickman, L., Berkowitz, L. (1969). Note on the drawing power of crowds of different size. *Journal of Personality and Social Psychology* 13(2). https://doi.org/10.1037/h0028070
- Moussaïd, M., Perozo, N., Garnier, S., Helbing, D., Theraulaz, G. (2010). The walking behaviour of pedestrian social groups and its impact on crowd dynamics. *PLoS ONE*. https://www.ncbi.nlm.nih.gov/pmc/articles/PMC2850937/
- Serrell, B. (1998), and the pooled reanalysis by Asensio et al., Repaying attention to visitor behavior. https://www.cambridge.org/core/journals/spanish-journal-of-psychology/article/repaying-attention-to-visitor-behavior-a-reanalysis-using-metaanalytic-techniques/4041B023D23ADAB5471170120672074C
- Bitgood, S., attention-value model and museum fatigue. https://en.wikipedia.org/wiki/Museum_fatigue
- Underhill, P. Why We Buy, the decompression zone. From summaries.
- Rawls, S. (1988). Restroom usage in selected public buildings and facilities. Virginia Tech. https://vtechworks.lib.vt.edu/items/0ab3b38f-6b97-48f9-b772-3926f8950f9e
- Nutrition Policy Institute (2025). SNAP benefit disruption and charitable food programs. https://ucanr.edu/program/nutrition-policy-institute/article/snap-benefit-disruption-charitable-food-programs
- MyHealth Alberta, How the bladder works. https://myhealth.alberta.ca/Learning/self-catheterization/how-the-bladder-works/how-often-should-the-bladder-empty
- Weidmann, U. (1993). Transporttechnik der Fussgänger. Used for slowing in crowds, in `src/sim/walking.js`.

Follow your venue's rules and the local fire code. CrowdFlow does not replace them.
