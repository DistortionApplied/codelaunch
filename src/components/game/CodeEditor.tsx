"use client";

// ============================================================
// CODE EDITOR
// Textarea-based editor with synced line numbers.
// Single scroll region — no double scrollbar.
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
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  // Keep line numbers in sync with the scroll container
  const syncScroll = useCallback(() => {
    if (scrollContainerRef.current && lineNumbersRef.current) {
      lineNumbersRef.current.scrollTop = scrollContainerRef.current.scrollTop;
    }
  }, []);

  // Tab → 4 spaces, also handle Shift+Tab to dedent
  const handleKeyDown = useCallback((e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Tab") {
      e.preventDefault();
      const ta = textareaRef.current;
      if (!ta) return;
      const start = ta.selectionStart;
      const end = ta.selectionEnd;

      if (!e.shiftKey) {
        // Indent: insert 4 spaces at cursor
        const newVal = value.slice(0, start) + "    " + value.slice(end);
        onChange(newVal);
        requestAnimationFrame(() => {
          ta.selectionStart = ta.selectionEnd = start + 4;
        });
      } else {
        // Dedent: remove up to 4 leading spaces from current line
        const lineStart = value.lastIndexOf("\n", start - 1) + 1;
        const lineContent = value.slice(lineStart);
        const spaces = lineContent.match(/^ {1,4}/)?.[0]?.length ?? 0;
        if (spaces > 0) {
          const newVal = value.slice(0, lineStart) + value.slice(lineStart + spaces);
          onChange(newVal);
          requestAnimationFrame(() => {
            ta.selectionStart = ta.selectionEnd = Math.max(lineStart, start - spaces);
          });
        }
      }
    }

    // Enter → auto-indent to match current line's indentation
    if (e.key === "Enter") {
      e.preventDefault();
      const ta = textareaRef.current;
      if (!ta) return;
      const start = ta.selectionStart;
      const lineStart = value.lastIndexOf("\n", start - 1) + 1;
      const currentLine = value.slice(lineStart, start);
      const indent = currentLine.match(/^(\s*)/)?.[1] ?? "";
      // Add extra indent after lines ending with ':'
      const extraIndent = currentLine.trimEnd().endsWith(":") ? "    " : "";
      const insertion = "\n" + indent + extraIndent;
      const newVal = value.slice(0, start) + insertion + value.slice(ta.selectionEnd);
      onChange(newVal);
      requestAnimationFrame(() => {
        ta.selectionStart = ta.selectionEnd = start + insertion.length;
      });
    }
  }, [value, onChange]);

  const lineCount = value.split("\n").length;

  // The textarea and line numbers must use the same line-height.
  // We use 24px (leading-6) throughout.
  const LINE_HEIGHT = 24;
  const PADDING_TOP = 16; // py-4 = 16px top

  return (
    <div className="flex flex-col h-full bg-neutral-950 rounded-lg overflow-hidden border border-neutral-800">
      {/* Toolbar */}
      <div className="flex items-center justify-between px-4 py-2 bg-neutral-900 border-b border-neutral-800 shrink-0">
        <span className="text-xs font-mono text-neutral-400 uppercase tracking-widest">Script Editor</span>
        <div className="flex flex-wrap gap-1 justify-end">
          {unlockedFunctions.slice(0, 5).map(fn => (
            <span key={fn} className="text-[9px] font-mono text-cyan-700 bg-cyan-950/30 px-1.5 py-0.5 rounded">
              {fn}()
            </span>
          ))}
          {unlockedFunctions.length > 5 && (
            <span className="text-[9px] font-mono text-neutral-600">+{unlockedFunctions.length - 5} more</span>
          )}
        </div>
      </div>

      {/* Editor body — single scroll container */}
      <div
        ref={scrollContainerRef}
        onScroll={syncScroll}
        className="flex-1 overflow-auto flex"
        style={{ fontFamily: "var(--font-geist-mono), monospace", fontSize: "13px", lineHeight: `${LINE_HEIGHT}px` }}
      >
        {/* Line numbers — overflow hidden, scrolled by JS */}
        <div
          ref={lineNumbersRef}
          className="select-none shrink-0 bg-neutral-900 border-r border-neutral-800 text-neutral-600 text-right overflow-hidden pointer-events-none"
          style={{ width: "3rem", paddingTop: PADDING_TOP, paddingBottom: 16 }}
          aria-hidden="true"
        >
          {Array.from({ length: lineCount }, (_, i) => (
            <div key={i} style={{ height: LINE_HEIGHT, paddingRight: 12 }}>
              {i + 1}
            </div>
          ))}
        </div>

        {/* Textarea — grows to fill available width, height matches content */}
        <textarea
          ref={textareaRef}
          value={value}
          onChange={e => onChange(e.target.value)}
          onKeyDown={handleKeyDown}
          disabled={disabled}
          spellCheck={false}
          autoCorrect="off"
          autoCapitalize="off"
          className={`flex-1 min-w-0 bg-neutral-950 text-neutral-200 outline-none resize-none caret-orange-400 ${
            disabled ? "opacity-50 cursor-not-allowed" : ""
          }`}
          style={{
            padding: `${PADDING_TOP}px 16px 16px 16px`,
            lineHeight: `${LINE_HEIGHT}px`,
            // Height is driven by content so the scroll container scrolls, not the textarea
            minHeight: `${lineCount * LINE_HEIGHT + PADDING_TOP + 16}px`,
            tabSize: 4,
            whiteSpace: "pre",
            overflowWrap: "normal",
            overflow: "hidden", // textarea itself never scrolls — parent does
          }}
          placeholder="# Write your launch script here..."
        />
      </div>

      {/* Available functions footer */}
      <div className="shrink-0 border-t border-neutral-800 bg-neutral-900/50 px-3 py-2 overflow-hidden">
        <div className="text-[10px] text-neutral-600 font-mono whitespace-nowrap overflow-hidden text-ellipsis">
          <span className="text-neutral-500">Available: </span>
          {[
            "print(msg)", "str(x)", "int(x)", "len(x)", "range(n)",
            "abs(x)", "min(a,b)", "max(a,b)", "round(x)",
            ...unlockedFunctions.map(f => f + "()"),
          ].join("  ·  ")}
        </div>
      </div>
    </div>
  );
}
