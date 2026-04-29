// ============================================================
// ROCKET SCRIPT — Lexer
// Tokenises a Python-like scripting language
// ============================================================

export type TokenKind =
  | "NUMBER" | "STRING" | "BOOL" | "NULL" | "IDENTIFIER"
  | "PLUS" | "MINUS" | "STAR" | "SLASH" | "PERCENT" | "POWER"
  | "EQ" | "NEQ" | "LT" | "GT" | "LTE" | "GTE"
  | "AND" | "OR" | "NOT"
  | "ASSIGN" | "PLUS_ASSIGN" | "MINUS_ASSIGN"
  | "LPAREN" | "RPAREN" | "LBRACKET" | "RBRACKET" | "LBRACE" | "RBRACE"
  | "COMMA" | "COLON" | "DOT"
  | "NEWLINE" | "INDENT" | "DEDENT" | "EOF"
  | "IF" | "ELIF" | "ELSE" | "WHILE" | "FOR" | "IN"
  | "DEF" | "RETURN" | "BREAK" | "CONTINUE"
  | "PASS";

export interface Token {
  kind: TokenKind;
  value: string;
  line: number;
}

const KEYWORDS: Record<string, TokenKind> = {
  if: "IF", elif: "ELIF", else: "ELSE",
  while: "WHILE", for: "FOR", in: "IN",
  def: "DEF", return: "RETURN",
  break: "BREAK", continue: "CONTINUE",
  pass: "PASS",
  True: "BOOL", False: "BOOL",
  None: "NULL",
  and: "AND", or: "OR", not: "NOT",
};

export function lex(source: string): Token[] {
  const tokens: Token[] = [];
  const lines = source.split("\n");
  const indentStack: number[] = [0];

  for (let lineNum = 0; lineNum < lines.length; lineNum++) {
    const raw = lines[lineNum];
    const stripped = raw.trimEnd();

    // Skip blank lines and pure comment lines
    const contentPart = stripped.trimStart();
    if (contentPart === "" || contentPart.startsWith("#")) continue;

    // Calculate indent
    let indent = 0;
    for (const ch of stripped) {
      if (ch === " ") indent++;
      else if (ch === "\t") indent += 4;
      else break;
    }

    const curIndent = indentStack[indentStack.length - 1];
    if (indent > curIndent) {
      indentStack.push(indent);
      tokens.push({ kind: "INDENT", value: "", line: lineNum + 1 });
    } else {
      while (indentStack.length > 1 && indentStack[indentStack.length - 1] > indent) {
        indentStack.pop();
        tokens.push({ kind: "DEDENT", value: "", line: lineNum + 1 });
      }
    }

    // Lex the line itself
    let pos = indent;
    while (pos < stripped.length) {
      const ch = stripped[pos];

      // Skip whitespace within a line
      if (ch === " " || ch === "\t") { pos++; continue; }

      // Comment
      if (ch === "#") break;

      // Number
      if (/[0-9]/.test(ch) || (ch === "." && /[0-9]/.test(stripped[pos + 1] ?? ""))) {
        let num = "";
        while (pos < stripped.length && /[0-9.]/.test(stripped[pos])) {
          num += stripped[pos++];
        }
        tokens.push({ kind: "NUMBER", value: num, line: lineNum + 1 });
        continue;
      }

      // String (single or double quote)
      if (ch === '"' || ch === "'") {
        const quote = ch;
        let str = "";
        pos++;
        while (pos < stripped.length && stripped[pos] !== quote) {
          if (stripped[pos] === "\\" && pos + 1 < stripped.length) {
            const esc = stripped[pos + 1];
            if (esc === "n") { str += "\n"; pos += 2; }
            else if (esc === "t") { str += "\t"; pos += 2; }
            else { str += stripped[pos + 1]; pos += 2; }
          } else {
            str += stripped[pos++];
          }
        }
        pos++; // closing quote
        tokens.push({ kind: "STRING", value: str, line: lineNum + 1 });
        continue;
      }

      // Identifier / keyword
      if (/[a-zA-Z_]/.test(ch)) {
        let word = "";
        while (pos < stripped.length && /[a-zA-Z0-9_]/.test(stripped[pos])) {
          word += stripped[pos++];
        }
        const kwKind = KEYWORDS[word];
        if (kwKind) {
          tokens.push({ kind: kwKind, value: word, line: lineNum + 1 });
        } else {
          tokens.push({ kind: "IDENTIFIER", value: word, line: lineNum + 1 });
        }
        continue;
      }

      // Two-char operators
      const two = stripped.slice(pos, pos + 2);
      if (two === "**") { tokens.push({ kind: "POWER", value: "**", line: lineNum + 1 }); pos += 2; continue; }
      if (two === "==") { tokens.push({ kind: "EQ", value: "==", line: lineNum + 1 }); pos += 2; continue; }
      if (two === "!=") { tokens.push({ kind: "NEQ", value: "!=", line: lineNum + 1 }); pos += 2; continue; }
      if (two === "<=") { tokens.push({ kind: "LTE", value: "<=", line: lineNum + 1 }); pos += 2; continue; }
      if (two === ">=") { tokens.push({ kind: "GTE", value: ">=", line: lineNum + 1 }); pos += 2; continue; }
      if (two === "+=") { tokens.push({ kind: "PLUS_ASSIGN", value: "+=", line: lineNum + 1 }); pos += 2; continue; }
      if (two === "-=") { tokens.push({ kind: "MINUS_ASSIGN", value: "-=", line: lineNum + 1 }); pos += 2; continue; }

      // Single-char operators
      const singleMap: Record<string, TokenKind> = {
        "+": "PLUS", "-": "MINUS", "*": "STAR", "/": "SLASH", "%": "PERCENT",
        "<": "LT", ">": "GT", "=": "ASSIGN",
        "(": "LPAREN", ")": "RPAREN",
        "[": "LBRACKET", "]": "RBRACKET",
        "{": "LBRACE", "}": "RBRACE",
        ",": "COMMA", ":": "COLON", ".": "DOT",
      };
      if (singleMap[ch]) {
        tokens.push({ kind: singleMap[ch], value: ch, line: lineNum + 1 });
        pos++;
        continue;
      }

      // Unknown — skip
      pos++;
    }

    tokens.push({ kind: "NEWLINE", value: "\n", line: lineNum + 1 });
  }

  // Close any remaining indents
  while (indentStack.length > 1) {
    indentStack.pop();
    tokens.push({ kind: "DEDENT", value: "", line: lines.length });
  }

  tokens.push({ kind: "EOF", value: "", line: lines.length });
  return tokens;
}
