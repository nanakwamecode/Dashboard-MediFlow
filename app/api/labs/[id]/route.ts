import { NextRequest, NextResponse } from "next/server";
import { db, ensureControlSchema } from "@/lib/db";
import { labInvestigations } from "@/lib/schema";
import { requireAccess } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { eq } from "drizzle-orm";

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function PATCH(req: NextRequest, { params }: RouteParams) {
  const auth = await requireAccess({ anyNav: ["labs", "patients", "overview"] });
  if (!auth.ok) return auth.response;
  const operator = auth.operator;

  await ensureControlSchema();
  const { id } = await params;
  const labId = parseInt(id, 10);
  if (isNaN(labId)) {
    return NextResponse.json({ error: "Invalid lab ID" }, { status: 400 });
  }

  const body = (await req.json().catch(() => null)) as Record<
    string,
    unknown
  > | null;
  if (!body) {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const updates: Record<string, unknown> = {};
  if ("testName" in body && typeof body.testName === "string" && body.testName.trim()) {
    updates.testName = body.testName.trim();
  }
  if ("requestedBy" in body && typeof body.requestedBy === "string" && body.requestedBy.trim()) {
    updates.requestedBy = body.requestedBy.trim();
  }
  if ("result" in body) {
    updates.result =
      typeof body.result === "string" && body.result.trim()
        ? body.result.trim()
        : null;
  }
  if ("notes" in body) {
    updates.notes =
      typeof body.notes === "string" && body.notes.trim()
        ? body.notes.trim()
        : null;
  }
  if (
    body.status === "pending" ||
    body.status === "completed" ||
    body.status === "cancelled"
  ) {
    updates.status = body.status;
    if (body.status === "completed") {
      updates.timeCompleted = new Date();
    } else if (body.status === "pending") {
      updates.timeCompleted = null;
    }
  }

  if (Object.keys(updates).length === 0) {
    return NextResponse.json(
      { error: "No fields to update" },
      { status: 400 }
    );
  }

  const [updated] = await db
    .update(labInvestigations)
    .set(updates)
    .where(eq(labInvestigations.id, labId))
    .returning();

  if (!updated) {
    return NextResponse.json(
      { error: "Lab investigation not found" },
      { status: 404 }
    );
  }

  await logAudit({
    actor: operator,
    action: "lab.update",
    entityType: "lab",
    entityId: labId,
    summary: `Updated lab #${labId} (${updated.testName}) → status: ${updated.status}.`,
  });

  return NextResponse.json({ data: updated });
}

export async function DELETE(_req: NextRequest, { params }: RouteParams) {
  const auth = await requireAccess({ anyNav: ["labs", "patients"] });
  if (!auth.ok) return auth.response;
  const operator = auth.operator;

  await ensureControlSchema();
  const { id } = await params;
  const labId = parseInt(id, 10);
  if (isNaN(labId)) {
    return NextResponse.json({ error: "Invalid lab ID" }, { status: 400 });
  }

  const [deleted] = await db
    .delete(labInvestigations)
    .where(eq(labInvestigations.id, labId))
    .returning({ id: labInvestigations.id, testName: labInvestigations.testName });

  if (!deleted) {
    return NextResponse.json(
      { error: "Lab investigation not found" },
      { status: 404 }
    );
  }

  await logAudit({
    actor: operator,
    action: "lab.delete",
    entityType: "lab",
    entityId: labId,
    summary: `Deleted lab investigation #${labId} (${deleted.testName}).`,
  });

  return NextResponse.json({ data: { id: deleted.id } });
}
