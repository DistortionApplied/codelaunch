# Active Context: Orbital Coder — Rocket Launch Coding Game

## Current State

**Game Status**: ✅ Fully implemented and building cleanly

The project is now a complete coding-based video game inspired by "The Farmer Was Replaced". Instead of farming, the player writes scripts to automate a full rocket launch sequence from the launch pad to Low Earth Orbit.

## Recently Completed

- [x] Complete Python-like scripting language (Lexer → Parser → Interpreter)
- [x] Rocket physics simulation engine (2-stage rocket, gravity turn, staging, orbit)
- [x] 4-panel game UI: code editor, rocket visualizer, event log, side panels
- [x] Unlock tree progression system (19 unlockable nodes across 5 categories)
- [x] 8 missions with resource rewards
- [x] Animated rocket visualization with real-time telemetry
- [x] Script runner that orchestrates lex/parse/execute/simulate pipeline
- [x] TypeScript strict mode passing, ESLint clean, production build succeeds
- [x] Enhanced UI telemetry: added fuel levels to HUD and periapsis to telemetry row
- [x] Added resource display to main header for better visibility
- [x] Adjusted Stage 1 propellant mass to 236,000 kg for realistic ~180s burn time, allowing proper staging above 30 km
- [x] Improved rocket visualization: added rotation based on pitch angle, dynamic apoapsis/periapsis lines for accurate orbital representation
- [x] Fixed rocket positioning to start correctly on launch pad with hold-down arms until liftoff
- [x] Fixed stage 2 visual to show payload fairing until deployed, maintaining mass/visual consistency
- [x] Added line highlighting in code editor to show currently executing line during script playback for debugging
- [x] Optimized performance: increased simulation timestep to 1.0s, reduced playback to 10fps, limited post-script coasting to prevent page unresponsiveness
- [x] Increased script iteration limit to 1M and post-script coasting to 1000s to handle longer scripts and extended coast phases
- [x] Fixed fuel mechanics: automatic throttle shutdown and phase transition when fuel depletes, preventing incorrect acceleration display
- [x] Fixed mission completion logging: mission completions now appear as events in the Mission Log instead of just script output
- [x] Improved rocket visualizer: enhanced apoapsis/periapsis line visibility with altitude labels, better rocket orientation based on velocity direction
- [x] Fixed mission log duplication: removed duplicate mission completion messages from script output
- [x] Fixed rocket orientation: rocket now correctly follows velocity vector instead of being parallel to ground
- [x] Fixed mission completion: missions now complete based on max altitude reached during flight, not final state
- [x] Fixed liftoff event timing: separates clamp release from actual liftoff with clearer messages
- [x] Enabled real-time mission completion: missions complete in-game during playback as conditions are met

## Architecture

```
src/
├── types/game.ts         - All TypeScript types (AST nodes, RocketState, GameState, etc.)
├── lib/
│   ├── lexer.ts          - Tokeniser for Python-like language
│   ├── parser.ts         - Recursive-descent parser → AST
│   ├── interpreter.ts    - AST evaluator with unlock system
│   ├── simulator.ts      - Rocket physics simulation
│   ├── progression.ts    - Unlock tree, missions, resources
│   └── scriptRunner.ts   - Orchestrator: lex → parse → execute → simulate
└── components/game/
    ├── GameClient.tsx     - Main game orchestrator (client component)
    ├── RocketVisualizer.tsx - SVG rocket animation + HUD
    ├── CodeEditor.tsx     - Textarea-based editor with line numbers
    ├── EventLog.tsx       - Mission log, output, errors
    ├── UpgradePanel.tsx   - Unlock tree UI
    └── MissionsPanel.tsx  - Mission objectives UI
```

## Current Structure

| File/Directory | Purpose | Status |
|----------------|---------|--------|
| `src/app/page.tsx` | Home page → GameClient | ✅ Ready |
| `src/app/layout.tsx` | Root layout with game title | ✅ Ready |
| `src/types/game.ts` | Type definitions | ✅ Ready |
| `src/lib/lexer.ts` | Script tokeniser | ✅ Ready |
| `src/lib/parser.ts` | Script parser | ✅ Ready |
| `src/lib/interpreter.ts` | Script interpreter | ✅ Ready |
| `src/lib/simulator.ts` | Rocket physics engine | ✅ Ready |
| `src/lib/progression.ts` | Unlock tree + missions | ✅ Ready |
| `src/lib/scriptRunner.ts` | Script execution pipeline | ✅ Ready |
| `src/components/game/` | All game UI components | ✅ Ready |

## Game Design

### Scripting Language
- Python-like syntax: variables, if/elif/else, while, for/in, def/return, break/continue
- Always-available: print, str, int, float, len, range, abs, min, max, round
- Unlockable sensors: get_altitude, get_velocity, get_acceleration, get_apoapsis/periapsis, get_pitch, get_throttle, get_stage, get_fuel_stage1/2, get_mission_time, is_max_q
- Unlockable control: set_throttle, set_pitch, ignite_engines, release_clamps, stage_separation, ignite_stage2, deploy_fairing, circularize, wait

### Rocket Physics
- Two-stage kerolox rocket (~300,000 kg gross mass)
- Stage 1: 9-engine cluster, ~2.5 MN thrust, 311s Isp
- Stage 2: Single vacuum engine, ~900 kN thrust, 348s Isp
- Realistic gravity turn trajectory
- Exponential atmosphere model (scale height 8500m)
- Drag force with dynamic pressure tracking
- Orbital parameter calculation (apoapsis, periapsis)
- Target: 200km circular LEO at ~7,784 m/s

### Progression
- 5 unlock categories: Sensors, Control, Staging, Guidance, Fuel
- 19 unlock nodes with prerequisite chains
- Resources: titanium, fuel, electronics, data
- 8 missions from First Ignition → Orbit Achieved

## Session History

| Date | Changes |
|------|---------|
| 2026-04-29 | Complete game implemented from scratch: scripting language, rocket physics, UI, progression |
| 2026-04-29 | UI improvements: added fuel levels to rocket HUD, periapsis to telemetry, resources to main header for better player visibility |
| 2026-04-29 | Fuel realism fix: increased Stage 1 propellant to 236,000 kg for ~180s burn time, enabling staging above 30 km without fuel exhaustion warnings |
| 2026-04-30 | Visualization improvements: rocket now rotates with pitch angle, added dynamic apoapsis/periapsis lines to accurately represent orbital telemetry |
| 2026-04-30 | Launch pad realism: fixed rocket positioning to start on pad with hold-down arms visible until liftoff |
| 2026-04-30 | Visual consistency fix: stage 2 rocket now shows fairing when present, matching physics mass calculations |
| 2026-04-30 | Code debugging feature: added line highlighting in editor to show currently executing line during playback |
| 2026-04-30 | Performance fixes: optimized simulation and playback speeds to prevent page unresponsiveness during long scripts |
| 2026-04-30 | Fixed mission completion logging and visualizer inaccuracies: mission completions now show in Mission Log as events, improved apoapsis/periapsis visualization with labels, better rocket orientation
| 2026-04-30 | Fixed mission log duplication and rocket orientation: removed duplicate completion messages, corrected rocket to follow velocity vector properly
| 2026-04-30 | Fixed script output duplication: print commands were being added twice in scriptRunner
| 2026-04-30 | Fixed mission completion: missions now complete based on max altitude reached during flight
| 2026-04-30 | Fixed liftoff event timing: separates clamp release from actual liftoff with clearer messages
| 2026-04-30 | Enabled real-time mission completion during playback
| 2026-04-30 | Added safety limit to while loops to prevent browser freezing from infinite loops
| 2026-04-30 | Implemented real-time while loop execution allowing live sensor feedback during loops