import { db, ensureControlSchema } from "./db";
import { auditLogs } from "./schema";
import type { SessionPayload } from "./auth";

interface AuditInput {
  actor: SessionPayload | { userId?: string; displayName: string };
  action: string;
  entityType: string;
  entityId?: string | number | null;
  summary: string;
  details?: Record<string, unknown> | null;
}

export async function logAudit(input: AuditInput): Promise<void> {
  try {
    await ensureControlSchema();
    await db.insert(auditLogs).values({
      actorId: input.actor.userId ?? null,
      actorName: input.actor.displayName,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId != null ? String(input.entityId) : null,
      summary: input.summary,
      details: input.details ?? null,
    });
  } catch (err) {
    console.error("Audit log insert failed:", err);
  }
}
