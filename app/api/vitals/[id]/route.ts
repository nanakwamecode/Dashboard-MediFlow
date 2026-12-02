import { NextRequest, NextResponse } from "next/server";
import { db, ensureControlSchema } from "@/lib/db";
import { vitals } from "@/lib/schema";
import { requireAccess } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { calculateBmi } from "@/lib/clinical";
import { eq } from "drizzle-orm";

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function PATCH(req: NextRequest, { params }: RouteParams) {
  const auth = await requireAccess({ anyNav: ["vitals", "patients"] });
  if (!auth.ok) return auth.response;
  const operator = auth.operator;

  await ensureControlSchema();
  const { id } = await params;
  const vitalId = parseInt(id, 10);
  if (isNaN(vitalId)) {
    return NextResponse.json({ error: "Invalid vital ID" }, { status: 400 });
  }

  const body = (await req.json().catch(() => null)) as Record<
    string,
    unknown
  > | null;
  if (!body) {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const [existing] = await db
    .select()
    .from(vitals)
    .where(eq(vitals.id, vitalId))
    .limit(1);

  if (!existing) {
    return NextResponse.json(
      { error: "Vital record not found" },
      { status: 404 }
    );
  }

  const numOrNull = (key: string) => {
    if (!(key in body)) return undefined;
    const val = body[key];
    if (val === null || val === "") return null;
    const parsed = Number(val);
    return isNaN(parsed) ? null : parsed;
  };

  const nextWeight =
    numOrNull("weight") !== undefined ? numOrNull("weight")! : existing.weight;
  const nextHeight =
    numOrNull("height") !== undefined ? numOrNull("height")! : existing.height;
  const computedBmi = calculateBmi(nextWeight, nextHeight);

  const updates: Record<string, unknown> = {};
  for (const field of [
    "sys",
    "dia",
    "pulse",
    "temperature",
    "respiratoryRate",
    "weight",
    "height",
  ] as const) {
    const val = numOrNull(field);
    if (val !== undefined) updates[field] = val;
  }

  if ("bmi" in body) {
    updates.bmi = numOrNull("bmi") ?? computedBmi;
  } else if ("weight" in body || "height" in body) {
    updates.bmi = computedBmi;
  }

  if ("notes" in body) {
    updates.notes =
      typeof body.notes === "string" && body.notes.trim()
        ? body.notes.trim()
        : null;
  }

  if ("time" in body && body.time) {
    const d = new Date(String(body.time));
    if (!isNaN(d.getTime())) updates.time = d;
  }

  const [updated] = await db
    .update(vitals)
    .set(updates)
    .where(eq(vitals.id, vitalId))
    .returning();

  await logAudit({
    actor: operator,
    action: "vitals.update",
    entityType: "vitals",
    entityId: vitalId,
    summary: `Edited vitals entry #${vitalId}.`,
    details: { fields: Object.keys(updates) },
  });

  return NextResponse.json({ data: updated });
}

export async function DELETE(_req: NextRequest, { params }: RouteParams) {
  const auth = await requireAccess({ anyNav: ["vitals", "patients"] });
  if (!auth.ok) return auth.response;
  const operator = auth.operator;

  await ensureControlSchema();
  const { id } = await params;
  const vitalId = parseInt(id, 10);
  if (isNaN(vitalId)) {
    return NextResponse.json({ error: "Invalid vital ID" }, { status: 400 });
  }

  const [deleted] = await db
    .delete(vitals)
    .where(eq(vitals.id, vitalId))
    .returning({ id: vitals.id });

  if (!deleted) {
    return NextResponse.json(
      { error: "Vital record not found" },
      { status: 404 }
    );
  }

  await logAudit({
    actor: operator,
    action: "vitals.delete",
    entityType: "vitals",
    entityId: vitalId,
    summary: `Deleted vitals entry #${vitalId}.`,
  });

  return NextResponse.json({ data: { id: deleted.id } });
}
