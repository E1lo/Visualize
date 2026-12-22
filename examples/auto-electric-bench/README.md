# Auto electrics bench (Ukrainian UI)

A 3D training bench: wire up batteries, relays, fuses, lamps and control units, measure with a multimeter, find faults, and practise the order of work for control unit coding.

- `engine.js`: circuit physics. Nodal analysis plus heating of wires, fuses and bulb filaments. No dependencies, runs in Node.
- `levels.js`: boards, 20 tasks, random faults for the shift mode.
- `view.js`: Three.js r147 view and pointer input.
- `scanner.js`: training scan tool. Part numbers and coding strings are made up.
- `schema.js`: wiring diagrams in VAG current track style.
- `app.js`: state, meter, scoring, sound, saved progress.
- `test/fuzz.cjs`: random actions on the circuit, checks Kirchhoff balance and voltages.
- `test/solve.cjs`: plays every task in Chromium. Needs Playwright and an unpacked `three@0.147.0`; set `THREE_DIR` to it.

The view draws a frame only when something visible changed. It has three quality levels (pixel ratio, shadows): integrated Intel graphics and machines with up to 4 threads start on the lightest, and slow frames lower the level automatically.

Serve the folder over HTTP and open `index.html`. Fuse timing was fitted to the Littelfuse ATOF time-current table. Wire heat loss values are approximations.
