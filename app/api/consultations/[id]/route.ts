import { NextRequest, NextResponse } from "next/server";
import { db, ensureControlSchema } from "@/lib/db";
import { consultations } from "@/lib/schema";
import { requireAccess } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { eq } from "drizzle-orm";

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function PATCH(req: NextRequest, { params }: RouteParams) {
  const auth = await requireAccess({ anyNav: ["consultations", "patients"] });
  if (!auth.ok) return auth.response;
  const operator = auth.operator;

  await ensureControlSchema();
  const { id } = await params;
  const consultId = parseInt(id, 10);
  if (isNaN(consultId)) {
    return NextResponse.json(
      { error: "Invalid consultation ID" },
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
  for (const field of ["symptoms", "diagnosis", "notes"] as const) {
    if (field in body) {
      const val = body[field];
      updates[field] =
        typeof val === "string" && val.trim() ? val.trim() : null;
    }
  }
  if (
    "doctorId" in body &&
    typeof body.doctorId === "string" &&
    body.doctorId.trim()
  ) {
    updates.doctorId = body.doctorId.trim();
  }
  if ("time" in body && body.time) {
    const d = new Date(String(body.time));
    if (!isNaN(d.getTime())) updates.time = d;
  }

  if (Object.keys(updates).length === 0) {
    return NextResponse.json(
      { error: "No fields to update" },
      { status: 400 }
    );
  }

  const [updated] = await db
    .update(consultations)
    .set(updates)
    .where(eq(consultations.id, consultId))
    .returning();

  if (!updated) {
    return NextResponse.json(
      { error: "Consultation not found" },
      { status: 404 }
    );
  }

  await logAudit({
    actor: operator,
    action: "consultation.update",
    entityType: "consultation",
    entityId: consultId,
    summary: `Updated consultation #${consultId}.`,
  });

  return NextResponse.json({ data: updated });
}

export async function DELETE(_req: NextRequest, { params }: RouteParams) {
  const auth = await requireAccess({ anyNav: ["consultations", "patients"] });
  if (!auth.ok) return auth.response;
  const operator = auth.operator;

  await ensureControlSchema();
  const { id } = await params;
  const consultId = parseInt(id, 10);
  if (isNaN(consultId)) {
    return NextResponse.json(
      { error: "Invalid consultation ID" },
      { status: 400 }
    );
  }

  const [deleted] = await db
    .delete(consultations)
    .where(eq(consultations.id, consultId))
    .returning({ id: consultations.id });

  if (!deleted) {
    return NextResponse.json(
      { error: "Consultation not found" },
      { status: 404 }
    );
  }

  await logAudit({
    actor: operator,
    action: "consultation.delete",
    entityType: "consultation",
    entityId: consultId,
    summary: `Deleted consultation #${consultId}.`,
  });

  return NextResponse.json({ data: { id: deleted.id } });
}
