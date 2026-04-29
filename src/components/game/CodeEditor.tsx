"use client";

// ============================================================
// CODE EDITOR
// Textarea-based code editor with line numbers and syntax hints
// ============================================================

import { useRef, useCallback, useEffect } from "react";

interface Props {
  value: string;
  onChange: (code: string) => void;
  disabled?: boolean;
  unlockedFunctions: string[];
}

export function CodeEditor({ value, onChange, disabled, unlockedFunctions }: Props) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const lineNumbersRef = useRef<HTMLDivElement>(null);

  // Sync line numbers scroll with textarea
  const syncScroll = useCallback(() => {
    if (textareaRef.current && lineNumbersRef.current) {
      lineNumbersRef.current.scrollTop = textareaRef.current.scrollTop;
    }
  }, []);

  // Handle Tab key → insert 4 spaces
  const handleKeyDown = useCallback((e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Tab") {
      e.preventDefault();
      const ta = textareaRef.current;
      if (!ta) return;
      const start = ta.selectionStart;
      const end = ta.selectionEnd;
      const newVal = value.slice(0, start) + "    " + value.slice(end);
      onChange(newVal);
      requestAnimationFrame(() => {
        ta.selectionStart = ta.selectionEnd = start + 4;
      });
    }
  }, [value, onChange]);

  const lines = value.split("\n");
  const lineCount = lines.length;

  // Auto-resize to content
  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
      textareaRef.current.style.height = textareaRef.current.scrollHeight + "px";
    }
  }, [value]);

  return (
    <div className="flex flex-col h-full bg-neutral-950 rounded-lg overflow-hidden border border-neutral-800">
      {/* Toolbar */}
      <div className="px-4 py-2 bg-neutral-900 border-b border-neutral-800 flex items-center justify-between">
        <span className="text-xs font-mono text-neutral-400 uppercase tracking-widest">Script Editor</span>
        <div className="flex gap-1">
          {unlockedFunctions.slice(0, 6).map(fn => (
            <span key={fn} className="text-[9px] font-mono text-cyan-700 bg-cyan-950/30 px-1.5 py-0.5 rounded">
              {fn}()
            </span>
          ))}
          {unlockedFunctions.length > 6 && (
            <span className="text-[9px] font-mono text-neutral-600">+{unlockedFunctions.length - 6} more</span>
          )}
        </div>
      </div>

      {/* Editor body */}
      <div className="flex-1 overflow-auto flex font-mono text-sm">
        {/* Line numbers */}
        <div
          ref={lineNumbersRef}
          className="select-none bg-neutral-900 border-r border-neutral-800 text-neutral-600 text-right px-3 py-4 overflow-hidden leading-6"
          style={{ minWidth: "3rem", userSelect: "none" }}
        >
          {Array.from({ length: lineCount }, (_, i) => (
            <div key={i} className="text-xs leading-6">
              {i + 1}
            </div>
          ))}
        </div>

        {/* Textarea */}
        <div className="flex-1 overflow-auto">
          <textarea
            ref={textareaRef}
            value={value}
            onChange={e => onChange(e.target.value)}
            onKeyDown={handleKeyDown}
            onScroll={syncScroll}
            disabled={disabled}
            spellCheck={false}
            className={`
              w-full min-h-full bg-neutral-950 text-neutral-200
              text-sm leading-6 font-mono
              py-4 px-4
              resize-none outline-none
              caret-orange-400
              ${disabled ? "opacity-50 cursor-not-allowed" : ""}
            `}
            style={{ minHeight: "100%", tabSize: 4 }}
            placeholder="# Write your launch script here..."
          />
        </div>
      </div>

      {/* Function reference */}
      <div className="border-t border-neutral-800 bg-neutral-900/50 px-3 py-2">
        <div className="text-[10px] text-neutral-600 font-mono">
          <span className="text-neutral-500">Available: </span>
          {["print(msg)", "str(x)", "int(x)", "len(x)", "range(n)", "abs(x)", "min(a,b)", "max(a,b)", "round(x)", ...unlockedFunctions.map(f => f + "()")].join("  ·  ")}
        </div>
      </div>
    </div>
  );
}
