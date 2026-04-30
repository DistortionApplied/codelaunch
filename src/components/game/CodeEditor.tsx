"use client";

// ============================================================
// CODE EDITOR
// Architecture:
//   - One scroll container (overflow: auto, both axes)
//   - Line numbers column is position:sticky left:0 so it
//     never scrolls horizontally but scrolls vertically with text
//   - Textarea has overflow:hidden and expands to content size
//     so the parent container drives all scrolling
//   - Vertical scroll sync: textarea and line numbers are in the
//     same scroll container so they move together automatically
// ============================================================

import { useRef, useCallback } from "react";

interface Props {
  value: string;
  onChange: (code: string) => void;
  disabled?: boolean;
  unlockedFunctions: string[];
  highlightedLine?: number;
}

const LINE_HEIGHT = 21;   // px — matches font-size 13px with tight leading
const PAD_TOP     = 12;   // px vertical padding inside editor
const PAD_SIDE    = 14;   // px horizontal padding inside textarea
const GUTTER_W    = 44;   // px width of line number column
const FONT        = '"Geist Mono", "Fira Mono", "Cascadia Code", Consolas, monospace';
const FONT_SIZE   = 13;   // px

export function CodeEditor({ value, onChange, disabled, unlockedFunctions, highlightedLine }: Props) {
  const textareaRef  = useRef<HTMLTextAreaElement>(null);
  const gutterRef    = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const lines     = value.split("\n");
  const lineCount = lines.length;

  // Sync gutter scroll to match the container's scrollTop
  const onScroll = useCallback(() => {
    if (gutterRef.current && containerRef.current) {
      gutterRef.current.scrollTop = containerRef.current.scrollTop;
    }
  }, []);

  // Tab / Shift+Tab / Enter smart indent
  const handleKeyDown = useCallback((e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    const ta = textareaRef.current;
    if (!ta) return;

    if (e.key === "Tab") {
      e.preventDefault();
      const { selectionStart: s, selectionEnd: end } = ta;
      if (!e.shiftKey) {
        const next = value.slice(0, s) + "    " + value.slice(end);
        onChange(next);
        requestAnimationFrame(() => { ta.selectionStart = ta.selectionEnd = s + 4; });
      } else {
        const lineStart = value.lastIndexOf("\n", s - 1) + 1;
        const spaces = value.slice(lineStart).match(/^ {1,4}/)?.[0]?.length ?? 0;
        if (spaces) {
          onChange(value.slice(0, lineStart) + value.slice(lineStart + spaces));
          requestAnimationFrame(() => { ta.selectionStart = ta.selectionEnd = Math.max(lineStart, s - spaces); });
        }
      }
      return;
    }

    if (e.key === "Enter") {
      e.preventDefault();
      const { selectionStart: s, selectionEnd: end } = ta;
      const lineStart  = value.lastIndexOf("\n", s - 1) + 1;
      const currentLine = value.slice(lineStart, s);
      const indent     = currentLine.match(/^(\s*)/)?.[1] ?? "";
      const extra      = currentLine.trimEnd().endsWith(":") ? "    " : "";
      const ins        = "\n" + indent + extra;
      onChange(value.slice(0, s) + ins + value.slice(end));
      requestAnimationFrame(() => { ta.selectionStart = ta.selectionEnd = s + ins.length; });
    }
  }, [value, onChange]);

  // Content height in px so the scroll container knows how tall to be
  const contentH = lineCount * LINE_HEIGHT + PAD_TOP * 2;

  // Longest line character count — drives min-width so horizontal scroll works
  const longestLine = Math.max(...lines.map(l => l.length));
  // Approximate: each char ~0.6× font-size wide in a monospace font
  const contentW = Math.max(400, longestLine * FONT_SIZE * 0.62 + PAD_SIDE * 2 + GUTTER_W);

  return (
    <div className="flex flex-col h-full bg-neutral-950 border border-neutral-800 rounded-lg overflow-hidden">

      {/* ── Toolbar ──────────────────────────────────────────── */}
      <div className="shrink-0 flex items-center gap-2 px-3 py-2 bg-neutral-900 border-b border-neutral-800">
        <span className="text-[11px] font-mono text-neutral-500 uppercase tracking-widest shrink-0">
          Script Editor
        </span>
        <div className="flex-1 flex flex-wrap gap-1 justify-end overflow-hidden">
          {unlockedFunctions.slice(0, 6).map(fn => (
            <span key={fn} className="text-[9px] font-mono text-cyan-700 bg-cyan-950/40 px-1.5 py-0.5 rounded shrink-0">
              {fn}()
            </span>
          ))}
          {unlockedFunctions.length > 6 && (
            <span className="text-[9px] font-mono text-neutral-600 shrink-0">
              +{unlockedFunctions.length - 6}
            </span>
          )}
        </div>
      </div>

      {/* ── Editor body ──────────────────────────────────────── */}
      {/*
        One scroll container handles both axes.
        Inside: gutter (sticky-left) + textarea side by side.
      */}
      <div
        ref={containerRef}
        onScroll={onScroll}
        className="flex-1 overflow-auto relative"
        style={{ cursor: "text" }}
        onClick={() => textareaRef.current?.focus()}
      >
        {/*
          Inner wrapper is exactly as wide and tall as the content.
          This is what sets the scroll range.
        */}
        <div style={{ minWidth: contentW, minHeight: contentH, position: "relative" }}>

          {/* Gutter — sticky to the left edge */}
          <div
            ref={gutterRef}
            aria-hidden="true"
            style={{
              position:   "sticky",
              left:       0,
              top:        0,
              width:      GUTTER_W,
              minHeight:  contentH,
              background: "#171717",    // neutral-900
              borderRight:"1px solid #262626", // neutral-800
              zIndex:     10,
              float:      "left",       // stays left of textarea
              userSelect: "none",
              pointerEvents: "none",
              fontFamily: FONT,
              fontSize:   FONT_SIZE,
              lineHeight: `${LINE_HEIGHT}px`,
              paddingTop: PAD_TOP,
            }}
          >
            {lines.map((_, i) => (
              <div
                key={i}
                style={{
                  height:      LINE_HEIGHT,
                  lineHeight:  `${LINE_HEIGHT}px`,
                  paddingRight: 8,
                  textAlign:   "right",
                  color:       highlightedLine && i + 1 === highlightedLine ? "#f59e0b" : "#525252",  // orange-400 if highlighted
                }}
              >
                {i + 1}
              </div>
            ))}
          </div>

          {/* Textarea — sits to the right of the gutter */}
          <textarea
            ref={textareaRef}
            value={value}
            onChange={e => onChange(e.target.value)}
            onKeyDown={handleKeyDown}
            disabled={disabled}
            spellCheck={false}
            autoCorrect="off"
            autoCapitalize="off"
            style={{
              display:    "block",
              marginLeft: GUTTER_W,
              width:      `calc(100% - ${GUTTER_W}px)`,
              minWidth:   contentW - GUTTER_W,
              minHeight:  contentH,
              padding:    `${PAD_TOP}px ${PAD_SIDE}px`,
              fontFamily: FONT,
              fontSize:   FONT_SIZE,
              lineHeight: `${LINE_HEIGHT}px`,
              background: "transparent",
              color:      "#e5e5e5",       // neutral-200
              caretColor: "#fb923c",       // orange-400
              outline:    "none",
              resize:     "none",
              border:     "none",
              whiteSpace: "pre",
              overflowWrap: "normal",
              overflow:   "hidden",         // container scrolls, not textarea
              tabSize:    4,
              opacity:    disabled ? 0.5 : 1,
              cursor:     disabled ? "not-allowed" : "text",
            }}
            placeholder="# Write your launch script here..."
          />
        </div>
      </div>

      {/* ── Functions footer ──────────────────────────────────── */}
      <div className="shrink-0 border-t border-neutral-800 bg-neutral-900/60 px-3 py-1.5">
        <p className="text-[10px] font-mono text-neutral-600 whitespace-nowrap overflow-hidden text-ellipsis">
          <span className="text-neutral-500">Available: </span>
          {[
            "print()", "str()", "int()", "float()", "len()", "range()",
            "abs()", "min()", "max()", "round()",
            ...unlockedFunctions.map(f => f + "()"),
          ].join("  ·  ")}
        </p>
      </div>
    </div>
  );
}
