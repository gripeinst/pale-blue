# Pale Blue

A 1970s deep-space survey game: burn fuel, scan worlds, land a rover, recover the beacon, decode the route home.

[![make.fun](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/gripeinst/pale-blue/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/gripeinst/pale-blue/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)

## Play

Serve `game/` with any static server and open the page. The repository carries a small Node server, so Node is all it needs:

```sh
node serve.mjs          # http://localhost:8080
node serve.mjs 8090     # or another port
```

`python -m http.server 8080 -d game` works too. No build step, no libraries, no network: every module is a file under `game/src/`.

## The loop

You command the survey ship *Meridian* in the Hesper system. Click a world to select it, burn fuel to cross the plot, scan it, land a rover on its sites for samples, resolve the derelict encounters for beacon fragments, refit at Hesper Station, and decode the fifth fragment to find the route home.

| Key | Action |
|---|---|
| click / Tab | select a world |
| SPACE | burn to the selected world, or sample a nearby site on a surface |
| S | scan the world you are at |
| L | land on / leave the surface |
| R | refit at Hesper Station |
| D | decode the signal (needs 5 fragments) |
| E | reopen a pending encounter |
| A / D | drive the rover on a surface |
