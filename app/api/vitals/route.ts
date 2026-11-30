import { NextRequest, NextResponse } from "next/server";
import { db, ensureControlSchema } from "@/lib/db";
import { patients, vitals } from "@/lib/schema";
import { requireOperator } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { calculateBmi } from "@/lib/clinical";
import { desc, eq } from "drizzle-orm";

export async function GET(req: NextRequest) {
  const operator = await requireOperator();
  if (!operator) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await ensureControlSchema();
  const patientId = req.nextUrl.searchParams.get("patientId")?.trim();

  const query = db
    .select({
      id: vitals.id,
      patientId: vitals.patientId,
      time: vitals.time,
      sys: vitals.sys,
      dia: vitals.dia,
      pulse: vitals.pulse,
      temperature: vitals.temperature,
      respiratoryRate: vitals.respiratoryRate,
      weight: vitals.weight,
      height: vitals.height,
      bmi: vitals.bmi,
      notes: vitals.notes,
      ptName: patients.name,
      ptOpd: patients.opdNumber,
    })
    .from(vitals)
    .innerJoin(patients, eq(vitals.patientId, patients.id));

  const rows = patientId
    ? await query.where(eq(vitals.patientId, patientId)).orderBy(desc(vitals.time))
    : await query.orderBy(desc(vitals.time));

  return NextResponse.json({ data: rows });
}

export async function POST(req: NextRequest) {
  const operator = await requireOperator();
  if (!operator) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await ensureControlSchema();
  const body = (await req.json().catch(() => null)) as Record<
    string,
    unknown
  > | null;
  if (!body) {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const patientId =
    typeof body.patientId === "string" ? body.patientId.trim() : "";
  if (!patientId) {
    return NextResponse.json(
      { error: "patientId is required" },
      { status: 400 }
    );
  }

  const [pt] = await db
    .select({ id: patients.id, name: patients.name })
    .from(patients)
    .where(eq(patients.id, patientId))
    .limit(1);

  if (!pt) {
    return NextResponse.json({ error: "Patient not found" }, { status: 404 });
  }

  const num = (v: unknown) =>
    typeof v === "number" && !isNaN(v) ? v : null;

  const weightVal = num(body.weight);
  let heightVal = num(body.height);
  if (!heightVal) {
    const prev = await db
      .select({ height: vitals.height })
      .from(vitals)
      .where(eq(vitals.patientId, patientId))
      .orderBy(desc(vitals.time));
    const known = prev.find((r) => r.height && r.height > 0);
    if (known?.height) heightVal = known.height;
  }

  const bmiVal = num(body.bmi) ?? calculateBmi(weightVal, heightVal);

  const [created] = await db
    .insert(vitals)
    .values({
      patientId,
      time: body.time ? new Date(String(body.time)) : new Date(),
      sys: num(body.sys),
      dia: num(body.dia),
      pulse: num(body.pulse),
      temperature: num(body.temperature),
      respiratoryRate: num(body.respiratoryRate),
      weight: weightVal,
      height: heightVal,
      bmi: bmiVal,
      notes:
        typeof body.notes === "string" ? body.notes.trim() || null : null,
    })
    .returning();

  await logAudit({
    actor: operator,
    action: "vitals.create",
    entityType: "vitals",
    entityId: created.id,
    summary: `Logged vitals for ${pt.name}${created.sys && created.dia ? ` (BP ${created.sys}/${created.dia})` : ""}.`,
  });

  return NextResponse.json({ data: created }, { status: 201 });
}
