"use client";

// ============================================================
// MISSIONS PANEL
// Shows current mission objectives and completed missions
// ============================================================

import type { GameState } from "@/types/game";
import { MISSIONS } from "@/lib/progression";

interface Props {
  gameState: GameState;
}

const RESOURCE_ICONS: Record<string, string> = {
  titanium:    "🔩",
  fuel:        "⛽",
  electronics: "⚡",
  data:        "📡",
};

export function MissionsPanel({ gameState }: Props) {
  const availableMissions = MISSIONS.filter(m => {
    const reqsMet = m.requires.every(r => gameState.unlocks[r]?.unlocked);
    return reqsMet || gameState.completedMissions.includes(m.id);
  });

  const upcomingMissions = MISSIONS.filter(m => {
    const reqsMet = m.requires.every(r => gameState.unlocks[r]?.unlocked);
    return !reqsMet && !gameState.completedMissions.includes(m.id);
  }).slice(0, 3);

  return (
    <div className="flex flex-col h-full bg-neutral-950 rounded-lg overflow-hidden border border-neutral-800">
      <div className="px-4 py-2 bg-neutral-900 border-b border-neutral-800 flex items-center justify-between">
        <span className="text-xs font-mono text-neutral-400 uppercase tracking-widest">Missions</span>
        <span className="text-xs font-mono text-neutral-500">
          {gameState.completedMissions.length}/{MISSIONS.length} Complete
        </span>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-2">
        {/* Active / completed missions */}
        {availableMissions.map(mission => {
          const completed = gameState.completedMissions.includes(mission.id);

          return (
            <div
              key={mission.id}
              className={`rounded border p-2.5 ${
                completed
                  ? "border-green-900 bg-green-950/20"
                  : "border-yellow-900 bg-yellow-950/10"
              }`}
            >
              <div className="flex items-start gap-2">
                <span className={`text-sm mt-0.5 ${completed ? "text-green-400" : "text-yellow-400"}`}>
                  {completed ? "✓" : "◎"}
                </span>
                <div className="flex-1 min-w-0">
                  <div className={`text-xs font-mono font-bold ${completed ? "text-green-400" : "text-yellow-300"}`}>
                    {mission.name}
                  </div>
                  <p className="text-[10px] text-neutral-500 mt-0.5 leading-relaxed">
                    {completed ? mission.description : mission.objective}
                  </p>
                </div>
              </div>

              {!completed && (
                <div className="mt-1.5 flex flex-wrap gap-1 items-center">
                  <span className="text-[9px] text-neutral-600 mr-1">Reward:</span>
                  {Object.entries(mission.reward).map(([res, amt]) => (
                    <span key={res} className="text-[9px] font-mono text-neutral-400">
                      {RESOURCE_ICONS[res]} +{amt}
                    </span>
                  ))}
                </div>
              )}
            </div>
          );
        })}

        {/* Locked upcoming missions */}
        {upcomingMissions.length > 0 && (
          <div>
            <div className="text-[10px] text-neutral-700 uppercase tracking-wider mt-2 mb-1">
              Upcoming (locked)
            </div>
            {upcomingMissions.map(mission => (
              <div key={mission.id} className="rounded border border-neutral-800 bg-neutral-900/30 p-2 mb-2 opacity-50">
                <div className="flex items-center gap-2">
                  <span className="text-neutral-600 text-xs">🔒</span>
                  <span className="text-xs font-mono text-neutral-600">{mission.name}</span>
                </div>
                <p className="text-[9px] text-neutral-700 mt-0.5 ml-4">{mission.description}</p>
                <div className="mt-1 ml-4 flex flex-wrap gap-1">
                  {mission.requires.map(r => (
                    <span key={r} className="text-[9px] font-mono bg-neutral-800 text-neutral-600 px-1 rounded">
                      Requires: {r.replace(/_/g, " ")}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}

        {availableMissions.length === 0 && (
          <div className="text-center text-neutral-700 text-xs py-4">
            Unlock some upgrades to reveal missions!
          </div>
        )}
      </div>
    </div>
  );
}
