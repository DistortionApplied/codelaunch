// ============================================================
// ROCKET LAUNCH CODING GAME — Type Definitions
// ============================================================

export type MissionPhase =
  | "idle"
  | "pre_launch"
  | "ignition"
  | "liftoff"
  | "max_q"
  | "meco"
  | "stage_separation"
  | "second_ignition"
  | "gravity_turn"
  | "seco"
  | "coast"
  | "circularization"
  | "orbit"
  | "failed";

export interface RocketState {
  altitude: number;       // meters above sea level
  velocity: number;       // m/s total
  vVelocity: number;      // vertical m/s
  hVelocity: number;      // horizontal m/s
  acceleration: number;   // m/s²
  throttle: number;       // 0–1
  pitch: number;          // degrees from vertical (0 = straight up)
  apoapsis: number;       // meters
  periapsis: number;      // meters
  mass: number;           // kg (decreases with fuel burn)
  fuelStage1: number;     // 0–1
  fuelStage2: number;     // 0–1
  stage: 1 | 2;
  phase: MissionPhase;
  missionTime: number;    // seconds since liftoff
  maxQ: boolean;          // currently at max dynamic pressure
  inOrbit: boolean;
  failed: boolean;
  failReason?: string;
  events: LaunchEvent[];
  currentLine?: number;    // line number currently executing
  liftoffAnnounced?: boolean; // whether liftoff event has been logged
}

export interface LaunchEvent {
  time: number;
  message: string;
  type: "info" | "warning" | "success" | "error";
}

// ─── Scripting Language ──────────────────────────────────────

export type ScriptValue = number | string | boolean | null | ScriptValue[];

export interface ScriptContext {
  variables: Map<string, ScriptValue>;
  functions: Map<string, ScriptFunction>;
  output: string[];
  rocketState: RocketState;
  commands: RocketCommand[];
  errors: string[];
  returnValue?: ScriptValue;
  callStack: number;   // depth for recursion guard
  currentLine?: number;
}

export type ScriptFunction = {
  params: string[];
  body: ASTNode[];
  closure?: ScriptContext;
};

export type RocketCommand =
  | { type: "set_throttle"; value: number }
  | { type: "set_pitch"; value: number }
  | { type: "ignite_engine" }
  | { type: "release_clamps" }
  | { type: "stage_separation" }
  | { type: "ignite_stage2" }
  | { type: "deploy_fairing" }
  | { type: "circularize" }
  | { type: "wait"; seconds: number }
  | { type: "print"; message: string };

// ─── AST Nodes ───────────────────────────────────────────────

export type ASTNode =
  | AssignNode
  | FunctionDefNode
  | FunctionCallNode
  | ReturnNode
  | IfNode
  | WhileNode
  | ForNode
  | BinaryOpNode
  | UnaryOpNode
  | NumberNode
  | StringNode
  | BoolNode
  | NullNode
  | IdentifierNode
  | ListNode
  | IndexNode
  | BreakNode
  | ContinueNode
  | ExpressionStatementNode;

export interface AssignNode { kind: "assign"; name: string; value: ASTNode; line: number }
export interface FunctionDefNode { kind: "funcdef"; name: string; params: string[]; body: ASTNode[]; line: number }
export interface FunctionCallNode { kind: "call"; name: string; args: ASTNode[]; line: number }
export interface ReturnNode { kind: "return"; value?: ASTNode; line: number }
export interface IfNode { kind: "if"; condition: ASTNode; then: ASTNode[]; elseIf?: Array<{condition: ASTNode; body: ASTNode[]}>; else?: ASTNode[]; line: number }
export interface WhileNode { kind: "while"; condition: ASTNode; body: ASTNode[]; line: number }
export interface ForNode { kind: "for"; name: string; iter: ASTNode; body: ASTNode[]; line: number }
export interface BinaryOpNode { kind: "binop"; op: string; left: ASTNode; right: ASTNode; line: number }
export interface UnaryOpNode { kind: "unop"; op: string; operand: ASTNode; line: number }
export interface NumberNode { kind: "number"; value: number; line: number }
export interface StringNode { kind: "string"; value: string; line: number }
export interface BoolNode { kind: "bool"; value: boolean; line: number }
export interface NullNode { kind: "null"; line: number }
export interface IdentifierNode { kind: "identifier"; name: string; line: number }
export interface ListNode { kind: "list"; items: ASTNode[]; line: number }
export interface IndexNode { kind: "index"; obj: ASTNode; idx: ASTNode; line: number }
export interface BreakNode { kind: "break"; line: number }
export interface ContinueNode { kind: "continue"; line: number }
export interface ExpressionStatementNode { kind: "exprstmt"; expr: ASTNode; line: number }

// ─── Progression / Unlocks ───────────────────────────────────

export interface UnlockNode {
  id: string;
  name: string;
  description: string;
  cost: Partial<Resources>;
  requires: string[];    // ids that must be unlocked first
  unlocked: boolean;
  category: "sensors" | "control" | "staging" | "guidance" | "fuel";
  grantedBuiltins?: string[];  // builtins this unlock grants access to
}

export interface Resources {
  titanium: number;
  fuel: number;
  electronics: number;
  data: number;          // collected mission data
}

export interface GameState {
  resources: Resources;
  unlocks: Record<string, UnlockNode>;
  completedMissions: string[];
  bestAltitude: number;
  bestOrbitTime: number;
  totalLaunches: number;
  currentCode: string;
}

export interface Mission {
  id: string;
  name: string;
  description: string;
  objective: string;
  hint: string;           // one-line tip shown to the player
  requires: string[];     // unlock ids required
  completed: boolean;
  reward: Partial<Resources>;
  check: (state: RocketState) => boolean;
}
