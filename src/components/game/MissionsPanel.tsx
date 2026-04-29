"use client";

// ============================================================
// MISSIONS PANEL
// Shows the full mission list with objectives, hints, rewards
// ============================================================

import type { GameState } from "@/types/game";
import { MISSIONS } from "@/lib/progression";
import { UNLOCK_TREE } from "@/lib/progression";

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
  const completedCount = gameState.completedMissions.length;

  return (
    <div className="flex flex-col h-full bg-neutral-950 rounded-lg overflow-hidden border border-neutral-800">
      <div className="px-4 py-2 bg-neutral-900 border-b border-neutral-800 flex items-center justify-between shrink-0">
        <span className="text-xs font-mono text-neutral-400 uppercase tracking-widest">Missions</span>
        <span className="text-xs font-mono text-neutral-500">
          {completedCount}/{MISSIONS.length} Complete
        </span>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-2">
        {MISSIONS.map((mission, idx) => {
          const completed = gameState.completedMissions.includes(mission.id);
          const reqsMet = mission.requires.every(r => gameState.unlocks[r]?.unlocked);
          const isActive = !completed && reqsMet;
          const isLocked = !completed && !reqsMet;

          return (
            <div
              key={mission.id}
              className={`rounded border p-2.5 transition-all ${
                completed
                  ? "border-green-900/60 bg-green-950/20 opacity-70"
                  : isActive
                    ? "border-yellow-700/60 bg-yellow-950/20"
                    : "border-neutral-800 bg-neutral-900/30 opacity-40"
              }`}
            >
              {/* Mission number + name */}
              <div className="flex items-start gap-2">
                <span className={`text-xs font-mono font-bold shrink-0 mt-0.5 ${
                  completed ? "text-green-400" : isActive ? "text-yellow-400" : "text-neutral-600"
                }`}>
                  {completed ? "✓" : isLocked ? "🔒" : `${idx + 1}.`}
                </span>
                <div className="flex-1 min-w-0">
                  <div className={`text-xs font-mono font-bold ${
                    completed ? "text-green-400" : isActive ? "text-yellow-300" : "text-neutral-600"
                  }`}>
                    {mission.name}
                  </div>
                  <p className="text-[10px] text-neutral-500 mt-0.5 leading-relaxed">
                    {completed ? mission.description : mission.objective}
                  </p>
                  {/* Hint for active missions */}
                  {isActive && (
                    <p className="text-[10px] text-yellow-700/80 mt-1 italic">
                      💡 {mission.hint}
                    </p>
                  )}
                </div>
              </div>

              {/* Reward */}
              {!completed && (
                <div className="mt-1.5 flex flex-wrap items-center gap-2">
                  <span className="text-[9px] text-neutral-600 uppercase tracking-wider">Reward:</span>
                  {Object.entries(mission.reward).map(([res, amt]) => (
                    <span key={res} className={`text-[10px] font-mono ${isActive ? "text-neutral-300" : "text-neutral-600"}`}>
                      {RESOURCE_ICONS[res]} +{amt}
                    </span>
                  ))}
                </div>
              )}

              {/* Requires */}
              {isLocked && mission.requires.length > 0 && (
                <div className="mt-1.5 flex flex-wrap gap-1">
                  <span className="text-[9px] text-neutral-700">Needs:</span>
                  {mission.requires.map(r => (
                    <span key={r} className="text-[9px] font-mono bg-neutral-800 text-neutral-600 px-1 rounded">
                      {UNLOCK_TREE.find(n => n.id === r)?.name ?? r}
                    </span>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
