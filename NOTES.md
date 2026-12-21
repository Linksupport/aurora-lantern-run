# Aurora Lantern Run

A twilight chase-view flight game. Pilot a teal-and-cream floatplane down a
winding northern fjord at dusk: thread 10 glowing lantern rings in order,
then land on the lit runway strip by the fishing village.

## Run
Open `game/index.html` in desktop Chrome. No build step, no network, no
external assets — everything is static and offline.

## Controls
| Input | Action |
| --- | --- |
| W / Shift | Throttle up |
| S / Ctrl | Throttle down |
| Up / Down | Pitch |
| Left / Right or A / D | Roll/bank (turn from bank) |
| Mouse drag | Steer (pitch + bank) |
| Mouse wheel | Throttle |
| P / Esc | Pause |
| M | Mute |
| R | Restart |
| Click button | Start / Retry / Fly again |

## HUD
Altitude, airspeed (kt), vertical speed, heading compass, throttle bar,
rings x/10, score, timer, and a minimap showing the plane, next ring, and
runway. Round artificial-horizon gauge and altimeter dial are lit with a
warm amber backlight.

## Flight model
Throttle sets target speed; pitch climbs/descends; bank turns. Too slow with
the nose high stalls gently. Hitting ground or water crashes unless you
touch down gently on the runway (aligned, slow, level). Ring passes give a
chime, score, and time bonus.

## Sounds
WebAudio: engine hum tied to throttle, wind tied to speed, ring chime,
touchdown thump, crash, and win fanfare.

## Shot modes (deterministic, seeded, no input)
Append a query string for an instant rich scene:
- `?shot=title` — title screen over the fjord
- `?shot=play` — mid-flight chase view, plane banking, next ring ahead with beacon, full HUD
- `?shot=land` — final approach, runway ahead with guide lights
- `?shot=win` — win panel over the scene

## Files
- `index.html` — shell + HUD DOM
- `style.css` — styling, twilight palette, HUD, panels
- `src/audio.js` — WebAudio sounds
- `src/world.js` — terrain/course data + projection helpers
- `src/render.js` — scene + plane + HUD-gauge drawing
- `src/game.js` — entry module: state, flight model, input, loop
