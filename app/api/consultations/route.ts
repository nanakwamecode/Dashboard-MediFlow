import { NextRequest, NextResponse } from "next/server";
import { db, ensureControlSchema } from "@/lib/db";
import { consultations, patients } from "@/lib/schema";
import { requireOperator } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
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
      id: consultations.id,
      patientId: consultations.patientId,
      time: consultations.time,
      doctorId: consultations.doctorId,
      symptoms: consultations.symptoms,
      diagnosis: consultations.diagnosis,
      notes: consultations.notes,
      ptName: patients.name,
      ptOpd: patients.opdNumber,
    })
    .from(consultations)
    .innerJoin(patients, eq(consultations.patientId, patients.id));

  const rows = patientId
    ? await query
        .where(eq(consultations.patientId, patientId))
        .orderBy(desc(consultations.time))
    : await query.orderBy(desc(consultations.time));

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
  const doctorId =
    typeof body.doctorId === "string" && body.doctorId.trim()
      ? body.doctorId.trim()
      : operator.displayName;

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

  const [created] = await db
    .insert(consultations)
    .values({
      patientId,
      time: body.time ? new Date(String(body.time)) : new Date(),
      doctorId,
      symptoms:
        typeof body.symptoms === "string" ? body.symptoms.trim() || null : null,
      diagnosis:
        typeof body.diagnosis === "string"
          ? body.diagnosis.trim() || null
          : null,
      notes:
        typeof body.notes === "string" ? body.notes.trim() || null : null,
    })
    .returning();

  await logAudit({
    actor: operator,
    action: "consultation.create",
    entityType: "consultation",
    entityId: created.id,
    summary: `Recorded consultation for ${pt.name} by ${doctorId}.`,
  });

  return NextResponse.json({ data: created }, { status: 201 });
}
