// ============================================================
// ROCKET LAUNCH SIMULATOR
// Physics-based rocket simulation from pad to orbit
// Based on real rocket mechanics:
//  - Two-stage rocket
//  - Gravity turn trajectory
//  - Staging, fairing deploy
//  - Tsiolkovsky rocket equation considerations
//  - Circular orbit at ~200km altitude
// ============================================================

import type { RocketState, MissionPhase, LaunchEvent, RocketCommand } from "@/types/game";

// ─── Constants ───────────────────────────────────────────────
const G0 = 9.80665;           // m/s² standard gravity
const EARTH_RADIUS = 6_371_000; // m
const EARTH_MU = 3.986e14;    // m³/s²  (gravitational parameter)
const TARGET_ORBIT_ALT = 200_000; // m  (200 km LEO)
const TARGET_ORBIT_VELOCITY = Math.sqrt(EARTH_MU / (EARTH_RADIUS + TARGET_ORBIT_ALT)); // ~7784 m/s
const ATMOSPHERE_HEIGHT = 100_000; // m  Karman line
const FAIRING_DEPLOY_ALT = 80_000; // m

// ─── Initial rocket parameters ───────────────────────────────
// Two-stage kerolox rocket, T/W ~1.5 at liftoff for healthy climb rate.
// Stage 1 dry mass + Stage 2 full + payload + fairing = ~90,000 kg
// Stage 1 propellant: 236,000 kg
// Total liftoff mass: ~326,000 kg
// Stage 1 thrust SL: ~3,500,000 N → T/W = 3.5MN / (326t × 9.8) ≈ 1.09

const INITIAL_STATE: RocketState = {
  altitude:    0,
  velocity:    0,
  vVelocity:   0,
  hVelocity:   0,
  acceleration: 0,
  throttle:    0,
  pitch:       0,       // 0 = vertical
  apoapsis:    0,
  periapsis:   0,
  mass:        326_000, // kg  (full rocket at liftoff)
  fuelStage1:  1.0,
  fuelStage2:  1.0,
  stage:       1,
  phase:       "idle" as MissionPhase,
  missionTime: 0,
  maxQ:        false,
  inOrbit:     false,
  failed:      false,
  events:      [],
};

// Stage-specific parameters
const STAGE1 = {
  dryMass:        18_000,  // kg
  propellantMass: 236_000, // kg  (increased for longer burn time ~180s)
  thrustVac:      4_000_000, // N  (vacuum)
  thrustSL:       3_500_000, // N  (sea-level, reduced by back-pressure)
  isp:            311,      // s  (Merlin-like Isp)
  massFlowRate:   0,        // calculated below
};
STAGE1.massFlowRate = STAGE1.thrustVac / (STAGE1.isp * G0); // ~1310 kg/s

const STAGE2 = {
  dryMass:        4_000,   // kg
  propellantMass: 60_000,  // kg
  thrustVac:      900_000, // N
  isp:            348,     // s
  massFlowRate:   0,
};
STAGE2.massFlowRate = STAGE2.thrustVac / (STAGE2.isp * G0); // ~264 kg/s

const PAYLOAD_MASS = 7_000;  // kg
const FAIRING_MASS  = 1_000;  // kg  (jettisoned above atmosphere)

// ─── Simulation step ─────────────────────────────────────────

/** Advances the simulation by `dt` seconds using current throttle/pitch */
export function stepSimulation(state: RocketState, dt: number, ctx?: { currentLine?: number }): RocketState {
  if (state.failed || state.inOrbit || state.phase === "idle" || state.phase === "pre_launch") {
    return { ...state, missionTime: state.missionTime + (state.phase === "idle" ? 0 : 0), currentLine: ctx?.currentLine };
  }

  const s = { ...state, currentLine: ctx?.currentLine };
  s.missionTime += dt;

  // ── Atmospheric density (simplified exponential model) ───
  const scaleHeight = 8500; // m
  const rho0 = 1.225; // kg/m³  sea-level
  const rho = s.altitude < ATMOSPHERE_HEIGHT
    ? rho0 * Math.exp(-s.altitude / scaleHeight)
    : 0;

  // ── Gravity at current altitude ──────────────────────────
  const r = EARTH_RADIUS + s.altitude;
  const g = EARTH_MU / (r * r); // m/s²

  // ── Thrust ───────────────────────────────────────────────
  let thrust = 0;
  let massFlow = 0;
  const thrustFraction = s.throttle;

  if (s.phase === "ignition" || s.phase === "liftoff" || s.phase === "max_q" ||
      s.phase === "gravity_turn" || s.phase === "meco") {
    // Stage 1 engines (throttled)
    if (s.fuelStage1 > 0 && s.stage === 1) {
      const thrustSL = STAGE1.thrustSL * thrustFraction;
      const thrustVac = STAGE1.thrustVac * thrustFraction;
      // Interpolate between SL and vac thrust based on altitude
      const atmFrac = Math.max(0, Math.min(1, 1 - s.altitude / ATMOSPHERE_HEIGHT));
      thrust = thrustSL * atmFrac + thrustVac * (1 - atmFrac);
      massFlow = STAGE1.massFlowRate * thrustFraction;
    }
  } else if (s.phase === "second_ignition" || s.phase === "seco" || s.phase === "coast" || s.phase === "circularization") {
    // Stage 2
    if (s.fuelStage2 > 0 && s.stage === 2) {
      thrust = STAGE2.thrustVac * thrustFraction;
      massFlow = STAGE2.massFlowRate * thrustFraction;
    }
  }

  // ── Mass update ──────────────────────────────────────────
  if (s.fuelStage1 > 0 && s.stage === 1) {
    const fuelConsumed = massFlow * dt;
    const propellantAvail = STAGE1.propellantMass * s.fuelStage1;
    const actualConsumed = Math.min(fuelConsumed, propellantAvail);
    const wasFuel = s.fuelStage1 > 0;
    s.fuelStage1 = Math.max(0, (propellantAvail - actualConsumed) / STAGE1.propellantMass);
    s.mass = Math.max(s.mass - actualConsumed, getMass(s));
    if (wasFuel && s.fuelStage1 <= 0) {
      s.throttle = 0;
      if (s.phase !== "meco") s.phase = "meco";
    }
  }
  if (s.fuelStage2 > 0 && s.stage === 2) {
    const fuelConsumed = massFlow * dt;
    const propellantAvail = STAGE2.propellantMass * s.fuelStage2;
    const actualConsumed = Math.min(fuelConsumed, propellantAvail);
    const wasFuel = s.fuelStage2 > 0;
    s.fuelStage2 = Math.max(0, (propellantAvail - actualConsumed) / STAGE2.propellantMass);
    s.mass = Math.max(s.mass - actualConsumed, getMass(s));
    if (wasFuel && s.fuelStage2 <= 0) {
      s.throttle = 0;
      if (s.phase !== "seco") s.phase = "seco";
    }
  }

  // ── Pitch → angle ────────────────────────────────────────
  // pitch: 0 = straight up, 90 = horizontal
  const pitchRad = (s.pitch * Math.PI) / 180;
  const thrustVertical = thrust * Math.cos(pitchRad);
  const thrustHorizontal = thrust * Math.sin(pitchRad);

  // ── Drag ─────────────────────────────────────────────────
  const Cd = 0.3;
  const refArea = 10.5; // m²
  const totalV = Math.sqrt(s.vVelocity ** 2 + s.hVelocity ** 2);
  const dragForce = 0.5 * rho * Cd * refArea * totalV * totalV;
  const dragV = totalV > 0 ? (s.vVelocity / totalV) * dragForce : 0;
  const dragH = totalV > 0 ? (s.hVelocity / totalV) * dragForce : 0;

  // ── Dynamic pressure ─────────────────────────────────────
  const dynPressure = 0.5 * rho * totalV * totalV;
  s.maxQ = dynPressure > 25_000; // Pa  (rough Max-Q threshold)

  // ── Net acceleration ─────────────────────────────────────
  const accV = (thrustVertical - dragV) / s.mass - g;
  const accH = (thrustHorizontal - dragH) / s.mass;

  // ── Velocity update (Euler integration) ──────────────────
  // Update velocity unconditionally — the ground clamp below prevents
  // the rocket from sinking into the pad.
  s.vVelocity += accV * dt;
  s.hVelocity += accH * dt;

  // Ground clamp: can't push down into the launch pad
  if (s.altitude <= 0 && s.vVelocity < 0) {
    s.vVelocity = 0;
    s.hVelocity = 0;
  }

  s.velocity = Math.sqrt(s.vVelocity ** 2 + s.hVelocity ** 2);
  s.acceleration = totalV > 0 ? (accV * s.vVelocity + accH * s.hVelocity) / totalV : accV;

  // ── Position update ───────────────────────────────────────
  s.altitude = Math.max(0, s.altitude + s.vVelocity * dt);

  // ── Orbital parameters ────────────────────────────────────
  // Simplified: treat horizontal velocity as orbital velocity component
  if (s.altitude > 10_000) {
    const orbR = EARTH_RADIUS + s.altitude;
    const circV = Math.sqrt(EARTH_MU / orbR);
    // Energy: E = v²/2 - mu/r
    const v2 = s.velocity ** 2;
    const energy = v2 / 2 - EARTH_MU / orbR;

    if (energy < 0) {
      // Elliptical orbit
      const semiMajor = -EARTH_MU / (2 * energy);
      const apoapsis = 2 * semiMajor - orbR - EARTH_RADIUS;
      const periapsis = 2 * semiMajor - apoapsis - 2 * EARTH_RADIUS;
      s.apoapsis = Math.max(0, apoapsis);
      s.periapsis = periapsis;
    } else {
      // Escape trajectory
      s.apoapsis = Infinity;
      s.periapsis = s.altitude;
    }

    // Check if in stable circular orbit
    const hVel = Math.abs(s.hVelocity);
    if (
      s.altitude >= TARGET_ORBIT_ALT * 0.9 &&
      Math.abs(hVel - circV) / circV < 0.05 &&
      Math.abs(s.vVelocity) < 50
    ) {
      s.inOrbit = true;
      s.phase = "orbit";
      s.throttle = 0;
      addEvent(s, s.missionTime, "ORBIT ACHIEVED! Orbital velocity reached.", "success");
    }
  }

  // ── Failure conditions ────────────────────────────────────
  if (!s.inOrbit && !s.failed) {
    // Hit the ground while airborne (not on the pad pre-liftoff)
    if (s.altitude <= 0 && s.phase !== "pre_launch" && s.phase !== "ignition" && s.missionTime > 2) {
      s.failed = true;
      s.phase = "failed";
      s.failReason = "Rocket impacted the ground.";
      addEvent(s, s.missionTime, s.failReason, "error");
    }
    // Stage 1 fuel depleted without staging
    if (s.fuelStage1 <= 0 && s.stage === 1 && s.missionTime > 2) {
      // Auto-handle: staging should be commanded
      // If not commanded, this is fine — just no thrust
    }
    // Structural failure at Max-Q with too much throttle
    if (s.maxQ && dynPressure > 60_000 && s.throttle > 0.9 && s.altitude < 20_000) {
      s.failed = true;
      s.phase = "failed";
      s.failReason = "Structural failure at Max-Q. Reduce throttle near Max-Q.";
      addEvent(s, s.missionTime, s.failReason, "error");
    }
  }

  // ── Auto-phase transitions during flight ─────────────────
  // These advance the phase as altitude/conditions are met,
  // so physics always apply the right thrust during wait() blocks.
  if (s.phase === "liftoff" && s.altitude > 50 && !s.liftoffAnnounced) {
    addEvent(s, s.missionTime, "Rocket has cleared the launch pad!", "success");
    s.liftoffAnnounced = true;
  }
  if (s.phase === "liftoff" && s.altitude > 500) {
    s.phase = "gravity_turn";
  }
  if (s.phase === "gravity_turn" && s.altitude > 12_000 && s.maxQ) {
    s.phase = "max_q";
  }
  if (s.phase === "max_q" && !s.maxQ) {
    s.phase = "gravity_turn";
  }
  if ((s.phase === "gravity_turn" || s.phase === "max_q" || s.phase === "meco") &&
      s.fuelStage1 <= 0.02 && s.stage === 1) {
    s.phase = "meco";
  }
  if (s.phase === "second_ignition" && s.altitude > 150_000) {
    s.phase = "seco";
  }

  return s;
}

/** Apply a rocket command to the simulation state */
export function applyCommand(state: RocketState, cmd: RocketCommand): RocketState {
  const s = { ...state };

  switch (cmd.type) {
    case "ignite_engine":
      if (s.phase === "pre_launch" || s.phase === "idle") {
        s.phase = "ignition";
        s.throttle = 0.5;
        addEvent(s, s.missionTime, "Engine ignition sequence started.", "info");
      }
      break;

    case "release_clamps":
      if (s.phase === "ignition" || s.phase === "pre_launch") {
        // Auto-ignite if somehow called before ignite_engines
        if (s.phase === "pre_launch") {
          s.phase = "ignition";
          s.throttle = 0.8;
        }
        s.phase = "liftoff";
        s.throttle = 1.0;
        addEvent(s, s.missionTime, "Hold-down clamps released. Liftoff sequence initiated.", "success");
      }
      break;

    case "set_throttle":
      if (s.phase !== "idle" && s.phase !== "pre_launch") {
        s.throttle = Math.max(0, Math.min(1, cmd.value));
      }
      break;

    case "set_pitch":
      if (s.altitude > 100 || s.phase === "gravity_turn" || s.phase === "second_ignition") {
        s.pitch = Math.max(0, Math.min(90, cmd.value));
      }
      break;

    case "stage_separation":
      if (s.stage === 1 && s.altitude > 30_000) {
        // Jettison stage 1
        s.stage = 2;
        s.throttle = 0;
        s.phase = "stage_separation";
        // Remove stage 1 mass
        s.mass = s.mass - STAGE1.dryMass - STAGE1.propellantMass * s.fuelStage1;
        s.mass = Math.max(s.mass, STAGE2.dryMass + STAGE2.propellantMass + PAYLOAD_MASS + FAIRING_MASS);
        addEvent(s, s.missionTime, "Stage 1 separation confirmed. Call ignite_stage2() to start the upper stage.", "info");
      } else if (s.stage === 1) {
        addEvent(s, s.missionTime, "WARNING: Stage separation attempted too low!", "warning");
      }
      break;

    case "ignite_stage2":
      if (s.stage === 2 && s.phase === "stage_separation") {
        s.phase = "second_ignition";
        s.throttle = 1.0;
        addEvent(s, s.missionTime, "Stage 2 engine ignition.", "info");
      }
      break;

    case "deploy_fairing":
      if (s.altitude > FAIRING_DEPLOY_ALT) {
        s.mass = Math.max(s.mass - FAIRING_MASS, 0);
        addEvent(s, s.missionTime, "Payload fairing deployed.", "info");
      } else {
        addEvent(s, s.missionTime, "WARNING: Fairing deploy below safe altitude!", "warning");
      }
      break;

    case "circularize":
      if (s.stage === 2 && s.altitude > TARGET_ORBIT_ALT * 0.8) {
        s.phase = "circularization";
        s.throttle = 0.8;
        addEvent(s, s.missionTime, "Circularization burn initiated.", "info");
      }
      break;

    case "wait":
      // Wait is handled in the script executor — it triggers simulation steps
      break;

    case "print":
      // Already logged by interpreter
      break;
  }

  return s;
}

/** Run simulation for a given number of seconds (e.g., for "wait" commands) */
export function simulateFor(state: RocketState, seconds: number, dtStep = 0.5, ctx?: { currentLine?: number }): RocketState {
  let s = state;
  const steps = Math.ceil(seconds / dtStep);
  for (let i = 0; i < steps; i++) {
    s = stepSimulation(s, dtStep, ctx);
    if (s.failed || s.inOrbit) break;
  }
  return s;
}

export function getInitialState(): RocketState {
  return {
    ...INITIAL_STATE,
    phase: "pre_launch",
    events: [{
      time: 0,
      message: "Rocket is on the pad. Launch sequence ready.",
      type: "info",
    }],
  };
}

function getMass(s: RocketState): number {
  if (s.stage === 1) {
    return STAGE1.dryMass + STAGE2.dryMass + STAGE2.propellantMass * s.fuelStage2 + PAYLOAD_MASS + FAIRING_MASS;
  }
  return STAGE2.dryMass + STAGE2.propellantMass * s.fuelStage2 + PAYLOAD_MASS;
}

function addEvent(s: RocketState, time: number, message: string, type: LaunchEvent["type"]) {
  s.events = [...s.events, { time, message, type }];
}

/** Human-readable phase labels */
export const PHASE_LABELS: Record<MissionPhase, string> = {
  idle:             "Idle",
  pre_launch:       "Pre-Launch",
  ignition:         "Engine Ignition",
  liftoff:          "Liftoff",
  max_q:            "Max-Q",
  meco:             "MECO",
  stage_separation: "Stage Separation",
  second_ignition:  "Stage 2 Ignition",
  gravity_turn:     "Gravity Turn",
  seco:             "SECO",
  coast:            "Coasting",
  circularization:  "Circularization Burn",
  orbit:            "In Orbit",
  failed:           "MISSION FAILED",
};
