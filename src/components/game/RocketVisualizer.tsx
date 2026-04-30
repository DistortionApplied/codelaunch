"use client";

// ============================================================
// ROCKET VISUALIZER
// Animated side-view of the rocket during launch
// ============================================================

import { useMemo } from "react";
import type { RocketState, MissionPhase } from "@/types/game";
import { PHASE_LABELS } from "@/lib/simulator";

interface Props {
  state: RocketState;
  isRunning: boolean;
}

const PHASE_COLOR: Record<MissionPhase, string> = {
  idle:             "text-neutral-400",
  pre_launch:       "text-yellow-400",
  ignition:         "text-orange-400",
  liftoff:          "text-orange-500",
  max_q:            "text-red-400",
  meco:             "text-yellow-300",
  stage_separation: "text-blue-400",
  second_ignition:  "text-orange-400",
  gravity_turn:     "text-cyan-400",
  seco:             "text-blue-300",
  coast:            "text-indigo-400",
  circularization:  "text-purple-400",
  orbit:            "text-green-400",
  failed:           "text-red-500",
};

function fmtAlt(m: number): string {
  if (m >= 1_000_000) return (m / 1_000_000).toFixed(2) + " Mm";
  if (m >= 1_000)     return (m / 1_000).toFixed(1) + " km";
  return m.toFixed(0) + " m";
}

function fmtVel(ms: number): string {
  if (ms >= 1000) return (ms / 1000).toFixed(2) + " km/s";
  return ms.toFixed(0) + " m/s";
}

function fmtTime(s: number): string {
  const mins = Math.floor(s / 60);
  const secs = Math.floor(s % 60);
  return `T+${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function RocketVisualizer({ state, isRunning }: Props) {
  // Normalise altitude for display (0 = ground, 1 = target orbit)
  const targetAlt = 200_000;
  const altFrac = Math.min(1, state.altitude / targetAlt);
  const rocketY = 88 - altFrac * 70; // From ground level (88) to orbit (18)

  // Calculate rocket orientation based on pitch and velocity
  let rocketRotation = state.pitch;
  if (state.velocity > 10 && state.altitude > 1000) {
    // During flight, orient based on velocity direction for more realistic visual
    // atan2(hVelocity, vVelocity) gives angle from vertical (positive upward)
    const velocityAngle = Math.atan2(state.hVelocity, state.vVelocity) * (180 / Math.PI);
    rocketRotation = velocityAngle;
  }

  const phaseLabel = PHASE_LABELS[state.phase];
  const phaseColor = PHASE_COLOR[state.phase];

  const showFlame = state.throttle > 0 && !state.failed;
  const showFairing = state.altitude < 80_000 && state.stage === 1;

  // Stars in background
  const stars = useMemo(() => {
    return Array.from({ length: 60 }, (_, i) => ({
      x: (i * 47 + 13) % 100,
      y: (i * 31 + 7) % 80,
      r: (i % 3) * 0.4 + 0.3,
    }));
  }, []);

  const atmosphereOpacity = Math.max(0, 1 - state.altitude / 80_000);
  const spaceOpacity = Math.min(1, state.altitude / 80_000);

  return (
    <div className="flex flex-col h-full bg-neutral-950 rounded-lg overflow-hidden border border-neutral-800">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-2 bg-neutral-900 border-b border-neutral-800">
        <span className="text-xs font-mono text-neutral-400 uppercase tracking-widest">Launch View</span>
        {isRunning && (
          <span className="text-xs font-mono text-orange-400 animate-pulse">● EXECUTING</span>
        )}
      </div>

      {/* Visualization */}
      <div className="relative flex-1 overflow-hidden">
        <svg viewBox="0 0 100 100" className="w-full h-full" preserveAspectRatio="xMidYMid meet">
          {/* Space background */}
          <defs>
            <linearGradient id="skyGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#020617" />
              <stop offset="60%" stopColor="#0a0f2e" />
              <stop offset="100%" stopColor="#1a2a4a" />
            </linearGradient>
            <radialGradient id="engineGlow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#ff8c00" stopOpacity="0.9" />
              <stop offset="50%" stopColor="#ff4500" stopOpacity="0.5" />
              <stop offset="100%" stopColor="#ff0000" stopOpacity="0" />
            </radialGradient>
          </defs>
          <rect width="100" height="100" fill="url(#skyGrad)" />

          {/* Stars */}
          {stars.map((star, i) => (
            <circle
              key={i}
              cx={star.x}
              cy={star.y}
              r={star.r}
              fill="white"
              opacity={spaceOpacity * 0.8 + 0.05}
            />
          ))}

          {/* Atmosphere layer */}
          <rect
            x="0" y="75" width="100" height="25"
            fill="#1e40af"
            opacity={atmosphereOpacity * 0.35}
          />
          <rect
            x="0" y="85" width="100" height="15"
            fill="#2563eb"
            opacity={atmosphereOpacity * 0.25}
          />

          {/* Ground */}
          <rect x="0" y="90" width="100" height="10" fill="#14532d" />
          <rect x="0" y="88" width="100" height="3" fill="#166534" />

          {/* Launch pad */}
          <rect x="46" y="85" width="8" height="5" fill="#374151" />
          <rect x="44" y="89" width="12" height="1.5" fill="#6b7280" />

          {/* Hold-down arms (shown until liftoff) */}
          {(state.phase === "pre_launch" || state.phase === "idle" || state.phase === "ignition") && (
            <g>
              <line x1="47" y1="85" x2="47" y2="88" stroke="#9ca3af" strokeWidth="0.8" />
              <line x1="53" y1="85" x2="53" y2="88" stroke="#9ca3af" strokeWidth="0.8" />
              <circle cx="47" cy="84" r="0.5" fill="#9ca3af" />
              <circle cx="53" cy="84" r="0.5" fill="#9ca3af" />
            </g>
          )}

          {/* Altitude grid lines */}
          {[25, 50, 75, 100].map(pct => {
            const y = 88 - (pct / 100) * 70;
            const alt = (pct / 100) * targetAlt;
            return (
              <g key={pct}>
                <line x1="0" y1={y} x2="100" y2={y} stroke="#374151" strokeWidth="0.3" strokeDasharray="2,3" />
                <text x="2" y={y - 0.8} fontSize="2.2" fill="#6b7280">{fmtAlt(alt)}</text>
              </g>
            );
          })}

          {/* Karman line (100km) */}
          {(() => {
            const y = 88 - (100_000 / targetAlt) * 70;
            return (
              <g>
                <line x1="0" y1={y} x2="100" y2={y} stroke="#3b82f6" strokeWidth="0.4" strokeDasharray="1,2" />
                <text x="2" y={y - 0.8} fontSize="2" fill="#3b82f6">Karman Line (100 km)</text>
              </g>
            );
          })()}

          {/* Target orbit line (200km) */}
          {(() => {
            const y = 88 - (200_000 / targetAlt) * 70;
            return (
              <g>
                <line x1="0" y1={y} x2="100" y2={y} stroke="#22c55e" strokeWidth="0.5" strokeDasharray="1.5,2" />
                <text x="2" y={y - 0.8} fontSize="2" fill="#22c55e">Target Orbit (200 km)</text>
              </g>
            );
          })()}

          {/* Current apoapsis line */}
          {state.apoapsis > 0 && state.apoapsis < 500_000 && state.apoapsis !== Infinity && (
            (() => {
              const y = 88 - Math.min(state.apoapsis / targetAlt, 1) * 70;
              return (
                <g>
                  <line x1="0" y1={y} x2="100" y2={y} stroke="#ff6b6b" strokeWidth="0.4" strokeDasharray="3,3" />
                  <text x="2" y={y - 0.8} fontSize="2" fill="#ff6b6b" fontWeight="bold">APOAPSIS</text>
                  <text x="2" y={y + 2.5} fontSize="1.5" fill="#ff6b6b">{fmtAlt(state.apoapsis)}</text>
                </g>
              );
            })()
          )}

          {/* Current periapsis line */}
          {state.periapsis > 0 && state.periapsis < 500_000 && (
            (() => {
              const y = 88 - Math.min(state.periapsis / targetAlt, 1) * 70;
              return (
                <g>
                  <line x1="0" y1={y} x2="100" y2={y} stroke="#4ecdc4" strokeWidth="0.4" strokeDasharray="3,3" />
                  <text x="2" y={y - 0.8} fontSize="2" fill="#4ecdc4" fontWeight="bold">PERIAPSIS</text>
                  <text x="2" y={y + 2.5} fontSize="1.5" fill="#4ecdc4">{fmtAlt(state.periapsis)}</text>
                </g>
              );
            })()
          )}

          {/* Rocket */}
          <g transform={`translate(50, ${rocketY}) rotate(${rocketRotation})`}>
            {/* Engine flame */}
            {showFlame && (
              <g>
                <ellipse
                  cx="0" cy="5"
                  rx={1.5 + state.throttle * 2}
                  ry={2 + state.throttle * 5}
                  fill="url(#engineGlow)"
                  opacity="0.85"
                />
                <ellipse
                  cx="0" cy="4.5"
                  rx={0.8 + state.throttle}
                  ry={1 + state.throttle * 3}
                  fill="#ffffff"
                  opacity="0.6"
                />
              </g>
            )}

            {/* Stage 2 (upper stage, always shown) */}
            {state.stage === 2 && (
              <g>
                {/* Payload fairing (if not yet deployed) */}
                {showFairing && (
                  <g>
                    <path d="M -1.8,-5 L 0,-11 L 1.8,-5 Z" fill="#6b7280" />
                    <path d="M 0,-11 L 1.8,-5 L 0,-5 Z" fill="#4b5563" />
                  </g>
                )}
                {/* Payload */}
                <rect x="-1.5" y={showFairing ? "-11" : "-8"} width="3" height="3" fill="#4b5563" rx="0.3" />
                {/* Upper stage body */}
                <rect x="-1.8" y={showFairing ? "-8" : "-5"} width="3.6" height={showFairing ? "8" : "5"} fill="#1e40af" rx="0.2" />
                {/* Engine nozzle */}
                <path d={`M -1,${showFairing ? "3" : "0"} L -1.8,${showFairing ? "5.5" : "2.5"} L 1.8,${showFairing ? "5.5" : "2.5"} L 1,${showFairing ? "3" : "0"} Z`} fill="#374151" />
              </g>
            )}

            {/* Stage 1 body (shown when on stage 1) */}
            {state.stage === 1 && (
              <g>
                {/* Fairing */}
                {showFairing && (
                  <g>
                    <path d="M -1.8,-5 L 0,-11 L 1.8,-5 Z" fill="#6b7280" />
                    <path d="M 0,-11 L 1.8,-5 L 0,-5 Z" fill="#4b5563" />
                  </g>
                )}

                {/* Payload section */}
                {!showFairing && (
                  <rect x="-1.5" y="-11" width="3" height="3" fill="#4b5563" rx="0.3" />
                )}

                {/* Stage 2 (still on top of stage 1) */}
                <rect x="-1.8" y="-8" width="3.6" height="3" fill="#1e40af" rx="0.2" />

                {/* Interstage */}
                <rect x="-2" y="-5" width="4" height="1" fill="#374151" />

                {/* Stage 1 body */}
                <rect x="-2" y="-4" width="4" height="8" fill="#1d4ed8" rx="0.3" />
                {/* Stripe detail */}
                <rect x="-2" y="-1" width="4" height="0.6" fill="#3b82f6" opacity="0.7" />

                {/* Engine section */}
                <rect x="-2.2" y="4" width="4.4" height="1.5" fill="#111827" rx="0.2" />

                {/* Engine nozzle (9 engines in cluster - simplified) */}
                <path d="M -2,5.5 L -2.5,8 L 2.5,8 L 2,5.5 Z" fill="#374151" />
                {[-1.5, -0.5, 0.5, 1.5].map((x, i) => (
                  <ellipse key={i} cx={x} cy="7.5" rx="0.4" ry="0.3" fill="#1f2937" />
                ))}
              </g>
            )}


          </g>

          {/* Orbit achieved ring */}
          {state.inOrbit && (
            <ellipse
              cx="50" cy={88 - (200_000 / targetAlt) * 70}
              rx="35" ry="3"
              fill="none"
              stroke="#22c55e"
              strokeWidth="0.8"
              opacity="0.7"
            />
          )}

          {/* Failed marker */}
          {state.failed && (
            <g transform={`translate(50, ${rocketY})`}>
              <text x="-5" y="0" fontSize="6" fill="#ef4444">💥</text>
            </g>
          )}
        </svg>

        {/* HUD overlay — bottom */}
        <div className="absolute bottom-0 left-0 right-0 bg-neutral-950/80 border-t border-neutral-800 px-3 py-2">
          <div className="grid grid-cols-4 gap-2 text-center">
            <div>
              <div className="text-xs text-neutral-500 uppercase tracking-wider">Altitude</div>
              <div className="text-sm font-mono font-bold text-cyan-400">{fmtAlt(state.altitude)}</div>
            </div>
            <div>
              <div className="text-xs text-neutral-500 uppercase tracking-wider">Velocity</div>
              <div className="text-sm font-mono font-bold text-yellow-400">{fmtVel(state.velocity)}</div>
            </div>
            <div>
              <div className="text-xs text-neutral-500 uppercase tracking-wider">Mission Time</div>
              <div className="text-sm font-mono font-bold text-orange-400">{fmtTime(state.missionTime)}</div>
            </div>
            <div>
              <div className="text-xs text-neutral-500 uppercase tracking-wider">Fuel</div>
              <div className="text-sm font-mono font-bold text-green-400">
                {(state.stage === 1 ? state.fuelStage1 : state.fuelStage2).toFixed(2)}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Phase banner */}
      <div className={`px-4 py-2 text-center border-t border-neutral-800 text-sm font-mono font-bold ${phaseColor}`}>
        {phaseLabel}
        {state.maxQ && <span className="ml-2 text-red-400 animate-pulse">[MAX-Q]</span>}
      </div>

      {/* Telemetry row */}
      <div className="grid grid-cols-4 gap-0 border-t border-neutral-800 text-center">
        <TelCard label="Throttle"  value={`${(state.throttle * 100).toFixed(0)}%`}  color="text-orange-300" />
        <TelCard label="Pitch"     value={`${state.pitch.toFixed(1)}°`}              color="text-blue-300" />
        <TelCard label="Apoapsis"  value={fmtAlt(state.apoapsis)}                    color="text-green-300" />
        <TelCard label="Periapsis" value={fmtAlt(state.periapsis)}                   color="text-cyan-300" />
      </div>
    </div>
  );
}

function TelCard({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <div className="py-2 border-r border-neutral-800 last:border-r-0">
      <div className="text-[10px] text-neutral-600 uppercase tracking-wider">{label}</div>
      <div className={`text-xs font-mono font-bold ${color}`}>{value}</div>
    </div>
  );
}
