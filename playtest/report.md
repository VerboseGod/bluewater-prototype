# Bluewater playtest

Headless play at 60 Hz fixed step (0.01667 s), 11 kn true wind (5.66 m/s), steady wind, waves off. Wall clock 1.1 s for every scenario below. Thresholds are the bars in the scenario file. A miss is left as a miss.

| Scenario | Pilot | Mode | Result | Sim time | Key numbers |
| --- | --- | --- | --- | --- | --- |
| Autopilot beat | expert | Manual | pass | 36.0 s | VMG 2.70 kn, 2 tacks, kept 51% |
| Upwind beat | expert | Manual | pass | 2 min 9 s | VMG 2.78 kn, 3 tacks, kept 51% |
| Downwind run | expert | Assisted | pass | 1 min 54 s | 2 gybes, 0 capsizes, mark |
| Out of irons | expert | Manual | pass | 4.4 s | recover 4.4 s |
| Beam reach | expert | Manual | pass | 40.0 s | 5.32 kn vs 5.9 kn polar |
| Man overboard | expert | Assisted | pass | 38.5 s | pickup 38.5 s |
| Novice, 10 minutes | novice | Assisted | pass | 4 min 26 s | mark 4 min 26 s |
| Monkey, 90 seconds | monkey | Manual | pass | 1 min 30 s | stuck 44.2 s, no NaN, 11 capsizes |
| Monkey, 30 minutes | monkey | Assisted | pass | 30 min 0 s | stuck 0.6 s, no NaN, 0 capsizes |

## Findings

Every scenario cleared its threshold.

## Can a non-sailor sail in 10 minutes?

**Yes.**

The novice policy is a learner: about 0.4 s of helm delay, too much rudder, a wandering close-hauled angle, and the sheet left alone most of the time so Assisted can trim. They reached the mark in 4 min 26 s. Mean speed 3.27 kn, 14 tacks, 0 capsizes, longest stop 0.6 s. The limit is 10 simulated minutes, Assisted, steady 11 kn.

## Would a real sailor trust it to teach?

**Yes.**

Upwind, realized VMG was 2.78 kn over 3 tacks in 2 min 9 s. Tacks averaged 3.3 s and kept 51% of entry speed (a good one is about 4–5 s and about 60%). The beam reach settled at 5.32 kn against the 5.9 kn polar. In irons, Manual was sailing at 4.4 s (1.01 kn, 65° off the wind) after backing the sail. Downwind in Assisted: 2 gybes, 0 capsizes, mark reached. The man-overboard drill was picked up in 38.5 s with 1 failed attempt. That is shy of the 60% a clean tack keeps, so the tack is a demonstration of getting through the wind more than of a racing tack. A sailor could hand this to a beginner: the beat makes its VMG, the reach is near the polar, irons has a way out, a gybe in Assisted stays upright, the pickup works, and a clumsy sailor still reaches a mark.

## What each run measured

### Autopilot beat

The browser hook (?autopilot=expert) sails this course. The lane is tight so two tacks fit in about half a minute. The mark is far upwind; this run only has to tack twice.

Speed mean 4.17 kn, max 4.90 kn. Heel mean 12.4°, max 43.1°. Leeway mean 5.8°. AWA mean 30°, TWA mean 43°. VMG up 2.70 kn, down -2.70 kn. 2 tacks, 0 gybes, tack 3.3 s, kept 51%. 0 capsizes. Longest stop 0.0 s.

### Upwind beat

Expert boat, Manual trim, to a mark 200 m upwind. Pass needs the mark, a realized VMG of at least 2.2 kn, and between 1 and 8 tacks. The documented close-hauled boat is about 4.7–4.9 kn, so 2.2 kn made good leaves room for the tacks and still rejects a boat that will not point.

Speed mean 4.35 kn, max 4.89 kn. Heel mean 12.7°, max 43.1°. Leeway mean 6.0°. AWA mean 31°, TWA mean 44°. VMG up 2.78 kn, down -2.78 kn. 3 tacks, 0 gybes, tack 3.3 s, kept 51%. 0 capsizes. Longest stop 0.0 s.

### Downwind run

Expert boat, Assisted, to a mark 230 m downwind. The run has to include a gybe and must not capsize. A gybe in 11 kn with the sheet eased and no hike can knock the boat down; Assisted raises the capsize angle, it does not make a dumped gybe safe.

Speed mean 4.45 kn, max 4.54 kn. Heel mean 3.4°, max 32.2°. Leeway mean 0.6°. AWA mean 135°, TWA mean 152°. VMG up -3.92 kn, down 3.92 kn. 0 tacks, 2 gybes, no measured tack. 0 capsizes. Longest stop 0.0 s.

### Out of irons

0 kn, head to wind, Manual. Recover means backing the sail (RB / back-sail), falling off to at least 40°, and making 1 kn of way, all inside 20 s.

Speed mean 0.59 kn, max 1.47 kn. Heel mean 14.9°, max 34.2°. Leeway mean 148.3°. AWA mean 36°, TWA mean 36°. VMG up -0.43 kn, down 0.43 kn. 1 tacks, 0 gybes, no measured tack. 0 capsizes. Longest stop 0.3 s.

### Beam reach

Expert holds a beam reach in Manual. The settled speed over the last 12 s has to be at least 85% of the 5.9 kn polar from the feel notes.

Speed mean 5.19 kn, max 5.50 kn. Heel mean 14.1°, max 31.6°. Leeway mean 2.4°. AWA mean 63°, TWA mean 88°. VMG up -0.02 kn, down 0.02 kn. 0 tacks, 0 gybes, no measured tack. 0 capsizes. Longest stop 0.0 s.

### Man overboard

Assisted man-overboard drill, the same fender the lesson uses. Sail away on a beam reach, tack, come back on a close reach, stop to windward, and pick it up.

Speed mean 2.98 kn, max 4.97 kn. Heel mean 9.8°, max 26.4°. Leeway mean 3.4°. AWA mean 71°, TWA mean 85°. VMG up -0.00 kn, down 0.00 kn. 2 tacks, 0 gybes, tack 1.9 s, kept 38%. 0 capsizes. Longest stop 0.0 s.

### Novice, 10 minutes

A learner in Assisted: delayed helm, over-steering, a wandering angle near 70°, sheet mostly untouched. The mark is 130 m upwind. Pass is reaching it inside 10 simulated minutes.

Speed mean 3.27 kn, max 5.90 kn. Heel mean 11.4°, max 36.0°. Leeway mean 18.8°. AWA mean 46°, TWA mean 59°. VMG up 0.87 kn, down -0.87 kn. 14 tacks, 0 gybes, tack 3.7 s, kept 27%. 0 capsizes. Longest stop 0.6 s.

### Monkey, 90 seconds

Same random gamepad as the half-hour soak, cut short so CI can catch a NaN or an immediate soft-lock. A stuck state is speed under 0.1 kn for more than 60 s.

Speed mean 0.38 kn, max 2.97 kn. Heel mean 48.9°, max 64.5°. Leeway mean 154.0°. AWA mean 19°, TWA mean 20°. VMG up -0.28 kn, down 0.28 kn. 4 tacks, 0 gybes, tack 5.4 s, kept 12%. 11 capsizes. Longest stop 44.2 s.

### Monkey, 30 minutes

Random tiller, sheet, hike, back-sail, and recovery buttons for 30 simulated minutes in Assisted. Pass is no NaN and no stretch of speed under 0.1 kn longer than 60 s. Assisted rights a capsize that is not actually being recovered. CI also runs the 90 s Manual burst of the same seed.

Speed mean 0.62 kn, max 4.28 kn. Heel mean 26.2°, max 57.9°. Leeway mean 119.3°. AWA mean 47°, TWA mean 48°. VMG up -0.44 kn, down 0.44 kn. 115 tacks, 2 gybes, tack 7.7 s, kept 10%. 0 capsizes. Longest stop 0.6 s.
