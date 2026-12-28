const BLOCKED_SEGMENTS = new Set([
  "__proto__",
  "constructor",
  "prototype",
  "eval",
  "Function",
  "globalThis",
  "process",
  "window",
  "require",
]);

const ALLOWED_ROOTS = new Set([
  "input",
  "lastOutput",
  "outputs",
  "trigger",
  "error",
  "item",
  "knowledge",
]);

const ALLOWED_HELPERS = new Set(["join", "upper", "lower", "json"]);

export type ExpressionScope = {
  input?: unknown;
  lastOutput?: unknown;
  outputs?: Record<string, unknown>;
  trigger?: {
    type?: string;
    payload?: unknown;
  };
  error?: unknown;
  item?: unknown;
  knowledge?: unknown;
};

type ParsedPipe = {
  helper: "join" | "upper" | "lower" | "json";
  arg?: string;
};

type ParsedExpression = {
  pathSegments: string[];
  pipes: ParsedPipe[];
};

const SEGMENT_RE = /^[a-zA-Z_][a-zA-Z0-9_-]*$/;
const INDEX_RE = /^\d+$/;

function parseHelperToken(token: string): ParsedPipe {
  const trimmed = token.trim();
  const fnMatch = trimmed.match(/^([a-z]+)\((.*)\)$/);
  const name = fnMatch ? fnMatch[1] : trimmed;
  if (
    name !== "join" &&
    name !== "upper" &&
    name !== "lower" &&
    name !== "json"
  ) {
    throw new Error(`Unknown expression helper "${name}".`);
  }

  let arg: string | undefined;
  if (fnMatch) {
    const rawArg = (fnMatch[2] ?? "").trim();
    if (rawArg.length > 0) {
      const quoted = rawArg.match(/^(["'])(.*)\1$/);
      if (!quoted) {
        throw new Error(
          `Helper "${name}" argument must be a quoted string like ", ".`
        );
      }
      arg = quoted[2];
    }
  }
  return { helper: name, arg };
}

function parseSingleExpression(rawExpr: string): ParsedExpression {
  const expr = rawExpr.trim();
  if (!expr) {
    throw new Error("Empty expression {{ }}.");
  }
  if (/[;={}()\[\]`$\\]/.test(expr.replace(/^(join|upper|lower|json)\(/, "").replace(/\)$/, ""))) {
    // Allow helper(...) pipes like `| join(", ")` only inside pipe args, reject arbitrary code chars in path
    const pipeCheck = expr.split("|");
    if (pipeCheck.length === 1 && !/^(join|upper|lower|json)\(/.test(expr)) {
      throw new Error(`Unsupported syntax in expression "${expr}".`);
    }
  }

  // Support `helper(path)` or `helper(path, ", ")` shorthand
  const callMatch = expr.match(/^([a-z]+)\(([^,()]+)(?:,\s*(["'])(.*?)\3)?\)$/);
  if (callMatch) {
    const helperName = callMatch[1] ?? "";
    if (!ALLOWED_HELPERS.has(helperName)) {
      throw new Error(`Unknown expression helper "${helperName}".`);
    }
    const inner = parseSingleExpression(callMatch[2] ?? "");
    return {
      pathSegments: inner.pathSegments,
      pipes: [
        ...inner.pipes,
        {
          helper: helperName as ParsedPipe["helper"],
          arg: callMatch[4],
        },
      ],
    };
  }

  const parts = expr.split("|").map((p) => p.trim());
  const pathPart = parts[0] ?? "";
  if (!pathPart) {
    throw new Error("Missing variable path before pipe.");
  }

  const rawSegments = pathPart.split(".");
  if (rawSegments.some((s) => s.length === 0)) {
    throw new Error(`Invalid property path "${pathPart}".`);
  }

  for (let i = 0; i < rawSegments.length; i += 1) {
    const seg = rawSegments[i]!;
    if (BLOCKED_SEGMENTS.has(seg)) {
      throw new Error(`Forbidden identifier "${seg}" in expression.`);
    }
    if (i === 0) {
      if (!ALLOWED_ROOTS.has(seg)) {
        throw new Error(
          `Unknown root variable "${seg}". Allowed: ${Array.from(ALLOWED_ROOTS).join(", ")}.`
        );
      }
    } else if (!SEGMENT_RE.test(seg) && !INDEX_RE.test(seg)) {
      throw new Error(`Invalid property segment "${seg}" in "${pathPart}".`);
    }
  }

  const pipes = parts.slice(1).map(parseHelperToken);
  return { pathSegments: rawSegments, pipes };
}

export function validateExpressionTemplate(template: string): {
  valid: boolean;
  errors: string[];
  referencedPaths: string[];
} {
  const errors: string[] = [];
  const referencedPaths: string[] = [];

  let cursor = 0;
  while (cursor < template.length) {
    const openIdx = template.indexOf("{{", cursor);
    const closeCheck = template.indexOf("}}", cursor);
    if (closeCheck !== -1 && (openIdx === -1 || closeCheck < openIdx)) {
      errors.push("Unmatched closing }} in template.");
      break;
    }
    if (openIdx === -1) break;

    const closeIdx = template.indexOf("}}", openIdx + 2);
    if (closeIdx === -1) {
      errors.push("Unclosed {{ expression in template.");
      break;
    }

    const inner = template.slice(openIdx + 2, closeIdx);
    try {
      const parsed = parseSingleExpression(inner);
      referencedPaths.push(parsed.pathSegments.join("."));
    } catch (error) {
      errors.push(
        error instanceof Error ? error.message : "Invalid expression."
      );
    }
    cursor = closeIdx + 2;
  }

  return {
    valid: errors.length === 0,
    errors,
    referencedPaths,
  };
}

function resolvePath(segments: string[], scope: ExpressionScope): unknown {
  let current: unknown = scope;
  for (const seg of segments) {
    if (BLOCKED_SEGMENTS.has(seg)) return undefined;
    if (current === null || current === undefined) return undefined;
    if (Array.isArray(current)) {
      if (!INDEX_RE.test(seg)) return undefined;
      current = current[Number(seg)];
      continue;
    }
    if (typeof current === "object") {
      if (!Object.prototype.hasOwnProperty.call(current, seg)) {
        return undefined;
      }
      current = (current as Record<string, unknown>)[seg];
      continue;
    }
    return undefined;
  }
  return current;
}

function applyPipe(value: unknown, pipe: ParsedPipe): unknown {
  switch (pipe.helper) {
    case "upper":
      return value === undefined || value === null
        ? ""
        : String(value).toUpperCase();
    case "lower":
      return value === undefined || value === null
        ? ""
        : String(value).toLowerCase();
    case "json":
      try {
        return JSON.stringify(value ?? null);
      } catch {
        return String(value ?? "");
      }
    case "join": {
      const sep = pipe.arg ?? ", ";
      if (Array.isArray(value)) {
        return value.map((v) => String(v ?? "")).join(sep);
      }
      return value === undefined || value === null ? "" : String(value);
    }
  }
}

export function evaluateExpression(
  rawExpr: string,
  scope: ExpressionScope
): unknown {
  const parsed = parseSingleExpression(rawExpr);
  let val = resolvePath(parsed.pathSegments, scope);
  for (const pipe of parsed.pipes) {
    val = applyPipe(val, pipe);
  }
  return val;
}

function stringifyValue(val: unknown): string {
  if (val === undefined || val === null) return "";
  if (typeof val === "string") return val;
  if (typeof val === "number" || typeof val === "boolean") return String(val);
  try {
    return JSON.stringify(val);
  } catch {
    return String(val);
  }
}

export function evaluateTemplate(
  template: string,
  scope: ExpressionScope
): string {
  return template.replace(/\{\{([\s\S]*?)\}\}/g, (_match, expr: string) => {
    try {
      return stringifyValue(evaluateExpression(expr, scope));
    } catch {
      return "";
    }
  });
}

export function evaluateTemplateValue(
  template: string,
  scope: ExpressionScope
): unknown {
  const trimmed = template.trim();
  const singleMatch = trimmed.match(/^\{\{([\s\S]*?)\}\}$/);
  if (singleMatch && !trimmed.slice(2, -2).includes("{{")) {
    try {
      return evaluateExpression(singleMatch[1] ?? "", scope);
    } catch {
      return "";
    }
  }
  return evaluateTemplate(template, scope);
}
