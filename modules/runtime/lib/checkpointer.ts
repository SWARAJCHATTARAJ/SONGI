import type { RunnableConfig } from "@langchain/core/runnables";
import {
  BaseCheckpointSaver,
  type Checkpoint,
  type CheckpointMetadata,
  type CheckpointTuple,
} from "@langchain/langgraph";
import { prisma } from "@/lib/db";
import type { Prisma } from "@/lib/generated/prisma/client";

type SerializedBlob = {
  __type: string;
  b64: string;
};

function isSerializedBlob(value: unknown): value is SerializedBlob {
  return (
    typeof value === "object" &&
    value !== null &&
    "__type" in value &&
    "b64" in value &&
    typeof (value as SerializedBlob).__type === "string" &&
    typeof (value as SerializedBlob).b64 === "string"
  );
}

const SPECIAL_WRITE_IDX: Record<string, number> = {
  __error__: -1,
  __scheduled__: -2,
  __interrupt__: -3,
  __resume__: -4,
  __return__: -5,
};

function getCheckpointId(config: RunnableConfig): string | undefined {
  const val = config.configurable?.checkpoint_id;
  return typeof val === "string" && val.length > 0 ? val : undefined;
}

function getThreadId(config: RunnableConfig): string | undefined {
  const val = config.configurable?.thread_id;
  return typeof val === "string" && val.length > 0 ? val : undefined;
}

function getCheckpointNs(config: RunnableConfig): string {
  const val = config.configurable?.checkpoint_ns;
  return typeof val === "string" ? val : "";
}

/**
 * Postgres-backed LangGraph checkpointer persisted via Prisma.
 * Enables pause/resume for Human Approval nodes across HTTP requests.
 */
export class PrismaCheckpointSaver extends BaseCheckpointSaver {
  private async serialize(value: unknown): Promise<Prisma.InputJsonValue> {
    const [type, bytes] = await this.serde.dumpsTyped(value);
    return {
      __type: type,
      b64: Buffer.from(bytes).toString("base64"),
    } as Prisma.InputJsonValue;
  }

  private async deserialize<T>(raw: unknown): Promise<T> {
    if (isSerializedBlob(raw)) {
      const bytes = Buffer.from(raw.b64, "base64");
      return (await this.serde.loadsTyped(raw.__type, bytes)) as T;
    }
    const bytes = Buffer.from(JSON.stringify(raw ?? {}), "utf8");
    return (await this.serde.loadsTyped("json", bytes)) as T;
  }

  async getTuple(config: RunnableConfig): Promise<CheckpointTuple | undefined> {
    const threadId = getThreadId(config);
    if (!threadId) return undefined;

    const checkpointNs = getCheckpointNs(config);
    const checkpointId = getCheckpointId(config);

    const row = checkpointId
      ? await prisma.workflowCheckpoint.findUnique({
          where: {
            threadId_checkpointNs_checkpointId: {
              threadId,
              checkpointNs,
              checkpointId,
            },
          },
        })
      : await prisma.workflowCheckpoint.findFirst({
          where: { threadId, checkpointNs },
          orderBy: { checkpointId: "desc" },
        });

    if (!row) return undefined;

    const writesRows = await prisma.workflowCheckpointWrite.findMany({
      where: {
        threadId: row.threadId,
        checkpointNs: row.checkpointNs,
        checkpointId: row.checkpointId,
      },
      orderBy: [{ taskPath: "asc" }, { taskId: "asc" }, { idx: "asc" }],
    });

    const checkpoint = await this.deserialize<Checkpoint>(row.checkpoint);
    const metadata = await this.deserialize<CheckpointMetadata>(row.metadata);
    const pendingWrites = await Promise.all(
      writesRows.map(async (w) => {
        const val = await this.deserialize<unknown>(w.value);
        return [w.taskId, w.channel, val] as [string, string, unknown];
      })
    );

    const tuple: CheckpointTuple = {
      config: {
        configurable: {
          thread_id: row.threadId,
          checkpoint_ns: row.checkpointNs,
          checkpoint_id: row.checkpointId,
        },
      },
      checkpoint,
      metadata,
      pendingWrites,
    };

    if (row.parentCheckpointId) {
      tuple.parentConfig = {
        configurable: {
          thread_id: row.threadId,
          checkpoint_ns: row.checkpointNs,
          checkpoint_id: row.parentCheckpointId,
        },
      };
    }

    return tuple;
  }

  async *list(
    config: RunnableConfig,
    options?: {
      limit?: number;
      before?: RunnableConfig;
      filter?: Record<string, unknown>;
    }
  ): AsyncGenerator<CheckpointTuple> {
    const threadId = getThreadId(config);
    const checkpointNs = config.configurable?.checkpoint_ns;
    const beforeId = options?.before
      ? getCheckpointId(options.before)
      : undefined;

    const rows = await prisma.workflowCheckpoint.findMany({
      where: {
        ...(threadId ? { threadId } : {}),
        ...(typeof checkpointNs === "string" ? { checkpointNs } : {}),
        ...(beforeId ? { checkpointId: { lt: beforeId } } : {}),
      },
      orderBy: { checkpointId: "desc" },
      take: options?.limit ?? 50,
    });

    for (const row of rows) {
      const tuple = await this.getTuple({
        configurable: {
          thread_id: row.threadId,
          checkpoint_ns: row.checkpointNs,
          checkpoint_id: row.checkpointId,
        },
      });
      if (tuple) {
        yield tuple;
      }
    }
  }

  async put(
    config: RunnableConfig,
    checkpoint: Checkpoint,
    metadata: CheckpointMetadata
  ): Promise<RunnableConfig> {
    const threadId = getThreadId(config);
    if (!threadId) {
      throw new Error("Missing thread_id in checkpoint config.");
    }
    const checkpointNs = getCheckpointNs(config);
    const parentCheckpointId = getCheckpointId(config) ?? null;

    const serializedCheckpoint = await this.serialize(checkpoint);
    const serializedMetadata = await this.serialize(metadata);

    await prisma.workflowCheckpoint.upsert({
      where: {
        threadId_checkpointNs_checkpointId: {
          threadId,
          checkpointNs,
          checkpointId: checkpoint.id,
        },
      },
      create: {
        threadId,
        checkpointNs,
        checkpointId: checkpoint.id,
        parentCheckpointId,
        checkpoint: serializedCheckpoint,
        metadata: serializedMetadata,
      },
      update: {
        parentCheckpointId,
        checkpoint: serializedCheckpoint,
        metadata: serializedMetadata,
      },
    });

    return {
      configurable: {
        thread_id: threadId,
        checkpoint_ns: checkpointNs,
        checkpoint_id: checkpoint.id,
      },
    };
  }

  async putWrites(
    config: RunnableConfig,
    writes: Array<[string, unknown]>,
    taskId: string,
    taskPath?: string
  ): Promise<void> {
    const threadId = getThreadId(config);
    const checkpointId = getCheckpointId(config);
    if (!threadId || !checkpointId) {
      throw new Error("Missing thread_id or checkpoint_id in putWrites.");
    }
    const checkpointNs = getCheckpointNs(config);

    for (let i = 0; i < writes.length; i += 1) {
      const [channel, value] = writes[i];
      const idx = SPECIAL_WRITE_IDX[channel] ?? i;
      const serializedVal = await this.serialize(value);
      const serializedType = isSerializedBlob(serializedVal)
        ? serializedVal.__type
        : "json";

      await prisma.workflowCheckpointWrite.upsert({
        where: {
          threadId_checkpointNs_checkpointId_taskId_idx: {
            threadId,
            checkpointNs,
            checkpointId,
            taskId,
            idx,
          },
        },
        create: {
          threadId,
          checkpointNs,
          checkpointId,
          taskId,
          idx,
          channel,
          type: serializedType,
          value: serializedVal,
          taskPath: taskPath ?? "",
        },
        update: {
          channel,
          type: serializedType,
          value: serializedVal,
          taskPath: taskPath ?? "",
        },
      });
    }
  }

  async deleteThread(threadId: string): Promise<void> {
    await prisma.$transaction([
      prisma.workflowCheckpointWrite.deleteMany({ where: { threadId } }),
      prisma.workflowCheckpoint.deleteMany({ where: { threadId } }),
    ]);
  }
}
