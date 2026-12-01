import { isValidCronAndTimezone } from "@/modules/workflows/lib/cron";
import { validateExpressionTemplate } from "@/modules/workflows/lib/expressions";
import type {
  CanvasEdge,
  CanvasNode,
  CanvasState,
} from "@/modules/workflows/lib/schema";

export type GraphValidationResult =
  | {
      valid: true;
      startNodeId: string;
      entryType: "start" | "trigger";
      executionOrder: string[];
      recommendedRecursionLimit: number;
      hasApprovalNode: boolean;
    }
  | {
      valid: false;
      errors: string[];
    };

function hasCycleInGraph(
  nodeIds: string[],
  adjacency: Map<string, string[]>
): boolean {
  const color = new Map<string, "white" | "gray" | "black">();
  for (const id of nodeIds) {
    color.set(id, "white");
  }

  let foundCycle = false;

  function dfs(nodeId: string) {
    if (foundCycle) return;
    color.set(nodeId, "gray");
    for (const next of adjacency.get(nodeId) ?? []) {
      const state = color.get(next);
      if (state === "gray") {
        foundCycle = true;
        return;
      }
      if (state === "white") {
        dfs(next);
      }
    }
    color.set(nodeId, "black");
  }

  for (const id of nodeIds) {
    if (color.get(id) === "white") {
      dfs(id);
    }
  }

  return foundCycle;
}

function canReachTarget(
  startId: string,
  targetId: string,
  adjacency: Map<string, string[]>
): boolean {
  const visited = new Set<string>();
  const queue: string[] = [startId];
  while (queue.length > 0) {
    const current = queue.shift();
    if (!current || visited.has(current)) continue;
    if (current === targetId) return true;
    visited.add(current);
    for (const next of adjacency.get(current) ?? []) {
      if (!visited.has(next)) {
        queue.push(next);
      }
    }
  }
  return false;
}

function validateNodeExpressions(node: CanvasNode, errors: string[]): void {
  const fieldsToCheck: Array<{ name: string; value: string }> = [];

  if (node.type === "agent") {
    fieldsToCheck.push({ name: "instructions", value: node.data.instructions });
  } else if (node.type === "tool") {
    for (const [k, v] of Object.entries(node.data.inputMapping)) {
      fieldsToCheck.push({ name: `inputMapping.${k}`, value: v });
    }
  } else if (node.type === "router") {
    fieldsToCheck.push({ name: "instructions", value: node.data.instructions });
  } else if (node.type === "supervisor") {
    fieldsToCheck.push({ name: "instructions", value: node.data.instructions });
  } else if (node.type === "merge") {
    fieldsToCheck.push({ name: "instructions", value: node.data.instructions });
  } else if (node.type === "knowledge") {
    fieldsToCheck.push({ name: "query", value: node.data.queryTemplate });
  } else if (node.type === "slack") {
    fieldsToCheck.push({ name: "channel", value: node.data.channel });
    fieldsToCheck.push({ name: "message", value: node.data.messageTemplate });
  } else if (node.type === "email") {
    fieldsToCheck.push({ name: "to", value: node.data.toTemplate });
    fieldsToCheck.push({ name: "subject", value: node.data.subjectTemplate });
    fieldsToCheck.push({ name: "body", value: node.data.bodyTemplate });
  } else if (node.type === "sheets") {
    fieldsToCheck.push({ name: "spreadsheetId", value: node.data.spreadsheetId });
    fieldsToCheck.push({ name: "range", value: node.data.range });
    fieldsToCheck.push({ name: "values", value: node.data.valuesTemplate });
  } else if (node.type === "http_request") {
    fieldsToCheck.push({ name: "url", value: node.data.urlTemplate });
    fieldsToCheck.push({ name: "body", value: node.data.bodyTemplate });
    for (const [k, v] of Object.entries(node.data.headers)) {
      fieldsToCheck.push({ name: `headers.${k}`, value: v });
    }
  } else if (node.type === "for_each") {
    fieldsToCheck.push({ name: "listExpression", value: node.data.listExpression });
  }

  for (const field of fieldsToCheck) {
    if (!field.value.includes("{{") && !field.value.includes("}}")) continue;
    const res = validateExpressionTemplate(field.value);
    if (!res.valid) {
      errors.push(
        `Node "${node.data.label}" (${field.name}): ${res.errors[0]}`
      );
    }
  }
}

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

  const entryNodes = canvas.nodes.filter(
    (n) => n.type === "start" || n.type === "trigger"
  );
  const endNodes = canvas.nodes.filter((n) => n.type === "end");
  const executableNodes = canvas.nodes.filter(
    (n) =>
      n.type === "agent" ||
      n.type === "supervisor" ||
      n.type === "tool" ||
      n.type === "knowledge" ||
      n.type === "slack" ||
      n.type === "email" ||
      n.type === "sheets" ||
      n.type === "http_request"
  );

  if (entryNodes.length === 0) {
    errors.push("Workflow must contain a Start or Trigger node.");
  } else if (entryNodes.length > 1) {
    errors.push(
      "Workflow can only have one entry node (either Start or Trigger)."
    );
  }

  if (executableNodes.length === 0) {
    errors.push(
      "Workflow must contain at least one Agent, Supervisor, or Tool node."
    );
  }

  if (endNodes.length === 0) {
    errors.push("Workflow must contain at least one End node.");
  }

  const adjacency = new Map<string, string[]>();
  const outgoingEdges = new Map<string, CanvasEdge[]>();
  const incomingEdges = new Map<string, CanvasEdge[]>();

  for (const node of canvas.nodes) {
    adjacency.set(node.id, []);
    outgoingEdges.set(node.id, []);
    incomingEdges.set(node.id, []);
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
    if (targetNode?.type === "start" || targetNode?.type === "trigger") {
      errors.push(
        `Entry node "${edge.target}" cannot have incoming edges.`
      );
    }

    adjacency.get(edge.source)?.push(edge.target);
    outgoingEdges.get(edge.source)?.push(edge);
    incomingEdges.get(edge.target)?.push(edge);
  }

  // Node-specific validation
  const supervisorWorkers = new Set<string>();

  for (const node of canvas.nodes) {
    const out = outgoingEdges.get(node.id) ?? [];
    const inc = incomingEdges.get(node.id) ?? [];

    validateNodeExpressions(node, errors);

    if (node.type === "trigger" && node.data.triggerType === "schedule") {
      const cronCheck = isValidCronAndTimezone(
        node.data.cronExpression,
        node.data.timezone
      );
      if (!cronCheck.valid) {
        errors.push(`Trigger "${node.data.label}": ${cronCheck.error}`);
      }
    }

    if (node.type === "router") {
      const seenLabels = new Set<string>();
      for (const route of node.data.routes) {
        const lower = route.label.trim().toLowerCase();
        if (!lower) {
          errors.push(`Router "${node.data.label}" has an empty branch label.`);
        } else if (lower === "default") {
          errors.push(
            `Router "${node.data.label}" cannot name a custom branch "default" (default is built in).`
          );
        } else if (seenLabels.has(lower)) {
          errors.push(
            `Router "${node.data.label}" has duplicate branch "${route.label}".`
          );
        }
        seenLabels.add(lower);

        const connected = out.some(
          (e) => e.sourceHandle === route.id || e.sourceHandle === route.label
        );
        if (!connected) {
          errors.push(
            `Router "${node.data.label}" branch "${route.label}" is not connected.`
          );
        }
      }

      const hasDefault = out.some((e) => e.sourceHandle === "default");
      if (!hasDefault) {
        errors.push(
          `Router "${node.data.label}" must have a connected "default" branch.`
        );
      }
    }

    if (node.type === "supervisor") {
      const workerEdges = out.filter((e) => e.sourceHandle === "worker");
      const doneEdges = out.filter((e) => e.sourceHandle === "done");

      if (workerEdges.length === 0) {
        errors.push(
          `Supervisor "${node.data.label}" must connect to at least one worker Agent node.`
        );
      }
      for (const we of workerEdges) {
        const target = nodeMap.get(we.target);
        if (target?.type !== "agent") {
          errors.push(
            `Supervisor "${node.data.label}" worker handle can only connect to Agent nodes.`
          );
        } else {
          supervisorWorkers.add(target.id);
        }
      }
      if (doneEdges.length === 0) {
        errors.push(
          `Supervisor "${node.data.label}" must connect its "done" handle.`
        );
      }
    }

    if (node.type === "merge" && inc.length < 2) {
      errors.push(
        `Merge node "${node.data.label}" needs at least 2 incoming branches.`
      );
    }

    if (node.type === "knowledge" && !node.data.kbId.trim()) {
      errors.push(`Knowledge node "${node.data.label}" needs a knowledge base selected.`);
    }

    if (node.type === "slack" && !node.data.credentialId.trim()) {
      errors.push(`Slack node "${node.data.label}" needs a Slack credential selected.`);
    }

    if (node.type === "email") {
      if (!node.data.credentialId.trim()) {
        errors.push(`Email node "${node.data.label}" needs an SMTP credential selected.`);
      }
      if (node.data.allowedRecipients.length === 0) {
        errors.push(
          `Email node "${node.data.label}" must define at least one allowed recipient or @domain rule.`
        );
      }
    }

    if (node.type === "sheets" && !node.data.credentialId.trim()) {
      errors.push(
        `Google Sheets node "${node.data.label}" needs a Google Sheets credential selected.`
      );
    }

    if (node.type === "http_request" && !node.data.urlTemplate.trim()) {
      errors.push(`HTTP Request node "${node.data.label}" requires a URL.`);
    }

    if (node.type === "for_each") {
      const itemEdges = out.filter((e) => e.sourceHandle === "item");
      const doneEdges = out.filter((e) => e.sourceHandle === "done");
      if (itemEdges.length === 0) {
        errors.push(`For Each "${node.data.label}" must connect its "item" handle.`);
      }
      if (doneEdges.length === 0) {
        errors.push(`For Each "${node.data.label}" must connect its "done" handle.`);
      }
      for (const ie of itemEdges) {
        if (!canReachTarget(ie.target, node.id, adjacency)) {
          errors.push(
            `For Each "${node.data.label}" item branch must return back into the For Each node.`
          );
        }
      }
    }

    if (node.type === "loop") {
      const bodyEdges = out.filter((e) => e.sourceHandle === "body");
      const doneEdges = out.filter((e) => e.sourceHandle === "done");
      if (bodyEdges.length === 0) {
        errors.push(`Loop "${node.data.label}" must connect its "body" handle.`);
      }
      if (doneEdges.length === 0) {
        errors.push(`Loop "${node.data.label}" must connect its "done" handle.`);
      }
      for (const be of bodyEdges) {
        if (!canReachTarget(be.target, node.id, adjacency)) {
          errors.push(
            `Loop "${node.data.label}" body branch must return back into the Loop node.`
          );
        }
      }
    }

    if (node.type === "approval") {
      const approvedConnected = out.some(
        (e) =>
          e.sourceHandle === "approved" ||
          (out.length === 1 && !e.sourceHandle)
      );
      if (!approvedConnected) {
        errors.push(
          `Approval node "${node.data.label}" must connect its "approved" handle.`
        );
      }
    }
  }

  for (const workerId of supervisorWorkers) {
    const workerOut = outgoingEdges.get(workerId) ?? [];
    if (workerOut.length > 0) {
      const workerNode = nodeMap.get(workerId);
      errors.push(
        `Supervisor worker "${workerNode?.data.label ?? workerId}" returns to its Supervisor automatically and cannot have outgoing edges.`
      );
    }
  }

  if (errors.length > 0 || entryNodes.length !== 1) {
    return { valid: false, errors };
  }

  const startNode = entryNodes[0]!;
  const startId = startNode.id;

  // Reachability from Entry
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
        `Orphan node "${node.data.label}" (${node.id}) is not reachable from ${startNode.data.label}.`
      );
    }
  }

  const reachesEnd = endNodes.some((end) => reachable.has(end.id));
  if (!reachesEnd) {
    errors.push("Entry node must connect through to an End node.");
  }

  // Guarded cycle check:
  // Removing outgoing edges from Router nodes and "body" edges from Loop nodes
  // must leave a strict DAG. Any remaining cycle is an unguarded cycle.
  const unguardedAdjacency = new Map<string, string[]>();
  for (const node of canvas.nodes) {
    unguardedAdjacency.set(node.id, []);
  }
  for (const edge of canvas.edges) {
    const sourceNode = nodeMap.get(edge.source);
    if (!sourceNode) continue;
    if (sourceNode.type === "router") continue;
    if (sourceNode.type === "loop" && edge.sourceHandle === "body") continue;
    if (sourceNode.type === "for_each" && edge.sourceHandle === "item") continue;
    unguardedAdjacency.get(edge.source)?.push(edge.target);
  }

  if (
    hasCycleInGraph(
      canvas.nodes.map((n) => n.id),
      unguardedAdjacency
    )
  ) {
    errors.push(
      "Unguarded cycle detected. Loops are only allowed through a Router or Loop node with max iterations."
    );
  }

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  // Deterministic execution order (BFS from Entry)
  const order: string[] = [];
  const visitedOrder = new Set<string>();
  const orderQueue: string[] = [startId];
  while (orderQueue.length > 0) {
    const current = orderQueue.shift();
    if (!current || visitedOrder.has(current)) continue;
    visitedOrder.add(current);
    order.push(current);
    for (const next of adjacency.get(current) ?? []) {
      if (!visitedOrder.has(next)) {
        orderQueue.push(next);
      }
    }
  }

  let loopBudget = 0;
  for (const node of canvas.nodes) {
    if (node.type === "loop" || node.type === "router") {
      loopBudget += node.data.maxIterations;
    } else if (node.type === "for_each") {
      loopBudget += node.data.maxItems;
    } else if (node.type === "supervisor") {
      loopBudget += node.data.maxSteps * 2;
    }
  }
  const recommendedRecursionLimit = Math.min(
    250,
    Math.max(25, (loopBudget + 1) * Math.max(2, canvas.nodes.length) + 10)
  );

  const hasApprovalNode = canvas.nodes.some((n) => n.type === "approval");

  return {
    valid: true,
    startNodeId: startId,
    entryType: startNode.type === "trigger" ? "trigger" : "start",
    executionOrder: order,
    recommendedRecursionLimit,
    hasApprovalNode,
  };
}
