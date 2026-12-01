import { tool } from "@langchain/core/tools";
import { z } from "zod";

const calculatorInputSchema = z.object({
  expression: z
    .string()
    .trim()
    .min(1, "Expression is required")
    .max(200, "Expression is too long"),
});

type Token =
  | { type: "number"; value: number }
  | { type: "op"; value: "+" | "-" | "*" | "/" | "%" | "^" }
  | { type: "paren"; value: "(" | ")" };

function tokenize(expr: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;

  while (i < expr.length) {
    const ch = expr[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (/[0-9.]/.test(ch)) {
      let numStr = "";
      while (i < expr.length && /[0-9.]/.test(expr[i])) {
        numStr += expr[i++];
      }
      const value = Number(numStr);
      if (!Number.isFinite(value)) {
        throw new Error(`Invalid number: ${numStr}`);
      }
      tokens.push({ type: "number", value });
      continue;
    }
    if (ch === "+" || ch === "-" || ch === "*" || ch === "/" || ch === "%" || ch === "^") {
      tokens.push({ type: "op", value: ch });
      i++;
      continue;
    }
    if (ch === "(" || ch === ")") {
      tokens.push({ type: "paren", value: ch });
      i++;
      continue;
    }
    throw new Error(`Unsupported character '${ch}' in expression`);
  }

  return tokens;
}

function evaluateTokens(tokens: Token[]): number {
  let pos = 0;

  function peek(): Token | undefined {
    return tokens[pos];
  }

  function consume(): Token {
    const t = tokens[pos];
    pos++;
    return t;
  }

  function parseExpression(): number {
    let left = parseTerm();
    while (true) {
      const next = peek();
      if (next?.type === "op" && (next.value === "+" || next.value === "-")) {
        consume();
        const right = parseTerm();
        left = next.value === "+" ? left + right : left - right;
      } else {
        break;
      }
    }
    return left;
  }

  function parseTerm(): number {
    let left = parsePower();
    while (true) {
      const next = peek();
      if (
        next?.type === "op" &&
        (next.value === "*" || next.value === "/" || next.value === "%")
      ) {
        consume();
        const right = parsePower();
        if ((next.value === "/" || next.value === "%") && right === 0) {
          throw new Error("Division by zero");
        }
        left =
          next.value === "*"
            ? left * right
            : next.value === "/"
              ? left / right
              : left % right;
      } else {
        break;
      }
    }
    return left;
  }

  function parsePower(): number {
    const base = parseUnary();
    const next = peek();
    if (next?.type === "op" && next.value === "^") {
      consume();
      const exponent = parsePower();
      return Math.pow(base, exponent);
    }
    return base;
  }

  function parseUnary(): number {
    const next = peek();
    if (next?.type === "op" && (next.value === "+" || next.value === "-")) {
      consume();
      const val = parseUnary();
      return next.value === "-" ? -val : val;
    }
    return parsePrimary();
  }

  function parsePrimary(): number {
    const token = peek();
    if (!token) {
      throw new Error("Unexpected end of expression");
    }
    if (token.type === "number") {
      consume();
      return token.value;
    }
    if (token.type === "paren" && token.value === "(") {
      consume();
      const val = parseExpression();
      const closing = peek();
      if (closing?.type !== "paren" || closing.value !== ")") {
        throw new Error("Missing closing parenthesis");
      }
      consume();
      return val;
    }
    throw new Error("Unexpected token in expression");
  }

  const result = parseExpression();
  if (pos < tokens.length) {
    throw new Error("Unexpected trailing characters in expression");
  }
  if (!Number.isFinite(result)) {
    throw new Error("Calculation did not produce a finite number");
  }
  return result;
}

export function evaluateArithmetic(expression: string): number {
  const tokens = tokenize(expression);
  if (tokens.length === 0) {
    throw new Error("Expression is empty");
  }
  return evaluateTokens(tokens);
}

export function createCalculatorTool() {
  return tool(
    async ({ expression }) => {
      try {
        const result = evaluateArithmetic(expression);
        return `${expression} = ${result}`;
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "Invalid math expression";
        return `Calculator error: ${message}`;
      }
    },
    {
      name: "calculator",
      description:
        "Evaluate arithmetic expressions using +, -, *, /, %, ^, and parentheses.",
      schema: calculatorInputSchema,
    }
  );
}
