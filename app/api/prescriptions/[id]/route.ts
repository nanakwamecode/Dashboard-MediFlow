import { NextRequest, NextResponse } from "next/server";
import { db, ensureControlSchema } from "@/lib/db";
import { prescriptions } from "@/lib/schema";
import { requireAccess } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { eq } from "drizzle-orm";

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function PATCH(req: NextRequest, { params }: RouteParams) {
  const auth = await requireAccess({ anyNav: ["pharmacy", "patients", "overview"] });
  if (!auth.ok) return auth.response;
  const operator = auth.operator;

  await ensureControlSchema();
  const { id } = await params;
  const rxId = parseInt(id, 10);
  if (isNaN(rxId)) {
    return NextResponse.json(
      { error: "Invalid prescription ID" },
      { status: 400 }
    );
  }

  const body = (await req.json().catch(() => null)) as Record<
    string,
    unknown
  > | null;
  if (!body) {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const updates: Record<string, unknown> = {};
  for (const field of [
    "medication",
    "dosage",
    "instructions",
    "prescribedBy",
  ] as const) {
    if (field in body && typeof body[field] === "string" && body[field].trim()) {
      updates[field] = body[field].trim();
    }
  }

  if (
    body.status === "pending" ||
    body.status === "dispensed" ||
    body.status === "cancelled"
  ) {
    updates.status = body.status;
    if (body.status === "dispensed") {
      updates.timeDispensed = new Date();
    } else if (body.status === "pending") {
      updates.timeDispensed = null;
    }
  }

  if (Object.keys(updates).length === 0) {
    return NextResponse.json(
      { error: "No fields to update" },
      { status: 400 }
    );
  }

  const [updated] = await db
    .update(prescriptions)
    .set(updates)
    .where(eq(prescriptions.id, rxId))
    .returning();

  if (!updated) {
    return NextResponse.json(
      { error: "Prescription not found" },
      { status: 404 }
    );
  }

  await logAudit({
    actor: operator,
    action: "prescription.update",
    entityType: "prescription",
    entityId: rxId,
    summary: `Updated Rx #${rxId} (${updated.medication}) → status: ${updated.status}.`,
  });

  return NextResponse.json({ data: updated });
}

export async function DELETE(_req: NextRequest, { params }: RouteParams) {
  const auth = await requireAccess({ anyNav: ["pharmacy", "patients"] });
  if (!auth.ok) return auth.response;
  const operator = auth.operator;

  await ensureControlSchema();
  const { id } = await params;
  const rxId = parseInt(id, 10);
  if (isNaN(rxId)) {
    return NextResponse.json(
      { error: "Invalid prescription ID" },
      { status: 400 }
    );
  }

  const [deleted] = await db
    .delete(prescriptions)
    .where(eq(prescriptions.id, rxId))
    .returning({ id: prescriptions.id, medication: prescriptions.medication });

  if (!deleted) {
    return NextResponse.json(
      { error: "Prescription not found" },
      { status: 404 }
    );
  }

  await logAudit({
    actor: operator,
    action: "prescription.delete",
    entityType: "prescription",
    entityId: rxId,
    summary: `Deleted Rx #${rxId} (${deleted.medication}).`,
  });

  return NextResponse.json({ data: { id: deleted.id } });
}
