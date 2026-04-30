// ============================================================
// ROCKET SCRIPT — Parser
// Produces an AST from the token stream
// ============================================================

import type { Token, TokenKind } from "./lexer";
import type {
  ASTNode, AssignNode, FunctionDefNode, FunctionCallNode, ReturnNode,
  IfNode, WhileNode, ForNode, BinaryOpNode, UnaryOpNode,
  NumberNode, StringNode, BoolNode, NullNode, IdentifierNode,
  ListNode, IndexNode, BreakNode, ContinueNode, ExpressionStatementNode,
} from "@/types/game";

export class ParseError extends Error {
  constructor(message: string, public line: number) {
    super(`Line ${line}: ${message}`);
  }
}

export class Parser {
  private pos = 0;

  constructor(private tokens: Token[]) {}

  private peek(): Token { return this.tokens[this.pos]; }
  private peekKind(): TokenKind { return this.tokens[this.pos].kind; }
  private advance(): Token { return this.tokens[this.pos++]; }

  private expect(kind: TokenKind): Token {
    const t = this.peek();
    if (t.kind !== kind) {
      throw new ParseError(`Expected ${kind} but got ${t.kind} ('${t.value}')`, t.line);
    }
    return this.advance();
  }

  private match(...kinds: TokenKind[]): boolean {
    return kinds.includes(this.peekKind());
  }

  private skipNewlines() {
    while (this.match("NEWLINE")) this.advance();
  }

  // ─── Public entry ───────────────────────────────────────────

  parse(): ASTNode[] {
    const body: ASTNode[] = [];
    this.skipNewlines();
    while (!this.match("EOF")) {
      body.push(this.parseStatement());
      this.skipNewlines();
    }
    return body;
  }

  // ─── Statements ─────────────────────────────────────────────

  private parseStatement(): ASTNode {
    const t = this.peek();

    if (t.kind === "DEF") return this.parseFunctionDef();
    if (t.kind === "IF") return this.parseIf();
    if (t.kind === "WHILE") return this.parseWhile();
    if (t.kind === "FOR") return this.parseFor();
    if (t.kind === "RETURN") return this.parseReturn();
    if (t.kind === "BREAK") { const tok = this.advance(); this.skipNewlines(); return { kind: "break", line: tok.line } as BreakNode; }
    if (t.kind === "CONTINUE") { const tok = this.advance(); this.skipNewlines(); return { kind: "continue", line: tok.line } as ContinueNode; }
    if (t.kind === "PASS") { this.advance(); this.skipNewlines(); return { kind: "null", line: t.line } as NullNode; }

    // Assignment or expression statement
    return this.parseExpressionStatement();
  }

  private parseExpressionStatement(): ASTNode {
    const expr = this.parseExpression();

    // Check for assignment
    if (this.match("ASSIGN") || this.match("PLUS_ASSIGN") || this.match("MINUS_ASSIGN")) {
      const opTok = this.advance();
      const value = this.parseExpression();
      this.skipNewlines();

      // Determine the target name
      let name: string;
      if (expr.kind === "identifier") {
        name = (expr as IdentifierNode).name;
      } else {
        throw new ParseError("Invalid assignment target", opTok.line);
      }

      if (opTok.kind === "PLUS_ASSIGN") {
        const rhs: BinaryOpNode = { kind: "binop", op: "+", left: { kind: "identifier", name, line: opTok.line } as IdentifierNode, right: value, line: opTok.line };
        return { kind: "assign", name, value: rhs, line: opTok.line } as AssignNode;
      } else if (opTok.kind === "MINUS_ASSIGN") {
        const rhs: BinaryOpNode = { kind: "binop", op: "-", left: { kind: "identifier", name, line: opTok.line } as IdentifierNode, right: value, line: opTok.line };
        return { kind: "assign", name, value: rhs, line: opTok.line } as AssignNode;
      }
      return { kind: "assign", name, value, line: opTok.line } as AssignNode;
    }

    this.skipNewlines();
    return { kind: "exprstmt", expr, line: expr.line } as ExpressionStatementNode;
  }

  private parseFunctionDef(): FunctionDefNode {
    const defTok = this.expect("DEF");
    const name = this.expect("IDENTIFIER").value;
    this.expect("LPAREN");
    const params: string[] = [];
    while (!this.match("RPAREN")) {
      params.push(this.expect("IDENTIFIER").value);
      if (this.match("COMMA")) this.advance();
    }
    this.expect("RPAREN");
    this.expect("COLON");
    this.skipNewlines();
    const body = this.parseBlock();
    return { kind: "funcdef", name, params, body, line: defTok.line };
  }

  private parseIf(): IfNode {
    const ifTok = this.expect("IF");
    const condition = this.parseExpression();
    this.expect("COLON");
    this.skipNewlines();
    const thenBody = this.parseBlock();

    const elseIf: Array<{condition: ASTNode; body: ASTNode[]}> = [];
    let elseBody: ASTNode[] | undefined;

    while (this.match("ELIF")) {
      this.advance();
      const c = this.parseExpression();
      this.expect("COLON");
      this.skipNewlines();
      const b = this.parseBlock();
      elseIf.push({ condition: c, body: b });
    }

    if (this.match("ELSE")) {
      this.advance();
      this.expect("COLON");
      this.skipNewlines();
      elseBody = this.parseBlock();
    }

    return { kind: "if", condition, then: thenBody, elseIf, else: elseBody, line: ifTok.line };
  }

  private parseWhile(): WhileNode {
    const whileTok = this.expect("WHILE");
    const condition = this.parseExpression();
    this.expect("COLON");
    this.skipNewlines();
    const body = this.parseBlock();
    return { kind: "while", condition, body, line: whileTok.line };
  }

  private parseFor(): ForNode {
    const forTok = this.expect("FOR");
    const name = this.expect("IDENTIFIER").value;
    this.expect("IN");
    const iter = this.parseExpression();
    this.expect("COLON");
    this.skipNewlines();
    const body = this.parseBlock();
    return { kind: "for", name, iter, body, line: forTok.line };
  }

  private parseReturn(): ReturnNode {
    const retTok = this.expect("RETURN");
    if (this.match("NEWLINE") || this.match("EOF")) {
      this.skipNewlines();
      return { kind: "return", line: retTok.line };
    }
    const value = this.parseExpression();
    this.skipNewlines();
    return { kind: "return", value, line: retTok.line };
  }

  private parseBlock(): ASTNode[] {
    this.expect("INDENT");
    this.skipNewlines();
    const stmts: ASTNode[] = [];
    while (!this.match("DEDENT") && !this.match("EOF")) {
      stmts.push(this.parseStatement());
      this.skipNewlines();
    }
    if (this.match("DEDENT")) this.advance();
    return stmts;
  }

  // ─── Expressions ────────────────────────────────────────────

  private parseExpression(): ASTNode {
    return this.parseOr();
  }

  private parseOr(): ASTNode {
    let left = this.parseAnd();
    while (this.match("OR")) {
      this.advance();
      const right = this.parseAnd();
      left = { kind: "binop", op: "or", left, right, line: left.line } as BinaryOpNode;
    }
    return left;
  }

  private parseAnd(): ASTNode {
    let left = this.parseNot();
    while (this.match("AND")) {
      this.advance();
      const right = this.parseNot();
      left = { kind: "binop", op: "and", left, right, line: left.line } as BinaryOpNode;
    }
    return left;
  }

  private parseNot(): ASTNode {
    if (this.match("NOT")) {
      this.advance();
      const operand = this.parseNot();
      return { kind: "unop", op: "not", operand, line: operand.line } as UnaryOpNode;
    }
    return this.parseComparison();
  }

  private parseComparison(): ASTNode {
    let left = this.parseAddSub();
    while (this.match("EQ", "NEQ", "LT", "GT", "LTE", "GTE")) {
      const op = this.advance().value;
      const right = this.parseAddSub();
      left = { kind: "binop", op, left, right, line: left.line } as BinaryOpNode;
    }
    return left;
  }

  private parseAddSub(): ASTNode {
    let left = this.parseMulDiv();
    while (this.match("PLUS", "MINUS")) {
      const op = this.advance().value;
      const right = this.parseMulDiv();
      left = { kind: "binop", op, left, right, line: left.line } as BinaryOpNode;
    }
    return left;
  }

  private parseMulDiv(): ASTNode {
    let left = this.parseUnary();
    while (this.match("STAR", "SLASH", "PERCENT")) {
      const op = this.advance().value;
      const right = this.parseUnary();
      left = { kind: "binop", op, left, right, line: left.line } as BinaryOpNode;
    }
    return left;
  }

  private parseUnary(): ASTNode {
    if (this.match("MINUS")) {
      this.advance();
      const operand = this.parsePower();
      return { kind: "unop", op: "-", operand, line: operand.line } as UnaryOpNode;
    }
    return this.parsePower();
  }

  private parsePower(): ASTNode {
    let base = this.parsePostfix();
    if (this.match("POWER")) {
      this.advance();
      const exp = this.parseUnary(); // right-assoc
      return { kind: "binop", op: "**", left: base, right: exp, line: base.line } as BinaryOpNode;
    }
    return base;
  }

  private parsePostfix(): ASTNode {
    let expr = this.parsePrimary();

    while (true) {
      if (this.match("LBRACKET")) {
        const lbracketTok = this.advance();
        const idx = this.parseExpression();
        this.expect("RBRACKET");
        expr = { kind: "index", obj: expr, idx, line: lbracketTok.line } as IndexNode;
      } else {
        break;
      }
    }
    return expr;
  }

  private parsePrimary(): ASTNode {
    const t = this.peek();

    if (t.kind === "NUMBER") {
      this.advance();
      return { kind: "number", value: parseFloat(t.value), line: t.line } as NumberNode;
    }

    if (t.kind === "STRING") {
      this.advance();
      return { kind: "string", value: t.value, line: t.line } as StringNode;
    }

    if (t.kind === "BOOL") {
      this.advance();
      return { kind: "bool", value: t.value === "True", line: t.line } as BoolNode;
    }

    if (t.kind === "NULL") {
      this.advance();
      return { kind: "null", line: t.line } as NullNode;
    }

    if (t.kind === "LBRACKET") {
      const lbracketTok = this.advance();
      const items: ASTNode[] = [];
      while (!this.match("RBRACKET")) {
        items.push(this.parseExpression());
        if (this.match("COMMA")) this.advance();
      }
      this.expect("RBRACKET");
      return { kind: "list", items, line: lbracketTok.line } as ListNode;
    }

    if (t.kind === "LPAREN") {
      this.advance();
      const expr = this.parseExpression();
      this.expect("RPAREN");
      return expr;
    }

    if (t.kind === "IDENTIFIER") {
      const idTok = this.advance();
      // Function call?
      if (this.match("LPAREN")) {
        this.advance();
        const args: ASTNode[] = [];
        while (!this.match("RPAREN")) {
          args.push(this.parseExpression());
          if (this.match("COMMA")) this.advance();
        }
        this.expect("RPAREN");
        return { kind: "call", name: idTok.value, args, line: idTok.line } as FunctionCallNode;
      }
      return { kind: "identifier", name: idTok.value, line: idTok.line } as IdentifierNode;
    }

    throw new ParseError(`Unexpected token: ${t.kind} ('${t.value}')`, t.line);
  }
}

export function parse(tokens: Token[]): ASTNode[] {
  const parser = new Parser(tokens);
  return parser.parse();
}
