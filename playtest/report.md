# Bluewater playtest

Headless play at 60 Hz fixed step (0.01667 s), 11 kn true wind (5.66 m/s), steady wind, waves off. Wall clock 1.0 s for every scenario below. Thresholds are the bars in the scenario file. A miss is left as a miss.

| Scenario | Pilot | Mode | Result | Sim time | Key numbers |
| --- | --- | --- | --- | --- | --- |
| Autopilot beat | expert | Manual | pass | 36.0 s | VMG 2.53 kn, 2 tacks, kept 49% |
| Upwind beat | expert | Manual | pass | 2 min 13 s | VMG 2.70 kn, 3 tacks, kept 49% |
| Downwind run | expert | Assisted | pass | 1 min 54 s | 2 gybes, 0 capsizes, mark |
| Out of irons | expert | Manual | pass | 4.1 s | recover 4.1 s |
| Beam reach | expert | Manual | pass | 40.0 s | 5.26 kn vs 5.9 kn polar |
| Man overboard | expert | Assisted | pass | 32.5 s | pickup 32.5 s |
| Novice, 10 minutes | novice | Assisted | pass | 2 min 46 s | mark 2 min 46 s |
| Monkey, 90 seconds | monkey | Manual | pass | 1 min 30 s | stuck 58.1 s, no NaN, 1 capsizes |
| Monkey, 30 minutes | monkey | Assisted | pass | 30 min 0 s | stuck 0.7 s, no NaN, 0 capsizes |

## Findings

Every scenario cleared its threshold.

## Can a non-sailor sail in 10 minutes?

**Yes.**

The novice policy is a learner: about 0.4 s of helm delay, too much rudder, a wandering close-hauled angle, and the sheet left alone most of the time so Assisted can trim. They reached the mark in 2 min 46 s. Mean speed 4.58 kn, 7 tacks, 0 capsizes, longest stop 0.0 s. The limit is 10 simulated minutes, Assisted, steady 11 kn.

## Would a real sailor trust it to teach?

**Yes.**

Upwind, realized VMG was 2.70 kn over 3 tacks in 2 min 13 s. Tacks averaged 3.3 s and kept 49% of entry speed (a good one is about 4–5 s and about 60%). The beam reach settled at 5.26 kn against the 5.9 kn polar. In irons, Manual was sailing at 4.1 s (1.01 kn, 71° off the wind) after backing the sail. Downwind in Assisted: 2 gybes, 0 capsizes, mark reached. The man-overboard drill was picked up in 32.5 s with 1 failed attempt. That is shy of the 60% a clean tack keeps, so the tack is a demonstration of getting through the wind more than of a racing tack. A sailor could hand this to a beginner: the beat makes its VMG, the reach is near the polar, irons has a way out, a gybe in Assisted stays upright, the pickup works, and a clumsy sailor still reaches a mark.

## What each run measured

### Autopilot beat

The browser hook (?autopilot=expert) sails this course. The lane is tight so two tacks fit in about half a minute. The mark is far upwind; this run only has to tack twice.

Speed mean 3.94 kn, max 4.90 kn. Heel mean 12.5°, max 43.3°. Leeway mean 6.6°. AWA mean 31°, TWA mean 43°. VMG up 2.53 kn, down -2.53 kn. 2 tacks, 0 gybes, tack 3.4 s, kept 49%. 0 capsizes. Longest stop 0.0 s.

### Upwind beat

Expert boat, Manual trim, to a mark 200 m upwind. Pass needs the mark, a realized VMG of at least 2.2 kn, and between 1 and 8 tacks. The documented close-hauled boat is about 4.7–4.9 kn, so 2.2 kn made good leaves room for the tacks and still rejects a boat that will not point.

Speed mean 4.23 kn, max 4.89 kn. Heel mean 13.4°, max 43.3°. Leeway mean 6.3°. AWA mean 31°, TWA mean 44°. VMG up 2.70 kn, down -2.70 kn. 3 tacks, 0 gybes, tack 3.3 s, kept 49%. 0 capsizes. Longest stop 0.0 s.

### Downwind run

Expert boat, Assisted, to a mark 230 m downwind. The run has to include a gybe and must not capsize. A gybe in 11 kn with the sheet eased and no hike can knock the boat down; Assisted raises the capsize angle, it does not make a dumped gybe safe.

Speed mean 4.46 kn, max 4.66 kn. Heel mean 4.6°, max 32.1°. Leeway mean 0.5°. AWA mean 135°, TWA mean 152°. VMG up -3.93 kn, down 3.93 kn. 0 tacks, 2 gybes, no measured tack. 0 capsizes. Longest stop 0.0 s.

### Out of irons

0 kn, head to wind, Manual. Recover means backing the sail (RB / back-sail), falling off to at least 40°, and making 1 kn of way, all inside 20 s.

Speed mean 0.59 kn, max 1.43 kn. Heel mean 14.1°, max 28.7°. Leeway mean 152.1°. AWA mean 36°, TWA mean 36°. VMG up -0.45 kn, down 0.45 kn. 1 tacks, 0 gybes, no measured tack. 0 capsizes. Longest stop 0.3 s.

### Beam reach

Expert holds a beam reach in Manual. The settled speed over the last 12 s has to be at least 85% of the 5.9 kn polar from the feel notes.

Speed mean 5.15 kn, max 5.45 kn. Heel mean 14.3°, max 31.1°. Leeway mean 2.3°. AWA mean 63°, TWA mean 88°. VMG up -0.03 kn, down 0.03 kn. 0 tacks, 0 gybes, no measured tack. 0 capsizes. Longest stop 0.0 s.

### Man overboard

Assisted man-overboard drill, the same fender the lesson uses. Sail away on a beam reach, tack, come back on a close reach, stop to windward, and pick it up.

Speed mean 3.54 kn, max 5.58 kn. Heel mean 9.7°, max 26.5°. Leeway mean 2.7°. AWA mean 70°, TWA mean 87°. VMG up -0.02 kn, down 0.02 kn. 2 tacks, 0 gybes, tack 1.4 s, kept 41%. 0 capsizes. Longest stop 0.0 s.

### Novice, 10 minutes

A learner in Assisted: delayed helm, over-steering, a wandering angle near 70°, sheet mostly untouched. The mark is 130 m upwind. Pass is reaching it inside 10 simulated minutes.

Speed mean 4.58 kn, max 6.03 kn. Heel mean 9.9°, max 36.8°. Leeway mean 5.5°. AWA mean 46°, TWA mean 64°. VMG up 1.41 kn, down -1.41 kn. 7 tacks, 0 gybes, tack 1.9 s, kept 33%. 0 capsizes. Longest stop 0.0 s.

### Monkey, 90 seconds

Same random gamepad as the half-hour soak, cut short so CI can catch a NaN or an immediate soft-lock. A stuck state is speed under 0.1 kn for more than 60 s.

Speed mean 0.20 kn, max 2.98 kn. Heel mean 50.9°, max 64.5°. Leeway mean 155.4°. AWA mean 15°, TWA mean 15°. VMG up -0.12 kn, down 0.12 kn. 2 tacks, 0 gybes, no measured tack. 1 capsizes. Longest stop 58.1 s.

### Monkey, 30 minutes

Random tiller, sheet, hike, back-sail, and recovery buttons for 30 simulated minutes in Assisted. Pass is no NaN and no stretch of speed under 0.1 kn longer than 60 s. Assisted rights a capsize that is not actually being recovered. CI also runs the 90 s Manual burst of the same seed.

Speed mean 0.81 kn, max 4.95 kn. Heel mean 28.2°, max 55.2°. Leeway mean 90.7°. AWA mean 53°, TWA mean 56°. VMG up -0.35 kn, down 0.35 kn. 20 tacks, 2 gybes, tack 4.1 s, kept 11%. 0 capsizes. Longest stop 0.7 s.
