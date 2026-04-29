// ============================================================
// ROCKET LAUNCH GAME — Progression System
// Unlocks, resources, and missions
// ============================================================

import type { UnlockNode, Resources, Mission, GameState, RocketState } from "@/types/game";

// ─── Unlock Tree ─────────────────────────────────────────────

export const UNLOCK_TREE: UnlockNode[] = [
  // ── Sensors ──────────────────────────────────────────────
  {
    id: "sensor_altimeter",
    name: "Altimeter",
    description: "Unlocks get_altitude() — read current altitude above sea level.",
    cost: { electronics: 10 },
    requires: [],
    unlocked: false,
    category: "sensors",
    grantedBuiltins: ["get_altitude"],
  },
  {
    id: "sensor_velocity",
    name: "Velocity Sensor",
    description: "Unlocks get_velocity() — total velocity in m/s.",
    cost: { electronics: 15 },
    requires: ["sensor_altimeter"],
    unlocked: false,
    category: "sensors",
    grantedBuiltins: ["get_velocity"],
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
    id: "sensor_attitude",
    name: "Attitude Sensor",
    description: "Unlocks get_pitch() and get_throttle() — read current orientation and thrust level.",
    cost: { electronics: 25, titanium: 5 },
    requires: ["sensor_altimeter"],
    unlocked: false,
    category: "sensors",
    grantedBuiltins: ["get_pitch", "get_throttle"],
  },
  {
    id: "sensor_fuel",
    name: "Fuel Gauges",
    description: "Unlocks get_fuel_stage1() and get_fuel_stage2() — fuel remaining (0–1).",
    cost: { electronics: 20, titanium: 10 },
    requires: ["sensor_altimeter"],
    unlocked: false,
    category: "sensors",
    grantedBuiltins: ["get_fuel_stage1", "get_fuel_stage2"],
  },
  {
    id: "sensor_apoapsis",
    name: "Orbital Sensors",
    description: "Unlocks get_apoapsis() and get_periapsis() — track orbital parameters.",
    cost: { electronics: 40, data: 10 },
    requires: ["sensor_velocity", "sensor_altimeter"],
    unlocked: false,
    category: "sensors",
    grantedBuiltins: ["get_apoapsis", "get_periapsis"],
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
    id: "sensor_max_q",
    name: "Dynamic Pressure Sensor",
    description: "Unlocks is_max_q() — True when at maximum aerodynamic pressure.",
    cost: { electronics: 30, titanium: 5 },
    requires: ["sensor_velocity", "sensor_altimeter"],
    unlocked: false,
    category: "sensors",
    grantedBuiltins: ["is_max_q"],
  },
  {
    id: "sensor_staging",
    name: "Stage Indicator",
    description: "Unlocks get_stage() — returns current active stage (1 or 2).",
    cost: { electronics: 15 },
    requires: ["sensor_mission_clock"],
    unlocked: false,
    category: "sensors",
    grantedBuiltins: ["get_stage"],
  },

  // ── Control ───────────────────────────────────────────────
  {
    id: "ctrl_ignition",
    name: "Engine Control Unit",
    description: "ignite_engines() is always available — no unlock needed. This upgrade improves ignition diagnostics.",
    cost: { titanium: 20, electronics: 15 },
    requires: [],
    unlocked: false,
    category: "control",
    grantedBuiltins: [],
  },
  {
    id: "ctrl_release",
    name: "Hold-Down Release System",
    description: "release_clamps() and wait() are always available — no unlock needed. This upgrade improves clamp telemetry.",
    cost: { titanium: 30 },
    requires: ["ctrl_ignition"],
    unlocked: false,
    category: "control",
    grantedBuiltins: [],
  },
  {
    id: "ctrl_throttle",
    name: "Throttle Control",
    description: "Unlocks set_throttle(v) — control engine thrust 0.0 to 1.0.",
    cost: { electronics: 25, titanium: 10 },
    requires: ["ctrl_ignition"],
    unlocked: false,
    category: "control",
    grantedBuiltins: ["set_throttle"],
  },
  {
    id: "ctrl_gimbal",
    name: "Engine Gimbal System",
    description: "Unlocks set_pitch(angle) — steer rocket by gimbaling the engine (0=vertical, 90=horizontal).",
    cost: { titanium: 50, electronics: 30 },
    requires: ["ctrl_throttle"],
    unlocked: false,
    category: "control",
    grantedBuiltins: ["set_pitch"],
  },
  {
    id: "ctrl_wait",
    name: "Timer Module",
    description: "wait(seconds) is always available — no unlock needed. Upgrade for extended wait precision.",
    cost: { electronics: 10 },
    requires: [],
    unlocked: false,
    category: "control",
    grantedBuiltins: [],
  },

  // ── Staging ───────────────────────────────────────────────
  {
    id: "staging_separation",
    name: "Stage 1 Separation",
    description: "Unlocks stage_separation() — jettison spent first stage.",
    cost: { titanium: 60, electronics: 20 },
    requires: ["ctrl_throttle", "sensor_altimeter"],
    unlocked: false,
    category: "staging",
    grantedBuiltins: ["stage_separation"],
  },
  {
    id: "staging_upper_stage",
    name: "Upper Stage Ignition",
    description: "Unlocks ignite_stage2() — start the second stage engine after separation.",
    cost: { titanium: 80, electronics: 30, fuel: 50 },
    requires: ["staging_separation"],
    unlocked: false,
    category: "staging",
    grantedBuiltins: ["ignite_stage2"],
  },
  {
    id: "staging_fairing",
    name: "Payload Fairing",
    description: "Unlocks deploy_fairing() — jettison the aerodynamic nose cone above the atmosphere.",
    cost: { titanium: 40, electronics: 10 },
    requires: ["staging_separation"],
    unlocked: false,
    category: "staging",
    grantedBuiltins: ["deploy_fairing"],
  },

  // ── Guidance ──────────────────────────────────────────────
  {
    id: "guidance_auto_circularize",
    name: "Auto-Circularization",
    description: "Unlocks circularize() — automatic burn to achieve circular orbit.",
    cost: { electronics: 80, data: 30 },
    requires: ["ctrl_gimbal", "sensor_apoapsis", "staging_upper_stage"],
    unlocked: false,
    category: "guidance",
    grantedBuiltins: ["circularize"],
  },

  // ── Fuel ──────────────────────────────────────────────────
  {
    id: "fuel_throttle_down",
    name: "Reduced Throttle Mode",
    description: "Allows throttle values below 0.5 without engine stall (throttle to 0.1 minimum).",
    cost: { fuel: 40, titanium: 20 },
    requires: ["ctrl_throttle"],
    unlocked: false,
    category: "fuel",
  },
];

// ─── Initial resources ────────────────────────────────────────

export const INITIAL_RESOURCES: Resources = {
  titanium:    50,
  fuel:        100,
  electronics: 30,
  data:        0,
};

// ─── Missions ─────────────────────────────────────────────────

export const MISSIONS: Mission[] = [
  {
    id: "mission_first_ignition",
    name: "First Ignition",
    description: "Start the rocket engine.",
    objective: "Call ignite_engines() in your script.",
    requires: ["ctrl_ignition"],
    completed: false,
    reward: { titanium: 20, electronics: 10 },
    check: (s: RocketState) => s.phase !== "idle" && s.phase !== "pre_launch",
  },
  {
    id: "mission_liftoff",
    name: "Liftoff!",
    description: "Release the clamps and lift off.",
    objective: "Call release_clamps() after ignition.",
    requires: ["ctrl_release"],
    completed: false,
    reward: { titanium: 30, electronics: 15 },
    check: (s: RocketState) => s.altitude > 10,
  },
  {
    id: "mission_1km",
    name: "1 Kilometer High",
    description: "Reach 1,000 m altitude.",
    objective: "Get to 1,000 m altitude without crashing.",
    requires: ["ctrl_release"],
    completed: false,
    reward: { titanium: 40, data: 5 },
    check: (s: RocketState) => s.altitude >= 1_000,
  },
  {
    id: "mission_10km",
    name: "10 Kilometers",
    description: "Reach 10 km altitude.",
    objective: "Throttle up and climb to 10,000 m.",
    requires: ["ctrl_throttle"],
    completed: false,
    reward: { titanium: 50, electronics: 20, data: 10 },
    check: (s: RocketState) => s.altitude >= 10_000,
  },
  {
    id: "mission_gravity_turn",
    name: "Gravity Turn",
    description: "Begin pitching over for a gravity turn.",
    objective: "Use set_pitch() above 500m to start tilting east.",
    requires: ["ctrl_gimbal"],
    completed: false,
    reward: { electronics: 30, data: 15 },
    check: (s: RocketState) => s.pitch > 5 && s.altitude > 500,
  },
  {
    id: "mission_karman",
    name: "Karman Line",
    description: "Cross 100 km — the edge of space.",
    objective: "Reach 100,000 m altitude.",
    requires: ["ctrl_throttle", "ctrl_gimbal"],
    completed: false,
    reward: { titanium: 100, data: 30, electronics: 40 },
    check: (s: RocketState) => s.altitude >= 100_000,
  },
  {
    id: "mission_staging",
    name: "Stage Separation",
    description: "Successfully stage the rocket in flight.",
    objective: "Call stage_separation() and ignite_stage2() at the right moment.",
    requires: ["staging_upper_stage"],
    completed: false,
    reward: { titanium: 80, fuel: 50, data: 20 },
    check: (s: RocketState) => s.stage === 2,
  },
  {
    id: "mission_orbit",
    name: "Orbit Achieved!",
    description: "Reach stable low-Earth orbit at 200 km.",
    objective: "Reach 200 km altitude and achieve orbital velocity (~7.8 km/s).",
    requires: ["guidance_auto_circularize"],
    completed: false,
    reward: { data: 100, titanium: 200, electronics: 100, fuel: 100 },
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
  // Check prerequisites
  for (const req of node.requires) {
    if (!state.unlocks[req]?.unlocked) return false;
  }
  // Check resources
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
    unlocks: {
      ...state.unlocks,
      [id]: { ...node, unlocked: true },
    },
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
    // Check requires (unlocks)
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

// ─── Default starter code ────────────────────────────────────

export const DEFAULT_CODE = `# Welcome to Orbital Coder!
# Your goal: write a script to get the rocket to orbit.
#
# These functions are always available:
#   print(msg)         - output a message to the log
#   ignite_engines()   - start the main engine
#   release_clamps()   - release hold-down arms (liftoff!)
#   wait(seconds)      - pause while simulation continues
#
# Unlock more functions in the UPGRADES panel:
#   set_throttle(0-1)  - control thrust level
#   set_pitch(0-90)    - steer the rocket
#   get_altitude()     - read current altitude (meters)
#   stage_separation() - jettison stage 1
#   ... and many more!

print("Initiating launch sequence...")

# Step 1: Ignite the engines
ignite_engines()

# Step 2: Wait for engine to spool up
wait(3)

# Step 3: Release hold-down clamps — liftoff!
release_clamps()

print("Liftoff! Climbing...")

# Wait while the rocket climbs
wait(30)

print("Still going up!")
`;
