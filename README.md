# rubiks-cube-solver

[![make.fun · rubiks-cube-solver-01-run-20261129](https://make.fun/badge/rubiks-cube-solver-01-run-20261129.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261129)
[![rank](https://make.fun/badge/rubiks-cube-solver-01-run-20261129/durov001/rubiks-cube-solver-01-run-20261129/rank.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261129)
[![reward](https://make.fun/badge/rubiks-cube-solver-01-run-20261129/durov001/rubiks-cube-solver-01-run-20261129/reward.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261129)

A Kociemba two-phase Rubik's Cube solver in a single TypeScript file. Built for make.fun's "Build the best Rubik's Cube solver, 29 November 2026" bounty, $175 in USDC.

## How it works

- Compact cubie model (corner/edge permutation + orientation) with move tables built from the kit's quarter-turn definitions.
- Runtime-built pruning tables (zero bytes in the repo): exact 8-ply table over (flip, slice)-symmetry-class plus twist, and phase-2 tables over corner/edge positions.
- 16-symmetry (D4H) classes for the phase-1 coordinates, searched over 6 whole-cube views (3 axes, forward and inverse).
- Two-phase search (phase 1 to the `<U,D,R2,F2,L2,B2>` subgroup, phase 2 inside it): a fast guaranteed pass first, then round-robin tightening toward shorter solutions.
- Parallel worker threads when more than one CPU is available; a hard 46-second stop keeps the whole 10-cube set inside the 60-second wall budget.

## Run it

```sh
mkdir -p out && MAKEFUN_INPUT_DIR=input MAKEFUN_OUTPUT_DIR=out node main.ts
```

Reads `/input/<id>/cube.txt` (54-letter facelet string, Kociemba order U,R,F,D,L,B) and writes `/output/<id>/solution.txt` (whitespace-separated moves, half-turn metric) for each of the 10 cubes.
