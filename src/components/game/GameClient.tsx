"use client";

// ============================================================
// GAME CLIENT — Main orchestrator
// Manages: code editor, simulation, progression, UI panels
// ============================================================

import { useState, useCallback, useRef, useEffect } from "react";
import type { RocketState, GameState } from "@/types/game";
import { RocketVisualizer } from "./RocketVisualizer";
import { CodeEditor } from "./CodeEditor";
import { EventLog } from "./EventLog";
import { UpgradePanel } from "./UpgradePanel";
import { MissionsPanel } from "./MissionsPanel";
import { runScript } from "@/lib/scriptRunner";
import { getInitialGameState, getUnlockedIds, checkMissions, getActiveMission, UNLOCK_TREE, MISSIONS } from "@/lib/progression";
import { getInitialState } from "@/lib/simulator";
import { UNLOCK_REQUIREMENTS } from "@/lib/interpreter";

// Playback speed: snapshots per frame
const PLAYBACK_INTERVAL_MS = 100; // ~10 fps - reduced for performance

type SidePanel = "upgrades" | "missions" | "reference";

export function GameClient() {
  const [gameState, setGameState] = useState<GameState>(() => getInitialGameState());
  const [rocketState, setRocketState] = useState<RocketState>(() => getInitialState());
  const [output, setOutput] = useState<string[]>([]);
  const [errors, setErrors] = useState<string[]>([]);
  const [isRunning, setIsRunning] = useState(false);
  const [sidePanel, setSidePanel] = useState<SidePanel>("upgrades");

  const snapshotsRef = useRef<RocketState[]>([]);
  const playbackIdxRef = useRef(0);
  const animFrameRef = useRef<ReturnType<typeof setInterval> | null>(null);
  // Keep a ref to the latest gameState so the playback interval closure is never stale
  const gameStateRef = useRef(gameState);
  useEffect(() => { gameStateRef.current = gameState; }, [gameState]);

  // Compute unlocked function names for display
  const unlockedFunctions = UNLOCK_TREE.flatMap(node => {
    if (!gameState.unlocks[node.id]?.unlocked) return [];
    return node.grantedBuiltins ?? [];
  });

  // Build full list: always-available rocket functions + unlocked ones
  const unlockedIds = getUnlockedIds(gameState);
  const allAvailableFunctions = [
    // Always available rocket control functions
    "ignite_engines", "release_clamps", "wait",
    // Functions unlocked via the upgrade tree
    ...Object.keys(UNLOCK_REQUIREMENTS).filter(fn => unlockedIds.has(UNLOCK_REQUIREMENTS[fn])),
  ];

  // Run the script
  const handleRun = useCallback(() => {
    if (isRunning) return;

    // Stop any previous playback
    if (animFrameRef.current !== null) {
      clearInterval(animFrameRef.current);
      animFrameRef.current = null;
    }

    setIsRunning(true);
    setErrors([]);
    setOutput([]);
    setRocketState(getInitialState());

    // Run synchronously (script + simulation)
    const result = runScript(gameState.currentCode, gameState);

    setOutput(result.output);
    setErrors(result.errors);

    // Store snapshots for playback
    snapshotsRef.current = result.snapshots;
    playbackIdxRef.current = 0;

    // Track max altitude during playback for real-time mission checking
    let playbackMaxAltitude = 0;

    // Animate through snapshots
    animFrameRef.current = setInterval(() => {
      const idx = playbackIdxRef.current;
      const snaps = snapshotsRef.current;

      if (idx >= snaps.length) {
        // Playback finished
        if (animFrameRef.current !== null) {
          clearInterval(animFrameRef.current);
          animFrameRef.current = null;
        }
        setIsRunning(false);

        // Final state
        const finalState = snaps[snaps.length - 1] ?? getInitialState();
        setRocketState(finalState);

        // Any remaining mission completions (should be rare)
        const missionCheckState = { ...finalState, altitude: result.maxAltitude };
        const { newCompletions, resourceReward } = checkMissions(missionCheckState, gameStateRef.current);
        if (newCompletions.length > 0) {
          const completionEvents = newCompletions.map(id => ({
            time: finalState.missionTime,
            message: `MISSION COMPLETE: ${MISSIONS.find(m => m.id === id)?.name ?? id}`,
            type: "success" as const,
          }));

          setRocketState(prev => ({
            ...prev,
            events: [...prev.events, ...completionEvents],
          }));

          setGameState(prev => {
            const newResources = { ...prev.resources };
            for (const [key, val] of Object.entries(resourceReward)) {
              newResources[key as keyof typeof newResources] =
                (newResources[key as keyof typeof newResources] ?? 0) + (val ?? 0);
            }
            return {
              ...prev,
              resources: newResources,
              completedMissions: [...prev.completedMissions, ...newCompletions],
              bestAltitude: Math.max(prev.bestAltitude, finalState.altitude),
              totalLaunches: prev.totalLaunches + 1,
            };
          });
        } else {
          setGameState(prev => ({
            ...prev,
            bestAltitude: Math.max(prev.bestAltitude, finalState.altitude),
            totalLaunches: prev.totalLaunches + 1,
          }));
        }
        return;
      }

      const currentSnap = snaps[idx];
      playbackMaxAltitude = Math.max(playbackMaxAltitude, currentSnap.altitude);

      // Check for mission completions in real-time during playback
      const missionCheckState = { ...currentSnap, altitude: playbackMaxAltitude };
      const { newCompletions, resourceReward } = checkMissions(missionCheckState, gameStateRef.current);

      if (newCompletions.length > 0) {
        // Add completion events and update gameState immediately
        const completionEvents = newCompletions.map(id => ({
          time: currentSnap.missionTime,
          message: `MISSION COMPLETE: ${MISSIONS.find(m => m.id === id)?.name ?? id}`,
          type: "success" as const,
        }));

        setRocketState(prev => ({
          ...prev,
          events: [...prev.events, ...completionEvents],
        }));

        setGameState(prev => {
          const newResources = { ...prev.resources };
          for (const [key, val] of Object.entries(resourceReward)) {
            newResources[key as keyof typeof newResources] =
              (newResources[key as keyof typeof newResources] ?? 0) + (val ?? 0);
          }
          return {
            ...prev,
            resources: newResources,
            completedMissions: [...prev.completedMissions, ...newCompletions],
          };
        });
      }

      setRocketState(currentSnap);
      playbackIdxRef.current = idx + 1;
    }, PLAYBACK_INTERVAL_MS);
  }, [gameState, isRunning]);

  // Stop playback
  const handleStop = useCallback(() => {
    if (animFrameRef.current !== null) {
      clearInterval(animFrameRef.current);
      animFrameRef.current = null;
    }
    setIsRunning(false);
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (animFrameRef.current !== null) {
        clearInterval(animFrameRef.current);
      }
    };
  }, []);

  const handleCodeChange = useCallback((code: string) => {
    setGameState(prev => ({ ...prev, currentCode: code }));
  }, []);

  const fmtAlt = (m: number) => {
    if (m >= 1000) return (m / 1000).toFixed(1) + " km";
    return m.toFixed(0) + " m";
  };

  const activeMission = getActiveMission(gameState);

  return (
    <div className="h-screen flex flex-col bg-neutral-950 text-neutral-100 overflow-hidden">
      {/* ── Top Nav ─────────────────────────────────────────── */}
      <header className="flex items-center gap-4 px-4 py-2 bg-neutral-900 border-b border-neutral-800 shrink-0">
        <div className="flex items-center gap-2">
          <span className="text-2xl">🚀</span>
          <div>
            <h1 className="text-sm font-bold font-mono tracking-tight text-white">
              ORBITAL CODER
            </h1>
            <p className="text-[10px] text-neutral-500 font-mono">Program your way to orbit</p>
          </div>
        </div>

        <div className="flex-1" />

        {/* Stats */}
        <div className="hidden md:flex items-center gap-4 text-xs font-mono">
          <span className="text-neutral-500">Launches: <span className="text-neutral-300">{gameState.totalLaunches}</span></span>
          <span className="text-neutral-500">Best Alt: <span className="text-cyan-400">{fmtAlt(gameState.bestAltitude)}</span></span>
          <span className="text-neutral-500">Missions: <span className="text-green-400">{gameState.completedMissions.length}/{MISSIONS_TOTAL}</span></span>
          <span className="text-neutral-500">Resources: <span className="text-yellow-400">🔩{gameState.resources.titanium} ⛽{gameState.resources.fuel} ⚡{gameState.resources.electronics} 📡{gameState.resources.data}</span></span>
        </div>

        <div className="flex-1" />

        {/* Run / Stop buttons */}
        <div className="flex items-center gap-2">
          {!isRunning ? (
            <button
              onClick={handleRun}
              className="flex items-center gap-2 px-4 py-1.5 rounded bg-orange-600 hover:bg-orange-500 text-white text-sm font-mono font-bold transition-colors"
            >
              <span>▶</span> Execute
            </button>
          ) : (
            <button
              onClick={handleStop}
              className="flex items-center gap-2 px-4 py-1.5 rounded bg-red-700 hover:bg-red-600 text-white text-sm font-mono font-bold transition-colors"
            >
              <span>■</span> Stop
            </button>
          )}
        </div>
      </header>

      {/* ── Active Mission Banner ──────────────────────────── */}
      {activeMission ? (
        <div className="shrink-0 flex items-center gap-3 px-4 py-1.5 bg-yellow-950/40 border-b border-yellow-900/50">
          <span className="text-yellow-400 text-xs font-mono font-bold shrink-0">
            ◎ MISSION:
          </span>
          <span className="text-yellow-200 text-xs font-mono font-bold">
            {activeMission.name}
          </span>
          <span className="text-yellow-600 text-xs font-mono hidden sm:block">
            — {activeMission.objective}
          </span>
          <span className="flex-1" />
          <span className="text-yellow-700 text-[10px] font-mono hidden md:block italic">
            💡 {activeMission.hint}
          </span>
        </div>
      ) : gameState.completedMissions.length === MISSIONS.length ? (
        <div className="shrink-0 flex items-center justify-center gap-2 px-4 py-1.5 bg-green-950/40 border-b border-green-900/50">
          <span className="text-green-400 text-xs font-mono font-bold">✓ ALL MISSIONS COMPLETE — ORBIT ACHIEVED!</span>
        </div>
      ) : null}

      {/* ── Main Layout ─────────────────────────────────────── */}
      <div className="flex-1 flex overflow-hidden min-h-0">

        {/* Left: Code Editor + Event Log */}
        <div className="flex flex-col w-[42%] min-w-0 border-r border-neutral-800">
          {/* Code Editor — 60% */}
          <div className="flex-[3] min-h-0 overflow-hidden">
            <CodeEditor
              value={gameState.currentCode}
              onChange={handleCodeChange}
              disabled={isRunning}
              unlockedFunctions={allAvailableFunctions}
              highlightedLine={isRunning ? rocketState.currentLine : undefined}
            />
          </div>

          {/* Event Log — 40% */}
          <div className="flex-[2] min-h-0 border-t border-neutral-800 overflow-hidden">
            <EventLog
              events={rocketState.events}
              output={output}
              errors={errors}
            />
          </div>
        </div>

        {/* Center: Rocket Visualizer */}
        <div className="flex-1 min-w-0 overflow-hidden">
          <RocketVisualizer state={rocketState} isRunning={isRunning} />
        </div>

        {/* Right: Side Panels */}
        <div className="flex flex-col w-[280px] min-w-0 border-l border-neutral-800">
          {/* Panel selector tabs */}
          <div className="flex border-b border-neutral-800 bg-neutral-900 shrink-0">
            {(["upgrades", "missions", "reference"] as SidePanel[]).map(panel => (
              <button
                key={panel}
                onClick={() => setSidePanel(panel)}
                className={`flex-1 py-2 text-[10px] font-mono uppercase tracking-wider transition-colors ${
                  sidePanel === panel
                    ? "text-white bg-neutral-800 border-b-2 border-orange-500"
                    : "text-neutral-500 hover:text-neutral-300"
                }`}
              >
                {panel}
              </button>
            ))}
          </div>

          <div className="flex-1 min-h-0 overflow-hidden">
            {sidePanel === "upgrades" && (
              <UpgradePanel gameState={gameState} onUpdate={setGameState} />
            )}
            {sidePanel === "missions" && (
              <MissionsPanel gameState={gameState} />
            )}
            {sidePanel === "reference" && (
              <ReferencePanel unlockedFunctions={allAvailableFunctions} />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

const MISSIONS_TOTAL = MISSIONS.length;

// ─── Reference Panel ─────────────────────────────────────────

function ReferencePanel({ unlockedFunctions }: { unlockedFunctions: string[] }) {
  const ALWAYS = [
    { name: "print(msg)", desc: "Print a message to the log.", example: 'print("Hello!")' },
    { name: "str(x)", desc: "Convert x to a string.", example: 'str(42)' },
    { name: "int(x)", desc: "Convert x to an integer.", example: 'int(3.7)' },
    { name: "float(x)", desc: "Convert x to a float.", example: 'float("3.14")' },
    { name: "len(x)", desc: "Length of a string or list.", example: 'len([1,2,3])' },
    { name: "range(n)", desc: "List of integers 0..n-1.", example: 'for i in range(10):' },
    { name: "abs(x)", desc: "Absolute value.", example: 'abs(-5)' },
    { name: "min(a, b)", desc: "Minimum of two numbers.", example: 'min(throttle, 1.0)' },
    { name: "max(a, b)", desc: "Maximum of two numbers.", example: 'max(throttle, 0.0)' },
    { name: "round(x)", desc: "Round to nearest integer.", example: 'round(3.7)' },
  ];

  const ROCKET_FUNS: Record<string, { desc: string; example: string }> = {
    get_altitude:     { desc: "Altitude above sea level in meters.", example: "alt = get_altitude()" },
    get_velocity:     { desc: "Total velocity in m/s.", example: "v = get_velocity()" },
    get_acceleration: { desc: "Current acceleration in m/s².", example: "a = get_acceleration()" },
    get_apoapsis:     { desc: "Apoapsis altitude in meters.", example: "apo = get_apoapsis()" },
    get_periapsis:    { desc: "Periapsis altitude in meters.", example: "peri = get_periapsis()" },
    get_pitch:        { desc: "Current pitch angle (0=vertical, 90=horizontal).", example: "p = get_pitch()" },
    get_throttle:     { desc: "Current throttle level (0.0–1.0).", example: "t = get_throttle()" },
    get_stage:        { desc: "Active stage number (1 or 2).", example: "s = get_stage()" },
    get_fuel_stage1:  { desc: "Stage 1 fuel remaining (0.0–1.0).", example: "f = get_fuel_stage1()" },
    get_fuel_stage2:  { desc: "Stage 2 fuel remaining (0.0–1.0).", example: "f = get_fuel_stage2()" },
    get_mission_time: { desc: "Seconds elapsed since liftoff.", example: "t = get_mission_time()" },
    is_max_q:         { desc: "True when at maximum dynamic pressure.", example: "if is_max_q():" },
    set_throttle:     { desc: "Set engine throttle (0.0 = off, 1.0 = full).", example: "set_throttle(0.7)" },
    set_pitch:        { desc: "Set pitch angle (0=vertical, 90=horizontal).", example: "set_pitch(45)" },
    ignite_engines:   { desc: "Ignite the main engine.", example: "ignite_engines()" },
    release_clamps:   { desc: "Release hold-down arms — triggers liftoff.", example: "release_clamps()" },
    stage_separation: { desc: "Jettison the first stage.", example: "stage_separation()" },
    ignite_stage2:    { desc: "Ignite the second stage engine.", example: "ignite_stage2()" },
    deploy_fairing:   { desc: "Jettison the payload fairing above 80 km.", example: "deploy_fairing()" },
    circularize:      { desc: "Perform automatic circularization burn.", example: "circularize()" },
    wait:             { desc: "Wait N seconds (simulation continues).", example: "wait(30)" },
  };

  const unlockedSet = new Set(unlockedFunctions);

  return (
    <div className="flex flex-col h-full bg-neutral-950 rounded-lg overflow-hidden border border-neutral-800">
      <div className="px-4 py-2 bg-neutral-900 border-b border-neutral-800">
        <span className="text-xs font-mono text-neutral-400 uppercase tracking-widest">Function Reference</span>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-3">
        <div>
          <div className="text-[10px] font-mono text-neutral-500 uppercase tracking-wider mb-1">Always Available</div>
          {ALWAYS.map(fn => (
            <div key={fn.name} className="mb-2">
              <div className="text-xs font-mono text-cyan-400">{fn.name}</div>
              <div className="text-[10px] text-neutral-500 ml-2">{fn.desc}</div>
              <div className="text-[10px] text-neutral-700 font-mono ml-2 italic">{fn.example}</div>
            </div>
          ))}
        </div>

        <div>
          <div className="text-[10px] font-mono text-neutral-500 uppercase tracking-wider mb-1">Rocket Control</div>
          {Object.entries(ROCKET_FUNS).map(([name, info]) => {
            const unlocked = unlockedSet.has(name);
            return (
              <div key={name} className={`mb-2 ${!unlocked ? "opacity-30" : ""}`}>
                <div className={`text-xs font-mono ${unlocked ? "text-orange-400" : "text-neutral-600"}`}>
                  {name}()
                  {!unlocked && <span className="ml-1 text-[9px] text-neutral-700">🔒 locked</span>}
                </div>
                <div className="text-[10px] text-neutral-500 ml-2">{info.desc}</div>
                <div className="text-[10px] text-neutral-700 font-mono ml-2 italic">{info.example}</div>
              </div>
            );
          })}
        </div>

        <div className="text-[10px] text-neutral-700 border-t border-neutral-800 pt-2">
          <div className="font-mono text-neutral-600 mb-1">Language features:</div>
          <div>• Variables: <code className="text-neutral-500">x = 5</code></div>
          <div>• If/elif/else, while loops, for loops</div>
          <div>• Functions: <code className="text-neutral-500">def my_fn(x):</code></div>
          <div>• Lists: <code className="text-neutral-500">[1, 2, 3]</code></div>
          <div>• Operators: +, -, *, /, %, **, ==, !=, &lt;, &gt;, and, or, not</div>
          <div>• Comments: <code className="text-neutral-500"># this is a comment</code></div>
        </div>
      </div>
    </div>
  );
}
