# CLOUDBREAK POST — Archipelago Air Mail

[![make.fun · best-flight-game-20261126-0057](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![rank](https://make.fun/badge/best-flight-game-20261126-0057/banglento/cloudbreak-post/rank.svg)](https://make.fun/bounty/best-flight-game-20261126-0057/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![reward](https://make.fun/badge/best-flight-game-20261126-0057/banglento/cloudbreak-post/reward.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)

A 3D WebGL flight game (three.js vendored under `game/vendor/`, everything else hand-written, no network calls): you fly the KA-7 "Postrunner", a twin-float seaplane, on the morning mail round over the Cloudbreak archipelago. Four sorties, one aeroplane, weather moving in:

1. **The Ring Run** — six amber rings strung over the islands, in order.
2. **Village Mail** — arm the drop through the gate over the green, then put the sack on the ring by parachute.
3. **Storm Rescue** — the front closes in; find the fishing boat by her flare and drop supplies close aboard.
4. **Home for Supper** — land on the home strip, or settle on the buoyed bay if the strip won't have you.

A real little flight model underneath: throttle, flaps, a stall that bites, fuel that runs out, a hull that remembers hard arrivals. Chase and cockpit cameras, a working instrument panel (airspeed, attitude, altimeter, heading, fuel, vertical speed), rain, spray off the floats, and landings that are scored like they matter — because the kettle is on at the tower.

Controls: W/S throttle, arrow keys pitch and roll, A/D rudder, mouse-drag steering, F flaps, C camera, Space drop, P pause, Enter start/restart.

Run it (no build step, static files under `game/`):

```sh
node serve.ts
# open http://localhost:8080
```

Screenshots in `screenshots/` are real renders of the game in a browser (the first is the cover). `main.ts` hands the entry in: it copies `game/` and `screenshots/` to `/output` and writes `/output/dossier.json`.
