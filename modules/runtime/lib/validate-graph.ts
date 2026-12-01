import type { CanvasNode, CanvasState } from "@/modules/workflows/lib/schema";

export type GraphValidationResult =
  | {
      valid: true;
      startNodeId: string;
      executionOrder: string[];
    }
  | {
      valid: false;
      errors: string[];
    };

export function validateCanvasGraph(canvas: CanvasState): GraphValidationResult {
  const errors: string[] = [];
  const nodeMap = new Map<string, CanvasNode>();

  for (const node of canvas.nodes) {
    if (nodeMap.has(node.id)) {
      errors.push(`Duplicate node ID "${node.id}".`);
    } else {
      nodeMap.set(node.id, node);
    }
  }

  const startNodes = canvas.nodes.filter((n) => n.type === "start");
  const agentNodes = canvas.nodes.filter((n) => n.type === "agent");
  const endNodes = canvas.nodes.filter((n) => n.type === "end");

  if (startNodes.length === 0) {
    errors.push("Workflow must contain a Start node.");
  } else if (startNodes.length > 1) {
    errors.push("Workflow can only have one Start node.");
  }

  if (agentNodes.length === 0) {
    errors.push("Workflow must contain at least one Agent node.");
  }

  if (endNodes.length === 0) {
    errors.push("Workflow must contain at least one End node.");
  }

  const adjacency = new Map<string, string[]>();
  const inDegree = new Map<string, number>();

  for (const node of canvas.nodes) {
    adjacency.set(node.id, []);
    inDegree.set(node.id, 0);
  }

  for (const edge of canvas.edges) {
    if (!nodeMap.has(edge.source)) {
      errors.push(`Edge "${edge.id}" references missing source "${edge.source}".`);
      continue;
    }
    if (!nodeMap.has(edge.target)) {
      errors.push(`Edge "${edge.id}" references missing target "${edge.target}".`);
      continue;
    }
    if (edge.source === edge.target) {
      errors.push(`Self-loop detected on node "${edge.source}".`);
      continue;
    }
    const sourceNode = nodeMap.get(edge.source);
    const targetNode = nodeMap.get(edge.target);
    if (sourceNode?.type === "end") {
      errors.push(`End node "${edge.source}" cannot have outgoing edges.`);
    }
    if (targetNode?.type === "start") {
      errors.push(`Start node "${edge.target}" cannot have incoming edges.`);
    }
    adjacency.get(edge.source)?.push(edge.target);
    inDegree.set(edge.target, (inDegree.get(edge.target) ?? 0) + 1);
  }

  if (errors.length > 0 || startNodes.length !== 1) {
    return { valid: false, errors };
  }

  const startId = startNodes[0].id;

  // Reachability from Start (detect orphan nodes)
  const reachable = new Set<string>();
  const bfsQueue: string[] = [startId];
  while (bfsQueue.length > 0) {
    const current = bfsQueue.shift();
    if (!current || reachable.has(current)) continue;
    reachable.add(current);
    for (const next of adjacency.get(current) ?? []) {
      if (!reachable.has(next)) {
        bfsQueue.push(next);
      }
    }
  }

  for (const node of canvas.nodes) {
    if (!reachable.has(node.id)) {
      errors.push(
        `Orphan node "${node.data.label}" (${node.id}) is not reachable from Start.`
      );
    }
  }

  const reachesEnd = endNodes.some((end) => reachable.has(end.id));
  if (!reachesEnd) {
    errors.push("Start node must connect through to an End node.");
  }

  // Cycle detection via 3-color DFS
  const color = new Map<string, "white" | "gray" | "black">();
  for (const node of canvas.nodes) {
    color.set(node.id, "white");
  }

  let hasCycle = false;
  function dfs(nodeId: string) {
    if (hasCycle) return;
    color.set(nodeId, "gray");
    for (const next of adjacency.get(nodeId) ?? []) {
      const nextColor = color.get(next);
      if (nextColor === "gray") {
        hasCycle = true;
        return;
      }
      if (nextColor === "white") {
        dfs(next);
      }
    }
    color.set(nodeId, "black");
  }

  for (const node of canvas.nodes) {
    if (color.get(node.id) === "white") {
      dfs(node.id);
    }
  }

  if (hasCycle) {
    errors.push("Workflow graph contains a cycle; remove circular connections.");
  }

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  // Topological order of reachable nodes
  const order: string[] = [];
  const remainingInDegree = new Map(inDegree);
  const topoQueue: string[] = [startId];

  while (topoQueue.length > 0) {
    const current = topoQueue.shift();
    if (!current) continue;
    order.push(current);
    for (const next of adjacency.get(current) ?? []) {
      const nextDeg = (remainingInDegree.get(next) ?? 0) - 1;
      remainingInDegree.set(next, nextDeg);
      if (nextDeg === 0) {
        topoQueue.push(next);
      }
    }
  }

  return {
    valid: true,
    startNodeId: startId,
    executionOrder: order,
  };
}
