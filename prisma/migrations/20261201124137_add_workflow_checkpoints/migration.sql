-- AlterTable
ALTER TABLE "message" ADD COLUMN     "metadata" JSONB NOT NULL DEFAULT '{}';

-- CreateTable
CREATE TABLE "workflow_checkpoint" (
    "thread_id" TEXT NOT NULL,
    "checkpoint_ns" TEXT NOT NULL DEFAULT '',
    "checkpoint_id" TEXT NOT NULL,
    "parent_checkpoint_id" TEXT,
    "checkpoint" JSONB NOT NULL,
    "metadata" JSONB NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "workflow_checkpoint_pkey" PRIMARY KEY ("thread_id","checkpoint_ns","checkpoint_id")
);

-- CreateTable
CREATE TABLE "workflow_checkpoint_write" (
    "thread_id" TEXT NOT NULL,
    "checkpoint_ns" TEXT NOT NULL DEFAULT '',
    "checkpoint_id" TEXT NOT NULL,
    "task_id" TEXT NOT NULL,
    "idx" INTEGER NOT NULL,
    "channel" TEXT NOT NULL,
    "type" TEXT NOT NULL DEFAULT 'json',
    "value" JSONB NOT NULL,
    "task_path" TEXT NOT NULL DEFAULT '',

    CONSTRAINT "workflow_checkpoint_write_pkey" PRIMARY KEY ("thread_id","checkpoint_ns","checkpoint_id","task_id","idx")
);

-- CreateIndex
CREATE INDEX "workflow_checkpoint_thread_id_idx" ON "workflow_checkpoint"("thread_id");

-- CreateIndex
CREATE INDEX "workflow_checkpoint_write_thread_id_checkpoint_ns_checkpoin_idx" ON "workflow_checkpoint_write"("thread_id", "checkpoint_ns", "checkpoint_id");
