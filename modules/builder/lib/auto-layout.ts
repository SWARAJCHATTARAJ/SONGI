type LayoutNode = {
  id: string;
  type?: string;
  position: { x: number; y: number };
};
type LayoutEdge = { source: string; target: string };

const COLUMN = 340;
const ROW = 270;

/** Arranges nodes left to right by distance from the entry node. */
export function autoLayout<N extends LayoutNode>(
  nodes: N[],
  edges: LayoutEdge[]
): N[] {
  const targets = new Set(edges.map((e) => e.target));
  const depth = new Map<string, number>();
  const queue = nodes
    .filter((n) => n.type === "start" || n.type === "trigger" || !targets.has(n.id))
    .map((n) => n.id);
  for (const id of queue) depth.set(id, 0);

  // Longest path, capped at the node count so loops cannot run forever.
  for (let i = 0; i < queue.length; i += 1) {
    const from = queue[i];
    for (const edge of edges) {
      if (edge.source !== from) continue;
      const next = (depth.get(from) ?? 0) + 1;
      if (next >= nodes.length) continue;
      if (!depth.has(edge.target) || next > depth.get(edge.target)!) {
        depth.set(edge.target, next);
        queue.push(edge.target);
      }
    }
  }

  const columns = new Map<number, N[]>();
  for (const node of nodes) {
    const d = depth.get(node.id) ?? 0;
    columns.set(d, [...(columns.get(d) ?? []), node]);
  }

  const placed = new Map<string, { x: number; y: number }>();
  for (const [d, column] of columns) {
    // Keep the vertical order the user already chose.
    column.sort((a, b) => a.position.y - b.position.y);
    column.forEach((node, i) => {
      placed.set(node.id, {
        x: d * COLUMN,
        y: (i - (column.length - 1) / 2) * ROW,
      });
    });
  }

  return nodes.map((node) => ({ ...node, position: placed.get(node.id)! }));
}
