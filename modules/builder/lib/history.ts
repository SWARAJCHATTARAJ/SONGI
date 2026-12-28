export type History<T> = {
  past: T[];
  future: T[];
  tag: string;
  at: number;
};

const LIMIT = 50;
const MERGE_MS = 700;

export function emptyHistory<T>(): History<T> {
  return { past: [], future: [], tag: "", at: 0 };
}

/**
 * Call with the state from before a change. Changes sharing a tag in quick
 * succession (typing, dragging) collapse into a single undo step.
 */
export function record<T>(
  history: History<T>,
  before: T,
  tag: string,
  now = Date.now()
): History<T> {
  if (tag === history.tag && now - history.at < MERGE_MS) {
    return { ...history, future: [], at: now };
  }
  return {
    past: [...history.past, before].slice(-LIMIT),
    future: [],
    tag,
    at: now,
  };
}

export function step<T>(
  history: History<T>,
  current: T,
  direction: "undo" | "redo"
): { history: History<T>; value: T } | null {
  const from = direction === "undo" ? history.past : history.future;
  if (from.length === 0) return null;
  const value = from[from.length - 1];
  const rest = from.slice(0, -1);
  return {
    value,
    history:
      direction === "undo"
        ? { past: rest, future: [...history.future, current], tag: "", at: 0 }
        : { past: [...history.past, current], future: rest, tag: "", at: 0 },
  };
}
