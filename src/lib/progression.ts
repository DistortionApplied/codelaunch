// ============================================================
// ROCKET LAUNCH GAME — Progression System
// ============================================================
//
// INTENDED PATH TO ORBIT:
//
//  Start → ignite/release/wait free → liftoff mission rewards electronics
//  → buy Altimeter (10e) → 1km mission rewards titanium+data
//  → buy Mission Clock (10e) → buy Throttle Control (25e+10t)
//  → 10km mission rewards titanium+electronics+data
//  → buy Gimbal (50t+30e) → gravity turn mission rewards data+electronics
//  → buy Orbital Sensors (40e+10d) → buy Staging (60t+20e)
//  → Karman line mission rewards big payout
//  → buy Upper Stage (80t+30e+50f) → staging mission rewards big payout
//  → buy Auto-Circularize (80e+30d) → ORBIT
//
// Each mission is directly achievable with the prior step's reward.
// ============================================================

import type { UnlockNode, Resources, Mission, GameState, RocketState } from "@/types/game";

// ─── Unlock Tree ─────────────────────────────────────────────
// NOTE: ignite_engines, release_clamps, wait are FREE (always available).
// These upgrades only gate sensor/control functions beyond the basics.

export const UNLOCK_TREE: UnlockNode[] = [
  // ── Sensors ──────────────────────────────────────────────
  {
    id: "sensor_altimeter",
    name: "Altimeter",
    description: "Unlocks get_altitude() — read current altitude in meters.",
    cost: { electronics: 10 },
    requires: [],
    unlocked: false,
    category: "sensors",
    grantedBuiltins: ["get_altitude"],
  },
  {
    id: "sensor_mission_clock",
    name: "Mission Clock",
    description: "Unlocks get_mission_time() — seconds since liftoff.",
    cost: { electronics: 10 },
    requires: [],
    unlocked: false,
    category: "sensors",
    grantedBuiltins: ["get_mission_time"],
  },
  {
    id: "sensor_velocity",
    name: "Velocity Sensor",
    description: "Unlocks get_velocity() — total speed in m/s.",
    cost: { electronics: 15 },
    requires: ["sensor_altimeter"],
    unlocked: false,
    category: "sensors",
    grantedBuiltins: ["get_velocity"],
  },
  {
    id: "sensor_fuel",
    name: "Fuel Gauges",
    description: "Unlocks get_fuel_stage1() / get_fuel_stage2() — fuel remaining (0–1).",
    cost: { electronics: 20, titanium: 5 },
    requires: ["sensor_altimeter"],
    unlocked: false,
    category: "sensors",
    grantedBuiltins: ["get_fuel_stage1", "get_fuel_stage2"],
  },
  {
    id: "sensor_attitude",
    name: "Attitude Sensor",
    description: "Unlocks get_pitch() and get_throttle() — read current orientation and thrust.",
    cost: { electronics: 20, titanium: 5 },
    requires: ["sensor_altimeter"],
    unlocked: false,
    category: "sensors",
    grantedBuiltins: ["get_pitch", "get_throttle"],
  },
  {
    id: "sensor_accelerometer",
    name: "Accelerometer",
    description: "Unlocks get_acceleration() — current acceleration in m/s².",
    cost: { electronics: 20 },
    requires: ["sensor_velocity"],
    unlocked: false,
    category: "sensors",
    grantedBuiltins: ["get_acceleration"],
  },
  {
    id: "sensor_max_q",
    name: "Dynamic Pressure Sensor",
    description: "Unlocks is_max_q() — True when at maximum aerodynamic pressure.",
    cost: { electronics: 25, titanium: 10 },
    requires: ["sensor_velocity"],
    unlocked: false,
    category: "sensors",
    grantedBuiltins: ["is_max_q"],
  },
  {
    id: "sensor_apoapsis",
    name: "Orbital Sensors",
    description: "Unlocks get_apoapsis() and get_periapsis() — track orbital parameters.",
    cost: { electronics: 40, data: 10 },
    requires: ["sensor_velocity"],
    unlocked: false,
    category: "sensors",
    grantedBuiltins: ["get_apoapsis", "get_periapsis"],
  },
  {
    id: "sensor_staging",
    name: "Stage Indicator",
    description: "Unlocks get_stage() — returns the current active stage number.",
    cost: { electronics: 10 },
    requires: ["sensor_mission_clock"],
    unlocked: false,
    category: "sensors",
    grantedBuiltins: ["get_stage"],
  },

  // ── Control ───────────────────────────────────────────────
  {
    id: "ctrl_throttle",
    name: "Throttle Control",
    description: "Unlocks set_throttle(v) — set engine thrust from 0.0 (off) to 1.0 (full).",
    cost: { electronics: 25, titanium: 10 },
    requires: [],
    unlocked: false,
    category: "control",
    grantedBuiltins: ["set_throttle"],
  },
  {
    id: "ctrl_gimbal",
    name: "Engine Gimbal System",
    description: "Unlocks set_pitch(angle) — steer the rocket. 0 = vertical, 90 = horizontal.",
    cost: { titanium: 50, electronics: 30 },
    requires: ["ctrl_throttle"],
    unlocked: false,
    category: "control",
    grantedBuiltins: ["set_pitch"],
  },

  // ── Staging ───────────────────────────────────────────────
  {
    id: "staging_separation",
    name: "Stage 1 Separation",
    description: "Unlocks stage_separation() — jettison the spent first stage above 30 km.",
    cost: { titanium: 60, electronics: 20 },
    requires: ["ctrl_throttle", "sensor_altimeter"],
    unlocked: false,
    category: "staging",
    grantedBuiltins: ["stage_separation"],
  },
  {
    id: "staging_upper_stage",
    name: "Upper Stage Engine",
    description: "Unlocks ignite_stage2() — fire the second stage after separation.",
    cost: { titanium: 80, electronics: 30, fuel: 50 },
    requires: ["staging_separation"],
    unlocked: false,
    category: "staging",
    grantedBuiltins: ["ignite_stage2"],
  },
  {
    id: "staging_fairing",
    name: "Payload Fairing Jettison",
    description: "Unlocks deploy_fairing() — release the nose cone above 80 km to shed mass.",
    cost: { titanium: 30, electronics: 10 },
    requires: ["staging_separation"],
    unlocked: false,
    category: "staging",
    grantedBuiltins: ["deploy_fairing"],
  },

  // ── Guidance ──────────────────────────────────────────────
  {
    id: "guidance_auto_circularize",
    name: "Auto-Circularization Computer",
    description: "Unlocks circularize() — automatically performs the burn to achieve circular orbit.",
    cost: { electronics: 80, data: 30 },
    requires: ["ctrl_gimbal", "sensor_apoapsis", "staging_upper_stage"],
    unlocked: false,
    category: "guidance",
    grantedBuiltins: ["circularize"],
  },

  // ── Fuel ──────────────────────────────────────────────────
  {
    id: "fuel_deep_throttle",
    name: "Deep Throttle Capability",
    description: "Allows finer throttle control for precise maneuvers. Reduces fuel consumption at low throttle.",
    cost: { fuel: 30, titanium: 20 },
    requires: ["ctrl_throttle"],
    unlocked: false,
    category: "fuel",
  },
];

// ─── Initial resources ────────────────────────────────────────
// Enough to buy Altimeter (10e) and Mission Clock (10e) immediately.
// First missions then provide the rest of the path.

export const INITIAL_RESOURCES: Resources = {
  titanium:    20,
  fuel:        100,
  electronics: 30,
  data:        0,
};

// ─── Missions ─────────────────────────────────────────────────
//
// Each mission's `requires` lists upgrade IDs that must be unlocked.
// An EMPTY requires array means the mission is always available.
// Rewards are carefully sized to fund the NEXT step in the upgrade path.

export const MISSIONS: Mission[] = [
  // ── Step 0: Always available — just run the default code ──
  {
    id: "mission_first_ignition",
    name: "First Ignition",
    description: "Light the engines for the first time.",
    objective: "Run ignite_engines() in your script.",
    hint: "Just press Execute — the default code already does this!",
    requires: [],
    completed: false,
    reward: { electronics: 15 },
    check: (s: RocketState) => s.phase !== "idle" && s.phase !== "pre_launch",
  },
  {
    id: "mission_liftoff",
    name: "Liftoff!",
    description: "Clear the launch tower.",
    objective: "Call release_clamps() to lift off.",
    hint: "After ignite_engines(), call release_clamps() to release the hold-downs.",
    requires: [],
    completed: false,
    reward: { electronics: 20, titanium: 10 },
    check: (s: RocketState) => s.altitude > 50,
  },

  // ── Step 1: Unlocks Altimeter with starting resources ──────
  {
    id: "mission_500m",
    name: "500 Meters",
    description: "Reach 500 m altitude.",
    objective: "Add wait() after release_clamps() to let the rocket climb.",
    hint: "Try: wait(10) after release_clamps(). The rocket climbs on its own!",
    requires: [],
    completed: false,
    reward: { titanium: 20, electronics: 10 },
    check: (s: RocketState) => s.altitude >= 500 && !s.failed,
  },

  // ── Step 2: Needs Altimeter → reward funds Throttle Control ─
  {
    id: "mission_5km",
    name: "5 Kilometers",
    description: "Reach 5,000 m altitude.",
    objective: "Use get_altitude() to monitor your climb and keep going!",
    hint: "After unlocking the Altimeter, try: print(get_altitude()) to watch it go up.",
    requires: ["sensor_altimeter"],
    completed: false,
    reward: { titanium: 30, electronics: 20, data: 5 },
    check: (s: RocketState) => s.altitude >= 5_000 && !s.failed,
  },

  // ── Step 3: Needs Throttle → reward funds Gimbal ───────────
  {
    id: "mission_20km",
    name: "20 Kilometers",
    description: "Reach 20 km — deep into the stratosphere.",
    objective: "Use set_throttle(1.0) for maximum thrust to climb higher.",
    hint: "After unlocking Throttle Control: set_throttle(1.0) before release_clamps().",
    requires: ["ctrl_throttle"],
    completed: false,
    reward: { titanium: 50, electronics: 35, data: 10 },
    check: (s: RocketState) => s.altitude >= 20_000 && !s.failed,
  },

  // ── Step 4: Needs Gimbal → reward funds Staging ────────────
  {
    id: "mission_gravity_turn",
    name: "Gravity Turn",
    description: "Start pitching east for a gravity turn.",
    objective: "Use set_pitch() above 1 km to start tilting the rocket sideways.",
    hint: "Try: if get_altitude() > 1000: then set_pitch(10) to start the gravity turn.",
    requires: ["ctrl_gimbal"],
    completed: false,
    reward: { titanium: 40, electronics: 30, data: 15 },
    check: (s: RocketState) => s.pitch >= 5 && s.altitude > 1_000 && !s.failed,
  },

  // ── Step 5: Needs Gimbal → reward funds Orbital Sensors ────
  {
    id: "mission_karman",
    name: "Kármán Line",
    description: "Cross 100 km — the internationally recognised edge of space.",
    objective: "Fly a gravity turn trajectory to 100,000 m.",
    hint: "Gradually increase pitch as you climb: e.g. set_pitch(45) at 30 km.",
    requires: ["ctrl_gimbal"],
    completed: false,
    reward: { titanium: 80, electronics: 60, data: 25 },
    check: (s: RocketState) => s.altitude >= 100_000 && !s.failed,
  },

  // ── Step 6: Needs Staging → reward funds Upper Stage ───────
  {
    id: "mission_staging",
    name: "Stage Separation",
    description: "Successfully separate Stage 1 and ignite Stage 2.",
    objective: "Call stage_separation() then ignite_stage2() above 30 km.",
    hint: "Check get_fuel_stage1() — when it's below 0.1, call stage_separation() then ignite_stage2().",
    requires: ["staging_separation"],
    completed: false,
    reward: { titanium: 80, electronics: 50, fuel: 60, data: 20 },
    check: (s: RocketState) => s.stage === 2 && !s.failed,
  },

  // ── Step 7: Needs Upper Stage → reward funds Auto-Circularize
  {
    id: "mission_150km",
    name: "150 Kilometers",
    description: "Reach 150 km altitude on Stage 2 power.",
    objective: "After staging, ignite_stage2() and continue climbing to 150 km.",
    hint: "After stage separation, set_pitch(75) to fly mostly horizontal for apoapsis.",
    requires: ["staging_upper_stage"],
    completed: false,
    reward: { titanium: 60, electronics: 90, data: 35 },
    check: (s: RocketState) => s.altitude >= 150_000 && !s.failed,
  },

  // ── Step 8: THE GOAL ───────────────────────────────────────
  {
    id: "mission_orbit",
    name: "Orbital Insertion",
    description: "Achieve stable Low Earth Orbit at 200 km.",
    objective: "Reach 200 km and call circularize() to achieve orbital velocity (~7.8 km/s).",
    hint: "Unlock Auto-Circularization Computer, then call circularize() near apoapsis.",
    requires: ["guidance_auto_circularize"],
    completed: false,
    reward: { data: 100, titanium: 200, electronics: 150, fuel: 100 },
    check: (s: RocketState) => s.inOrbit,
  },
];

// ─── Initial game state ──────────────────────────────────────

export function getInitialGameState(): GameState {
  const unlocks: Record<string, UnlockNode> = {};
  for (const u of UNLOCK_TREE) {
    unlocks[u.id] = { ...u };
  }

  return {
    resources: { ...INITIAL_RESOURCES },
    unlocks,
    completedMissions: [],
    bestAltitude: 0,
    bestOrbitTime: 0,
    totalLaunches: 0,
    currentCode: DEFAULT_CODE,
  };
}

// ─── Unlock helpers ──────────────────────────────────────────

export function canUnlock(id: string, state: GameState): boolean {
  const node = state.unlocks[id];
  if (!node || node.unlocked) return false;
  for (const req of node.requires) {
    if (!state.unlocks[req]?.unlocked) return false;
  }
  const cost = node.cost;
  if (cost.titanium    && state.resources.titanium    < cost.titanium)    return false;
  if (cost.fuel        && state.resources.fuel        < cost.fuel)        return false;
  if (cost.electronics && state.resources.electronics < cost.electronics) return false;
  if (cost.data        && state.resources.data        < cost.data)        return false;
  return true;
}

export function purchaseUnlock(id: string, state: GameState): GameState {
  if (!canUnlock(id, state)) return state;
  const node = state.unlocks[id];
  const newResources = { ...state.resources };
  if (node.cost.titanium)    newResources.titanium    -= node.cost.titanium;
  if (node.cost.fuel)        newResources.fuel        -= node.cost.fuel;
  if (node.cost.electronics) newResources.electronics -= node.cost.electronics;
  if (node.cost.data)        newResources.data        -= node.cost.data;

  return {
    ...state,
    resources: newResources,
    unlocks: { ...state.unlocks, [id]: { ...node, unlocked: true } },
  };
}

export function getUnlockedIds(state: GameState): Set<string> {
  return new Set(
    Object.entries(state.unlocks)
      .filter(([, v]) => v.unlocked)
      .map(([k]) => k)
  );
}

export function checkMissions(
  rocketState: RocketState,
  gameState: GameState,
): { newCompletions: string[]; resourceReward: Partial<Resources> } {
  const newCompletions: string[] = [];
  const resourceReward: Partial<Resources> = {};

  for (const mission of MISSIONS) {
    if (gameState.completedMissions.includes(mission.id)) continue;
    if (!mission.check(rocketState)) continue;
    // Only fire if all required upgrades are unlocked
    const allUnlocked = mission.requires.every(r => gameState.unlocks[r]?.unlocked);
    if (!allUnlocked) continue;

    newCompletions.push(mission.id);
    for (const [key, val] of Object.entries(mission.reward)) {
      const k = key as keyof Resources;
      resourceReward[k] = (resourceReward[k] ?? 0) + (val ?? 0);
    }
  }
  return { newCompletions, resourceReward };
}

/** Returns the first incomplete mission the player can currently work on */
export function getActiveMission(gameState: GameState): Mission | null {
  for (const mission of MISSIONS) {
    if (gameState.completedMissions.includes(mission.id)) continue;
    const reqsMet = mission.requires.every(r => gameState.unlocks[r]?.unlocked);
    if (reqsMet) return mission;
  }
  return null;
}

// ─── Default starter code ────────────────────────────────────
// This code works immediately and completes the first 2 missions.

export const DEFAULT_CODE = `# ═══════════════════════════════════════════
# ORBITAL CODER — Launch Script
# ═══════════════════════════════════════════
# Goal: Reach orbit by programming each phase
# of the launch. Unlock functions in UPGRADES,
# then add them to your script.
#
# ALWAYS AVAILABLE (no unlock needed):
#   ignite_engines()    start the engine
#   release_clamps()    release hold-downs → liftoff
#   wait(seconds)       let simulation run
#   print(msg)          log a message
#
# NEXT STEP: Buy "Altimeter" (10 electronics)
# in UPGRADES to unlock get_altitude().
# ═══════════════════════════════════════════

print("T-3 seconds. Engine ignition.")
ignite_engines()

# Wait for engine to build up thrust
wait(3)

# Release hold-downs — we are GO for launch!
print("Liftoff!")
release_clamps()

# Let the rocket climb on full throttle
wait(60)

print("Script complete. Check your altitude in the telemetry!")
print("Complete missions to earn resources for upgrades.")
`;
