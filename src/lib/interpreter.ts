// ============================================================
// ROCKET SCRIPT — Interpreter
// Executes AST nodes; calls into the rocket simulator
// ============================================================

import type {
  ASTNode, ScriptContext, ScriptValue,
  AssignNode, FunctionDefNode, FunctionCallNode, ReturnNode,
  IfNode, WhileNode, ForNode, BinaryOpNode, UnaryOpNode,
  NumberNode, StringNode, BoolNode, IdentifierNode, ListNode,
  IndexNode, ExpressionStatementNode,
} from "@/types/game";

const MAX_ITERATIONS = 1_000_000;
const MAX_WHILE_ITERATIONS = 1000; // More conservative for while loops to prevent browser freezing
const MAX_CALL_DEPTH = 50;

// ─── Control-flow signals ────────────────────────────────────
export class ReturnSignal { constructor(public value: ScriptValue) {} }
export class BreakSignal {}
export class ContinueSignal {}
export type ControlSignal = ReturnSignal | BreakSignal | ContinueSignal;
export type EvalResult = ScriptValue | ControlSignal;

// ─── Runtime error ───────────────────────────────────────────
export class RuntimeError extends Error {
  constructor(message: string) { super(message); }
}

// ─── Built-in functions available from the start ─────────────
const ALWAYS_AVAILABLE = new Set([
  // Standard language builtins
  "print", "str", "int", "float", "len", "range",
  "abs", "min", "max", "round",
  // Core launch functions — always available so players can run their first launch
  "ignite_engines", "release_clamps", "wait",
]);

// ─── Unlockable built-ins ────────────────────────────────────
// Maps builtin name → required unlock ID.
// NOTE: Functions listed in ALWAYS_AVAILABLE bypass this check entirely.
export const UNLOCK_REQUIREMENTS: Record<string, string> = {
  get_altitude:     "sensor_altimeter",
  get_velocity:     "sensor_velocity",
  get_acceleration: "sensor_accelerometer",
  get_apoapsis:     "sensor_apoapsis",
  get_periapsis:    "sensor_apoapsis",
  get_pitch:        "sensor_attitude",
  get_throttle:     "sensor_attitude",
  get_stage:        "sensor_staging",
  get_fuel_stage1:  "sensor_fuel",
  get_fuel_stage2:  "sensor_fuel",
  get_mission_time: "sensor_mission_clock",
  is_max_q:         "sensor_max_q",
  set_throttle:     "ctrl_throttle",
  set_pitch:        "ctrl_gimbal",
  stage_separation: "staging_separation",
  ignite_stage2:    "staging_upper_stage",
  deploy_fairing:   "staging_fairing",
  circularize:      "guidance_auto_circularize",
};

// ─── Public API ──────────────────────────────────────────────

export function createContext(
  rocketState: ScriptContext["rocketState"],
): ScriptContext {
  return {
    variables: new Map(),
    functions: new Map(),
    output: [],
    rocketState,
    commands: [],
    errors: [],
    callStack: 0,
  };
}

export function execute(
  nodes: ASTNode[],
  ctx: ScriptContext,
  unlockedIds: Set<string>,
): void {
  const iter = { count: 0 };
  for (const node of nodes) {
    const result = evalNode(node, ctx, unlockedIds, iter);
    if (result instanceof ReturnSignal) break;
    if (result instanceof BreakSignal) break;
    if (result instanceof ContinueSignal) break;
  }
}

// ─── Core evaluator ──────────────────────────────────────────

export function evalNode(
  node: ASTNode,
  ctx: ScriptContext,
  unlocked: Set<string>,
  iter: { count: number },
): EvalResult {
  ctx.currentLine = node.line;
  iter.count++;
  if (iter.count > MAX_ITERATIONS) {
    throw new RuntimeError("Script exceeded maximum iterations (infinite loop?)");
  }

  switch (node.kind) {
    // ── Literals ──────────────────────────────────────────
    case "null":   return null;
    case "number": return (node as NumberNode).value;
    case "string": return (node as StringNode).value;
    case "bool":   return (node as BoolNode).value;

    // ── List ──────────────────────────────────────────────
    case "list": {
      const l = node as ListNode;
      return l.items.map(i => coerce(evalNode(i, ctx, unlocked, iter)));
    }

    // ── Index ─────────────────────────────────────────────
    case "index": {
      const idx = node as IndexNode;
      const obj = coerce(evalNode(idx.obj, ctx, unlocked, iter));
      const i = coerce(evalNode(idx.idx, ctx, unlocked, iter)) as number;
      if (!Array.isArray(obj)) throw new RuntimeError("Cannot index a non-list");
      if (i < 0 || i >= obj.length) throw new RuntimeError(`Index ${i} out of range`);
      return obj[i];
    }

    // ── Identifier ────────────────────────────────────────
    case "identifier": {
      const name = (node as IdentifierNode).name;
      if (ctx.variables.has(name)) return ctx.variables.get(name)!;
      throw new RuntimeError(`Undefined variable: '${name}'`);
    }

    // ── Assignment ────────────────────────────────────────
    case "assign": {
      const a = node as AssignNode;
      const val = coerce(evalNode(a.value, ctx, unlocked, iter));
      ctx.variables.set(a.name, val);
      return null;
    }

    // ── Function definition ───────────────────────────────
    case "funcdef": {
      const fd = node as FunctionDefNode;
      ctx.functions.set(fd.name, { params: fd.params, body: fd.body });
      return null;
    }

    // ── Return ────────────────────────────────────────────
    case "return": {
      const r = node as ReturnNode;
      const val = r.value ? coerce(evalNode(r.value, ctx, unlocked, iter)) : null;
      return new ReturnSignal(val);
    }

    // ── Break / Continue ──────────────────────────────────
    case "break":    return new BreakSignal();
    case "continue": return new ContinueSignal();

    // ── Expression statement ──────────────────────────────
    case "exprstmt": {
      const es = node as ExpressionStatementNode;
      evalNode(es.expr, ctx, unlocked, iter);
      return null;
    }

    // ── If ────────────────────────────────────────────────
    case "if": {
      const ifn = node as IfNode;
      const cond = coerce(evalNode(ifn.condition, ctx, unlocked, iter));
      if (isTruthy(cond)) {
        return execBlock(ifn.then, ctx, unlocked, iter);
      }
      if (ifn.elseIf) {
        for (const branch of ifn.elseIf) {
          const c = coerce(evalNode(branch.condition, ctx, unlocked, iter));
          if (isTruthy(c)) return execBlock(branch.body, ctx, unlocked, iter);
        }
      }
      if (ifn.else) return execBlock(ifn.else, ctx, unlocked, iter);
      return null;
    }

    // ── While ─────────────────────────────────────────────
    case "while": {
      const w = node as WhileNode;
      let whileIterations = 0;
      while (isTruthy(coerce(evalNode(w.condition, ctx, unlocked, iter)))) {
        iter.count++;
        whileIterations++;
        if (whileIterations > MAX_WHILE_ITERATIONS) throw new RuntimeError("While loop exceeded 1000 iterations. Use 'for i in range(n):' for bounded loops, or check your condition doesn't depend on changing sensor values.");
        const res = execBlock(w.body, ctx, unlocked, iter);
        if (res instanceof ReturnSignal) return res;
        if (res instanceof BreakSignal) break;
        // ContinueSignal: continue the loop
      }
      return null;
    }

    // ── For ───────────────────────────────────────────────
    case "for": {
      const f = node as ForNode;
      const iterVal = coerce(evalNode(f.iter, ctx, unlocked, iter));
      const items = toIterable(iterVal);
      for (const item of items) {
        iter.count++;
        if (iter.count > MAX_ITERATIONS) throw new RuntimeError("Exceeded max iterations");
        ctx.variables.set(f.name, item);
        const res = execBlock(f.body, ctx, unlocked, iter);
        if (res instanceof ReturnSignal) return res;
        if (res instanceof BreakSignal) break;
        // ContinueSignal: continue
      }
      return null;
    }

    // ── Unary operator ────────────────────────────────────
    case "unop": {
      const u = node as UnaryOpNode;
      const v = coerce(evalNode(u.operand, ctx, unlocked, iter));
      if (u.op === "-") return -(v as number);
      if (u.op === "not") return !isTruthy(v);
      throw new RuntimeError(`Unknown unary op: ${u.op}`);
    }

    // ── Binary operator ───────────────────────────────────
    case "binop": {
      const b = node as BinaryOpNode;
      // Short-circuit for and/or
      if (b.op === "and") {
        const lv = coerce(evalNode(b.left, ctx, unlocked, iter));
        if (!isTruthy(lv)) return lv;
        return coerce(evalNode(b.right, ctx, unlocked, iter));
      }
      if (b.op === "or") {
        const lv = coerce(evalNode(b.left, ctx, unlocked, iter));
        if (isTruthy(lv)) return lv;
        return coerce(evalNode(b.right, ctx, unlocked, iter));
      }
      const l = coerce(evalNode(b.left, ctx, unlocked, iter));
      const r = coerce(evalNode(b.right, ctx, unlocked, iter));
      return applyBinOp(b.op, l, r);
    }

    // ── Function call ─────────────────────────────────────
    case "call": {
      const c = node as FunctionCallNode;
      return evalCall(c, ctx, unlocked, iter);
    }

    default:
      throw new RuntimeError(`Unknown AST node kind: ${(node as ASTNode).kind}`);
  }
}

function execBlock(
  nodes: ASTNode[],
  ctx: ScriptContext,
  unlocked: Set<string>,
  iter: { count: number },
): EvalResult {
  for (const n of nodes) {
    const res = evalNode(n, ctx, unlocked, iter);
    if (res instanceof ReturnSignal || res instanceof BreakSignal || res instanceof ContinueSignal) {
      return res;
    }
  }
  return null;
}

function applyBinOp(op: string, l: ScriptValue, r: ScriptValue): ScriptValue {
  switch (op) {
    case "+":
      if (typeof l === "string" || typeof r === "string") return String(l) + String(r);
      return (l as number) + (r as number);
    case "-": return (l as number) - (r as number);
    case "*": return (l as number) * (r as number);
    case "/": {
      if ((r as number) === 0) throw new RuntimeError("Division by zero");
      return (l as number) / (r as number);
    }
    case "%": return (l as number) % (r as number);
    case "**": return Math.pow(l as number, r as number);
    case "==": return l === r;
    case "!=": return l !== r;
    case "<":  return (l as number) < (r as number);
    case ">":  return (l as number) > (r as number);
    case "<=": return (l as number) <= (r as number);
    case ">=": return (l as number) >= (r as number);
    default: throw new RuntimeError(`Unknown operator: ${op}`);
  }
}

// ─── Function call ───────────────────────────────────────────

function evalCall(
  node: FunctionCallNode,
  ctx: ScriptContext,
  unlocked: Set<string>,
  iter: { count: number },
): ScriptValue {
  const name = node.name;
  const args = node.args.map(a => coerce(evalNode(a, ctx, unlocked, iter)));

  // Check unlock requirement
  const reqUnlock = UNLOCK_REQUIREMENTS[name];
  if (reqUnlock && !unlocked.has(reqUnlock) && !ALWAYS_AVAILABLE.has(name)) {
    throw new RuntimeError(`Function '${name}' is locked. Unlock '${reqUnlock}' first.`);
  }

  // ── Always-available builtins ─────────────────────────────
  if (name === "print") {
    const msg = args.map(a => scriptValueToStr(a)).join(" ");
    ctx.output.push(msg);
    ctx.commands.push({ type: "print", message: msg });
    return null;
  }
  if (name === "str")   return String(args[0]);
  if (name === "int")   return Math.trunc(args[0] as number);
  if (name === "float") return Number(args[0]);
  if (name === "len") {
    const v = args[0];
    if (typeof v === "string") return v.length;
    if (Array.isArray(v)) return v.length;
    throw new RuntimeError("len() requires a string or list");
  }
  if (name === "range") {
    let start: number, end: number, step: number;
    if (args.length === 1)      { start = 0; end = args[0] as number; step = 1; }
    else if (args.length === 2) { start = args[0] as number; end = args[1] as number; step = 1; }
    else                        { start = args[0] as number; end = args[1] as number; step = args[2] as number; }
    const result: ScriptValue[] = [];
    for (let i = start; step > 0 ? i < end : i > end; i += step) result.push(i);
    return result;
  }
  if (name === "abs")   return Math.abs(args[0] as number);
  if (name === "min")   return Math.min(...(args as number[]));
  if (name === "max")   return Math.max(...(args as number[]));
  if (name === "round") {
    const places = args.length > 1 ? (args[1] as number) : 0;
    const factor = Math.pow(10, places);
    return Math.round((args[0] as number) * factor) / factor;
  }

  // ── Sensor builtins ───────────────────────────────────────
  const rs = ctx.rocketState;
  if (name === "get_altitude")     return rs.altitude;
  if (name === "get_velocity")     return rs.velocity;
  if (name === "get_acceleration") return rs.acceleration;
  if (name === "get_apoapsis")     return rs.apoapsis;
  if (name === "get_periapsis")    return rs.periapsis;
  if (name === "get_pitch")        return rs.pitch;
  if (name === "get_throttle")     return rs.throttle;
  if (name === "get_stage")        return rs.stage;
  if (name === "get_fuel_stage1")  return rs.fuelStage1;
  if (name === "get_fuel_stage2")  return rs.fuelStage2;
  if (name === "get_mission_time") return rs.missionTime;
  if (name === "is_max_q")         return rs.maxQ;

  // ── Control builtins ──────────────────────────────────────
  if (name === "set_throttle") {
    const v = Math.max(0, Math.min(1, args[0] as number));
    ctx.commands.push({ type: "set_throttle", value: v });
    return null;
  }
  if (name === "set_pitch") {
    const v = Math.max(0, Math.min(90, args[0] as number));
    ctx.commands.push({ type: "set_pitch", value: v });
    return null;
  }
  if (name === "ignite_engines") {
    ctx.commands.push({ type: "ignite_engine" });
    return null;
  }
  if (name === "release_clamps") {
    ctx.commands.push({ type: "release_clamps" });
    return null;
  }
  if (name === "stage_separation") {
    ctx.commands.push({ type: "stage_separation" });
    return null;
  }
  if (name === "ignite_stage2") {
    ctx.commands.push({ type: "ignite_stage2" });
    return null;
  }
  if (name === "deploy_fairing") {
    ctx.commands.push({ type: "deploy_fairing" });
    return null;
  }
  if (name === "circularize") {
    ctx.commands.push({ type: "circularize" });
    return null;
  }
  if (name === "wait") {
    const secs = Math.max(0, Math.min(3600, args[0] as number));
    ctx.commands.push({ type: "wait", seconds: secs });
    return null;
  }

  // ── User-defined functions ────────────────────────────────
  const fn = ctx.functions.get(name);
  if (fn) {
    if (ctx.callStack >= MAX_CALL_DEPTH) throw new RuntimeError("Max call depth exceeded (infinite recursion?)");
    ctx.callStack++;

    // Save vars that clash with params; bind new values
    const saved = new Map<string, ScriptValue>();
    for (let i = 0; i < fn.params.length; i++) {
      const p = fn.params[i];
      if (ctx.variables.has(p)) saved.set(p, ctx.variables.get(p)!);
      ctx.variables.set(p, args[i] ?? null);
    }

    let returnVal: ScriptValue = null;
    for (const stmt of fn.body) {
      const res = evalNode(stmt, ctx, unlocked, iter);
      if (res instanceof ReturnSignal) { returnVal = res.value; break; }
    }

    // Restore param variables
    for (const p of fn.params) {
      if (saved.has(p)) ctx.variables.set(p, saved.get(p)!);
      else ctx.variables.delete(p);
    }

    ctx.callStack--;
    return returnVal;
  }

  throw new RuntimeError(`Unknown function: '${name}'`);
}

// ─── Utilities ───────────────────────────────────────────────

/** Strip control signals from eval results; only call when a value is needed. */
function coerce(v: EvalResult): ScriptValue {
  if (v instanceof ReturnSignal) return v.value;
  if (v instanceof BreakSignal || v instanceof ContinueSignal) return null;
  return v as ScriptValue;
}

export function isTruthy(v: ScriptValue): boolean {
  if (v === null || v === false || v === 0 || v === "") return false;
  if (Array.isArray(v) && v.length === 0) return false;
  return true;
}

function toIterable(v: ScriptValue): ScriptValue[] {
  if (Array.isArray(v)) return v;
  if (typeof v === "string") return v.split("").map(c => c as ScriptValue);
  throw new RuntimeError(`Cannot iterate over ${typeof v}`);
}

export function scriptValueToStr(v: ScriptValue): string {
  if (v === null) return "None";
  if (typeof v === "boolean") return v ? "True" : "False";
  if (Array.isArray(v)) return "[" + v.map(scriptValueToStr).join(", ") + "]";
  return String(v);
}
