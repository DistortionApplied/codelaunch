"use client";

// ============================================================
// UPGRADE PANEL
// Unlock tree for sensors, controls, staging, guidance
// ============================================================

import type { GameState, UnlockNode } from "@/types/game";
import { UNLOCK_TREE } from "@/lib/progression";
import { canUnlock, purchaseUnlock } from "@/lib/progression";

interface Props {
  gameState: GameState;
  onUpdate: (next: GameState) => void;
}

const CATEGORY_LABELS: Record<UnlockNode["category"], string> = {
  sensors:  "Sensors",
  control:  "Control",
  staging:  "Staging",
  guidance: "Guidance",
  fuel:     "Fuel Systems",
};

const CATEGORY_COLORS: Record<UnlockNode["category"], string> = {
  sensors:  "text-cyan-400 border-cyan-800",
  control:  "text-orange-400 border-orange-800",
  staging:  "text-blue-400 border-blue-800",
  guidance: "text-purple-400 border-purple-800",
  fuel:     "text-green-400 border-green-800",
};

const CATEGORY_BG: Record<UnlockNode["category"], string> = {
  sensors:  "bg-cyan-950/20",
  control:  "bg-orange-950/20",
  staging:  "bg-blue-950/20",
  guidance: "bg-purple-950/20",
  fuel:     "bg-green-950/20",
};

const RESOURCE_ICONS: Record<string, string> = {
  titanium:    "🔩",
  fuel:        "⛽",
  electronics: "⚡",
  data:        "📡",
};

export function UpgradePanel({ gameState, onUpdate }: Props) {
  const categories = ["sensors", "control", "staging", "guidance", "fuel"] as const;

  return (
    <div className="flex flex-col h-full bg-neutral-950 rounded-lg overflow-hidden border border-neutral-800">
      {/* Header */}
      <div className="px-4 py-2 bg-neutral-900 border-b border-neutral-800 flex items-center justify-between">
        <span className="text-xs font-mono text-neutral-400 uppercase tracking-widest">Upgrades</span>
        <div className="flex gap-3">
          {Object.entries(gameState.resources).map(([key, val]) => (
            <span key={key} className="text-xs font-mono text-neutral-300">
              {RESOURCE_ICONS[key]} {val}
            </span>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-4">
        {categories.map(cat => {
          // Only show nodes that actually grant builtin functions (not cosmetic-only ones)
          const nodes = UNLOCK_TREE.filter(n => n.category === cat && (n.grantedBuiltins?.length ?? 0) > 0);
          const color = CATEGORY_COLORS[cat];
          const bg = CATEGORY_BG[cat];

          return (
            <div key={cat}>
              <div className={`text-xs font-mono font-bold uppercase tracking-wider mb-2 ${color}`}>
                {CATEGORY_LABELS[cat]}
              </div>
              <div className="space-y-2">
                {nodes.map(node => {
                  const state = gameState.unlocks[node.id];
                  const isUnlocked = state?.unlocked ?? false;
                  const canBuy = canUnlock(node.id, gameState);
                  const prereqsMet = node.requires.every(r => gameState.unlocks[r]?.unlocked);

                  return (
                    <div
                      key={node.id}
                      className={`
                        rounded border p-2.5 transition-all
                        ${isUnlocked
                          ? `${bg} border-neutral-700 opacity-60`
                          : canBuy
                            ? `${bg} ${color.split(" ")[1]} cursor-pointer hover:opacity-90 hover:brightness-110`
                            : "bg-neutral-900/30 border-neutral-800 opacity-40"
                        }
                      `}
                      onClick={() => {
                        if (canBuy) {
                          onUpdate(purchaseUnlock(node.id, gameState));
                        }
                      }}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-1.5">
                            {isUnlocked && <span className="text-green-400 text-xs">✓</span>}
                            {!prereqsMet && !isUnlocked && <span className="text-neutral-600 text-xs">🔒</span>}
                            <span className={`text-xs font-mono font-bold ${isUnlocked ? "text-neutral-400" : color.split(" ")[0]}`}>
                              {node.name}
                            </span>
                          </div>
                          <p className="text-[10px] text-neutral-500 mt-0.5 leading-relaxed">
                            {node.description}
                          </p>
                        </div>
                        {!isUnlocked && (
                          <div className="shrink-0 text-right">
                            {Object.entries(node.cost).map(([res, amt]) => (
                              <div key={res} className="text-[10px] font-mono whitespace-nowrap">
                                <span className={
                                  (gameState.resources[res as keyof typeof gameState.resources] ?? 0) >= (amt ?? 0)
                                    ? "text-neutral-300"
                                    : "text-red-400"
                                }>
                                  {RESOURCE_ICONS[res]} {amt}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Prereqs */}
                      {!isUnlocked && node.requires.length > 0 && (
                        <div className="mt-1.5 flex flex-wrap gap-1">
                          {node.requires.map(r => (
                            <span
                              key={r}
                              className={`text-[9px] font-mono px-1 rounded ${
                                gameState.unlocks[r]?.unlocked
                                  ? "bg-green-900/30 text-green-600"
                                  : "bg-red-900/20 text-red-600"
                              }`}
                            >
                              {UNLOCK_TREE.find(n => n.id === r)?.name ?? r}
                            </span>
                          ))}
                        </div>
                      )}

                      {canBuy && (
                        <div className="mt-1.5 text-[10px] text-neutral-500 text-center">
                          Click to unlock
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
