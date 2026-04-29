"use client";

// ============================================================
// EVENT LOG
// Mission events, warnings, and telemetry log
// ============================================================

import { useEffect, useRef } from "react";
import type { LaunchEvent } from "@/types/game";

interface Props {
  events: LaunchEvent[];
  output: string[];
  errors: string[];
}

function fmtTime(s: number): string {
  const mins = Math.floor(s / 60);
  const secs = Math.floor(s % 60);
  return `T+${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

const EVENT_COLORS = {
  info:    "text-neutral-300",
  warning: "text-yellow-400",
  success: "text-green-400",
  error:   "text-red-400",
} as const;

const EVENT_ICONS = {
  info:    "▸",
  warning: "⚠",
  success: "✓",
  error:   "✗",
} as const;

export function EventLog({ events, output, errors }: Props) {
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [events, output, errors]);

  return (
    <div className="flex flex-col h-full bg-neutral-950 rounded-lg overflow-hidden border border-neutral-800">
      <div className="px-4 py-2 bg-neutral-900 border-b border-neutral-800">
        <span className="text-xs font-mono text-neutral-400 uppercase tracking-widest">Mission Log</span>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-0.5 font-mono text-xs">
        {/* Script output */}
        {output.map((line, i) => (
          <div key={`out-${i}`} className="flex gap-2 text-cyan-300">
            <span className="text-neutral-600 shrink-0">OUT</span>
            <span>{line}</span>
          </div>
        ))}

        {/* Script errors */}
        {errors.map((err, i) => (
          <div key={`err-${i}`} className="flex gap-2 text-red-400 bg-red-950/20 rounded px-1 py-0.5">
            <span className="text-red-600 shrink-0">ERR</span>
            <span>{err}</span>
          </div>
        ))}

        {/* Mission events */}
        {events.map((ev, i) => (
          <div key={`ev-${i}`} className={`flex gap-2 ${EVENT_COLORS[ev.type]}`}>
            <span className="text-neutral-600 shrink-0">{fmtTime(ev.time)}</span>
            <span className="shrink-0">{EVENT_ICONS[ev.type]}</span>
            <span>{ev.message}</span>
          </div>
        ))}

        {output.length === 0 && errors.length === 0 && events.length === 0 && (
          <div className="text-neutral-700 text-center py-4">
            Run your script to see mission logs here.
          </div>
        )}

        <div ref={bottomRef} />
      </div>
    </div>
  );
}
