# Controls

Standard Gamepad, the mapping Edge on Xbox reports. The same button does the same thing in every mode, except the rows marked under Exceptions.

| Index | Button | Action |
| --- | --- | --- |
| Left stick X | LS | Steer the bow. Push right, the bow goes right. Settings can invert it. |
| Left stick Y | LS | Move through a menu. Up and down. |
| 7 | RT | Trim the sheet in. Analogue, so holding it keeps pulling. |
| 6 | LT | Ease the sheet out. Analogue. |
| 0 | A | Select in every menu. While sailing, A hikes out to windward. A does not tack. |
| 1 | B | Back in every menu. Skip the intro. While sailing, hold B to move in, across the boat, toward the leeward side. |
| 2 | X | Graphics, Low or High. One press. |
| 3 | Y | Assisted or Manual trim. One press. |
| 4 | LB | Cycle the wind in Docking and Harbour. One press. |
| 5 | RB | Hold to back the sail: the boom is pushed out against the wind so the bow can fall off when you are in irons. A press ties bow and stern lines in Docking, and throws the mooring line in Harbour. In co-op the helm's RB calls the tack, and LB backs the sail. |
| 8 | View | Controls diagram for the mode you are in. One press. Press again, or B, to close it. |
| 9 | Menu | Pause. Resume, Controls, Restart, Settings, Main menu. One press. |
| 10 | LS click | Toggle the light tide in Docking and Harbour. One press. |
| 11 | RS click | Drop or weigh the anchor. One press. |
| Right stick | RS | Orbit the camera. It eases back. |
| 12 | D-pad up | Menu: move up. Sailing: chase camera. Dock and Harbour: pay out anchor scope while held. |
| 13 | D-pad down | Menu: move down. Sailing: top-down camera. Dock and Harbour: take scope in while held. |
| 14 | D-pad left | Sailing: cinematic camera. Dock and Harbour: paddle while held. |
| 15 | D-pad right | Cockpit camera, except in a menu. |

Keyboard, for a desk, not the television:

| Key | Action |
| --- | --- |
| A D or arrows | Steer, or move a menu |
| W or Up | Trim in |
| S or Down | Ease |
| Space | Hike |
| B | Move in, or Back in a menu |
| Enter | Select |
| Y | Assisted / Manual |
| G or X | Graphics |
| Z | Cycle the wind |
| T | Tide |
| F | Anchor |
| M | Mooring line |
| Q | Paddle |
| E | Back the sail. Hold it. In co-op this is the helm. |
| H | Docking, from the pause screen |
| R | Restart |
| P or Esc | Pause. Esc is Back while a menu is open. |
| 1 2 3 4 or V | Chase, cockpit, top, cinematic |
| C | Cycle cameras |
| Tab | Controls diagram |

Assisted trims the sail for you until you trim or ease with the triggers. After that it leaves your sheet alone until a tack or a gybe. Manual trim is in Settings, and it unlocks after the three-step intro. The intro is steer, then trim, then tack by steering through the wind. B skips it.

## Capsize

The sail lies flat on the water. The prompt strip shows one line, and a plain-language gloss under it when the line uses a sailing word.

1. Hold A for about a second and a half. The sailor climbs onto the centreboard. Centreboard = the fin under the boat. Space does this on a keyboard.
2. Pull the left stick back and hold it. The sailor leans back and the mast comes up over about two or three seconds. Let go early and it sinks back slowly. Shift does this on a keyboard.
3. The boat comes up head to wind, slow, with the sheet eased. Press A to climb back in. Then you are sailing.

Assisted uses the same three steps, with a shorter hold and a lighter pull on the stick. If you are not actually climbing on or lifting for about 6 seconds, Assisted rights the boat and says so. Hold A, pull the left stick back, then press A to do it yourself. Manual waits for you.

## What was wrong

These are the bindings that were dead, duplicated, or did something other than the words on screen.

1. **D-pad left duplicated chase.** In open water, D-pad up and D-pad left both selected the chase camera. The cinematic camera had no pad button. D-pad left is the cinematic camera now.
2. **View reset the boat.** The old legend said "View reset", so the wire matched that sentence, and a player still could not tell what had happened. View opens the controls diagram. Restart is in the pause menu, and the R key still resets.
3. **LB meant two different things.** While sailing it did nothing. On the debrief it jumped into docking. In the dock and the harbour it cycled the wind. LB now only cycles the wind, and only in Docking and Harbour. Docking is a main-menu item. H still opens it from pause.
4. **Harbour told you to paddle with the left side of the pad, and no button paddled.** Hold D-pad left. Q still paddles. That press used to switch the camera as well. It does not, in the dock and the harbour.
5. **A and B in a menu also hiked.** Confirming a lesson fed the same press into the sailor. A menu press no longer hikes or moves you in. The main menu holds the boat still until a place is chosen.
6. **Left stick Y did not move menus.** It does now, one step and then a repeat while you hold it. The D-pad does the same.
7. **Discrete buttons could have repeated every frame.** They were already rising edges. That is covered by unit tests now. The sheet, the hike, moving in, the paddle, and the anchor rode stay as levels, because holding them is the action.
8. **Edge on Xbox kept the cursor.** The page sets `navigator.gamepadInputEmulation = "gamepad"` as soon as the document starts, when that property exists. If a pad is connected and its timestamp never moves, the page says: Press Menu, then Use game controllers in Edge.

## Exceptions

- **A** selects in a menu and hikes while held. It does not tack. You steer through the wind. During the man-overboard drill, A picks the fender up when it is close and the boat is slow. While the boat is capsized, holding A climbs onto the centreboard and a press climbs back in. In Docking, A still only hikes: RB ties the lines and the right-stick click drops the anchor.
- **B** goes back in a menu and moves the sailor while sailing.
- **D-pad** moves a menu, changes the camera while sailing, and pays the rode or paddles in the dock and the harbour.
- **LB** cycles the wind only in Docking and Harbour. It does nothing in open water, on purpose, so it is not a secret mode change.
- **Co-op, second pad.** The crew's RT trims in, LT eases, A hikes, B moves in, Y means ready, X is the vang. The helm's RB calls the tack. Y on the helm pad still toggles assist. Two people, one boat, no network.
- **View and Menu cannot be remapped.** Settings can remap trim in, ease, hike, and move in. The new button is saved in `localStorage` under `bluewater.settings.v1`.

## Lessons

Wind and no-go zone, Stopping (lying-to), Beam reach, Points of sail, Tack, Out of irons, Return to the pontoon. Gybe is an extra, then Man overboard (the pickup), then Capsize, Safety, the man-overboard briefing, and Right of way. Progress is stored by lesson id in `bluewater.learn.v1`, so an older save still marks the lessons you finished. New lessons start undone.

## Man overboard

In free sail, pause and choose Practise man overboard. In Learn, the lesson is the one after Gybe. A fender with a little flag drops off the boat. The bottom strip walks the recovery: sail away on a beam reach for a few boat lengths, tack, come back on a close reach and ease the sail, stop with the fender just to windward of the bow, then press A. Assisted allows about 2.5 m and 1.5 knots, and shows a hint arrow. Manual is about 1.5 m and 1 knot. A small arrow at the screen edge points at the fender when it leaves the screen. Too fast, stopping short in the no-go, or sailing over it each get one line and you go round again. The debrief says how long it took, and one tip.

Capsize teaches the recovery in order: hold A and climb onto the centreboard, pull the left stick back to lift the sail, then press A to climb in. The same lines are on the prompt strip if you capsize while sailing.

Beam reach starts already moving, with the wind on the side of the boat and the sail let out so it flaps. A sailing word in the coach line has a shorter plain-language line under it. In Beam reach, Points of sail, and Tack, sitting pointed too close to the wind for about a second says which way to push the stick, away from the wind arrow. Getting stuck facing the wind speaks after about two and a half seconds, in every lesson.
