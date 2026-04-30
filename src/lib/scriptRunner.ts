// ============================================================
// SCRIPT RUNNER
// Orchestrates: lex → parse → execute interleaved with simulate
//
// Architecture: the interpreter runs statement-by-statement.
// Each rocket command is applied to the simulation immediately,
// and wait() advances physics in real time. Sensor calls in the
// script therefore read live values from the current sim state.
// ============================================================

import { lex } from "./lexer";
import { parse } from "./parser";
import { ParseError } from "./parser";
import { execute, createContext, RuntimeError } from "./interpreter";
import {
  getInitialState,
  applyCommand,
  stepSimulation,
} from "./simulator";
import type { RocketState, ScriptContext, GameState } from "@/types/game";
import { getUnlockedIds } from "./progression";

export interface RunResult {
  output: string[];
  errors: string[];
  finalState: RocketState;
  snapshots: RocketState[];
}

// Max real simulated seconds to prevent infinite loops in scripts
const MAX_SIM_SECONDS = 600; // 10 minutes
const WAIT_DT = 1.0;         // physics timestep during wait() - increased for responsiveness
// After the script finishes, keep simulating until apoapsis or failure
const POST_SCRIPT_DT = 1.0;
const POST_SCRIPT_MAX = 1000; // steps = 1000 s extra coasting

export function runScript(code: string, gameState: GameState): RunResult {
  const output: string[] = [];
  const errors: string[] = [];
  const snapshots: RocketState[] = [];

  let rocket = getInitialState();
  snapshots.push({ ...rocket });

  // ── Tokenise ──────────────────────────────────────────────
  let tokens;
  try {
    tokens = lex(code);
  } catch (e) {
    errors.push("Lexer error: " + String(e));
    return { output, errors, finalState: rocket, snapshots };
  }

  // ── Parse ─────────────────────────────────────────────────
  let ast;
  try {
    ast = parse(tokens);
  } catch (e) {
    if (e instanceof ParseError) errors.push(e.message);
    else errors.push("Parse error: " + String(e));
    return { output, errors, finalState: rocket, snapshots };
  }

  // ── Build interpreter context with live rocket state ──────
  const unlocked = getUnlockedIds(gameState);
  const ctx: ScriptContext = createContext(rocket);
  ctx.rocketState = rocket;

  // ── Override the command-dispatch to run immediately ──────
  // We monkey-patch the context so that when the interpreter
  // pushes a command, we intercept it and either:
  //   • apply it to the rocket simulation right now, or
  //   • for wait(), step the physics for the requested duration.
  //
  // This is done by wrapping execute() with a custom command processor.

  let totalSimSeconds = 0;

  function flushCommands() {
    for (const cmd of ctx.commands) {
      if (rocket.failed || rocket.inOrbit) break;
      if (totalSimSeconds > MAX_SIM_SECONDS) break;

      if (cmd.type === "print") {
        output.push(cmd.message);
        continue;
      }

      if (cmd.type === "wait") {
        const secs = Math.min(cmd.seconds, MAX_SIM_SECONDS - totalSimSeconds);
        const steps = Math.ceil(secs / WAIT_DT);
        for (let i = 0; i < steps; i++) {
          rocket = stepSimulation(rocket, WAIT_DT, ctx);
          snapshots.push({ ...rocket });
          totalSimSeconds += WAIT_DT;
          if (rocket.failed || rocket.inOrbit || totalSimSeconds > MAX_SIM_SECONDS) break;
        }
      } else {
        rocket = applyCommand(rocket, cmd);
        snapshots.push({ ...rocket });
        // Advance one small physics step so the rocket state reflects the command
        rocket = stepSimulation(rocket, 0.1);
        snapshots.push({ ...rocket });
        totalSimSeconds += 0.1;
      }

      // Always sync live rocket state back into the interpreter context
      ctx.rocketState = rocket;
    }
    ctx.commands = [];
  }

  // Run the script in one pass; commands are flushed as the interpreter
  // pushes them. We re-run execute() for each top-level statement so we
  // can flush between statements and keep sensor reads live.
  try {
    // Re-implement statement-level interleaving: run one AST node at a time
    for (const node of ast) {
      if (rocket.failed || rocket.inOrbit) break;
      if (totalSimSeconds > MAX_SIM_SECONDS) break;

      // Execute just this statement
      executeOne(node, ctx, unlocked);

      // Flush any commands it emitted into the simulator
      flushCommands();
    }
  } catch (e) {
    if (e instanceof RuntimeError) errors.push("Runtime error: " + e.message);
    else errors.push("Unknown error: " + String(e));
  }

  // Flush any remaining commands
  flushCommands();

  // ── Post-script coasting ──────────────────────────────────
  // Keep simulating after the script ends so the player can see
  // the rocket coast to apoapsis, fall back, or reach orbit.
  if (!rocket.failed && !rocket.inOrbit && rocket.phase !== "pre_launch" && rocket.phase !== "ignition") {
    for (let i = 0; i < POST_SCRIPT_MAX; i++) {
      rocket = stepSimulation(rocket, POST_SCRIPT_DT, ctx);
      snapshots.push({ ...rocket });
      if (rocket.failed || rocket.inOrbit) break;
      // Stop coasting once the rocket starts falling back significantly
      if (rocket.altitude <= 0) break;
    }
  }

  output.push(...ctx.output);

  return {
    output,
    errors: [...errors, ...ctx.errors],
    finalState: rocket,
    snapshots,
  };
}

// ─── Single-statement executor ───────────────────────────────
// Runs a single AST node through the interpreter. This lets us
// flush commands between statements for live sensor reads.
function executeOne(
  node: import("@/types/game").ASTNode,
  ctx: ScriptContext,
  unlocked: Set<string>,
) {
  execute([node], ctx, unlocked);
}

export { };
