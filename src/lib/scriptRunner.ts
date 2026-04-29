// ============================================================
// SCRIPT RUNNER
// Orchestrates: lex → parse → execute → simulate
// ============================================================

import { lex } from "./lexer";
import { parse } from "./parser";
import { ParseError } from "./parser";
import { execute, createContext, RuntimeError } from "./interpreter";
import {
  getInitialState,
  applyCommand,
  simulateFor,
  stepSimulation,
} from "./simulator";
import type { RocketState, ScriptContext, GameState } from "@/types/game";
import { getUnlockedIds } from "./progression";

export interface RunResult {
  output: string[];
  errors: string[];
  finalState: RocketState;
  snapshots: RocketState[]; // one per "tick" for animation
}

/** Execute a script against a fresh rocket simulation. */
export function runScript(code: string, gameState: GameState): RunResult {
  const output: string[] = [];
  const errors: string[] = [];
  const snapshots: RocketState[] = [];

  let rocket = getInitialState();
  snapshots.push({ ...rocket });

  // ── Tokenise ────────────────────────────────────────────
  let tokens;
  try {
    tokens = lex(code);
  } catch (e) {
    errors.push("Lexer error: " + String(e));
    return { output, errors, finalState: rocket, snapshots };
  }

  // ── Parse ───────────────────────────────────────────────
  let ast;
  try {
    ast = parse(tokens);
  } catch (e) {
    if (e instanceof ParseError) {
      errors.push(e.message);
    } else {
      errors.push("Parse error: " + String(e));
    }
    return { output, errors, finalState: rocket, snapshots };
  }

  // ── Create interpreter context ───────────────────────────
  const unlocked = getUnlockedIds(gameState);
  const ctx: ScriptContext = createContext(rocket);
  ctx.rocketState = rocket;

  // ── Execute ──────────────────────────────────────────────
  try {
    execute(ast, ctx, unlocked);
  } catch (e) {
    if (e instanceof RuntimeError) {
      errors.push("Runtime error: " + e.message);
    } else {
      errors.push("Unknown error: " + String(e));
    }
  }

  output.push(...ctx.output);

  // ── Process commands → simulate ─────────────────────────
  // Commands are applied in order; "wait" commands advance the simulation
  for (const cmd of ctx.commands) {
    if (rocket.failed || rocket.inOrbit) break;

    if (cmd.type === "print") {
      // Already in output
      continue;
    }

    if (cmd.type === "wait") {
      // Simulate while processing wait
      const dt = 0.25;
      const steps = Math.ceil(cmd.seconds / dt);
      for (let i = 0; i < steps; i++) {
        rocket = stepSimulation(rocket, dt);
        snapshots.push({ ...rocket });
        if (rocket.failed || rocket.inOrbit) break;
      }
    } else {
      // Apply the command to rocket state
      rocket = applyCommand(rocket, cmd);
      snapshots.push({ ...rocket });

      // Auto-advance 1 simulation step after each command
      rocket = stepSimulation(rocket, 0.1);
      snapshots.push({ ...rocket });
    }

    // Keep context's rocketState updated for sensor reads
    ctx.rocketState = rocket;
  }

  // ── After all commands, simulate a bit more to see results
  if (!rocket.failed && !rocket.inOrbit && rocket.phase !== "pre_launch") {
    for (let i = 0; i < 40; i++) {
      rocket = stepSimulation(rocket, 0.5);
      snapshots.push({ ...rocket });
      if (rocket.failed || rocket.inOrbit) break;
    }
  }

  return {
    output,
    errors: [...errors, ...ctx.errors],
    finalState: rocket,
    snapshots,
  };
}

/** Re-run all commands from a script result live (for animated playback) */
export function replaySnapshots(snapshots: RocketState[], speed = 1): RocketState[] {
  // Return every nth snapshot based on speed
  const step = Math.max(1, Math.round(1 / speed));
  return snapshots.filter((_, i) => i % step === 0);
}

// Keep simulateFor available for the wait system
export { simulateFor };
