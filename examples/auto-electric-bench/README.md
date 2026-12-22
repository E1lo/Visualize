# Auto electrics bench (Ukrainian UI)

A 3D training bench: wire up batteries, relays, fuses, lamps and control units, measure with a multimeter, find faults, and work from wiring diagrams and with basic electronics (diodes, sensors, a MOSFET, CAN termination).

- `engine.js`: circuit physics. Nodal analysis plus heating of wires, fuses and bulb filaments. No dependencies, runs in Node.
- `levels.js`: boards, 33 tasks in 7 chapters, 41 random faults for the shift mode.
- `view.js`: Three.js r147 view and pointer input.
- `history.js`: attempts, mistakes and steps for the tutor, the text report, and the glossary.
- `schema.js`: wiring diagrams in VAG current track style.
- `app.js`: state, meter, scoring, menu, autosave, in-game tutor. Two modes: a free try, where slips are logged as experiments, and an exam, where they are logged as mistakes.
- `test/fuzz.cjs`: random actions on the circuit, checks Kirchhoff balance and voltages.
- `test/solve.cjs`: plays every task in Chromium. Needs Playwright and an unpacked `three@0.147.0`; set `THREE_DIR` to it.

The view draws a frame only when something visible changed. It has three quality levels (pixel ratio, shadows): integrated Intel graphics and machines with up to 4 threads start on the lightest, and slow frames lower the level automatically.

Serve the folder over HTTP and open `index.html`. Fuse timing was fitted to the Littelfuse ATOF time-current table. Wire heat loss values are approximations.


Inside a claude.ai artifact the page stores data under `data/users/<id>/`: `progress`, `state` (autosave), `summary` (weak topics, start here), `note` (a message from the tutor, shown in the menu: `{text, levels, at}`) and `lists/attempts/<id>` (one document per attempt). Outside an artifact it uses localStorage and the copyable report.

Start-up: the menu opens first, then `Bench.prepare` compiles shaders one material kind at a time. The lightest level uses Phong materials and no environment map, because physically based shaders compile slowly on old integrated graphics and in Safari. If a start never finished, the next one uses a simpler mode.
