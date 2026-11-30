import { NextRequest, NextResponse } from "next/server";
import { db, ensureControlSchema } from "@/lib/db";
import { patients, prescriptions } from "@/lib/schema";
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
      id: prescriptions.id,
      patientId: prescriptions.patientId,
      timePrescribed: prescriptions.timePrescribed,
      timeDispensed: prescriptions.timeDispensed,
      prescribedBy: prescriptions.prescribedBy,
      medication: prescriptions.medication,
      dosage: prescriptions.dosage,
      instructions: prescriptions.instructions,
      status: prescriptions.status,
      ptName: patients.name,
      ptOpd: patients.opdNumber,
    })
    .from(prescriptions)
    .innerJoin(patients, eq(prescriptions.patientId, patients.id));

  const rows = patientId
    ? await query
        .where(eq(prescriptions.patientId, patientId))
        .orderBy(desc(prescriptions.timePrescribed))
    : await query.orderBy(desc(prescriptions.timePrescribed));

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
  const medication =
    typeof body.medication === "string" ? body.medication.trim() : "";
  const dosage = typeof body.dosage === "string" ? body.dosage.trim() : "";
  const instructions =
    typeof body.instructions === "string" ? body.instructions.trim() : "";
  const prescribedBy =
    typeof body.prescribedBy === "string" && body.prescribedBy.trim()
      ? body.prescribedBy.trim()
      : operator.displayName;

  if (!patientId || !medication || !dosage || !instructions) {
    return NextResponse.json(
      {
        error:
          "patientId, medication, dosage, and instructions are required.",
      },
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
    .insert(prescriptions)
    .values({
      patientId,
      prescribedBy,
      medication,
      dosage,
      instructions,
      status:
        body.status === "dispensed" ? "dispensed" : "pending",
      timeDispensed: body.status === "dispensed" ? new Date() : null,
    })
    .returning();

  await logAudit({
    actor: operator,
    action: "prescription.create",
    entityType: "prescription",
    entityId: created.id,
    summary: `Issued Rx for ${pt.name}: ${medication} (${dosage}).`,
  });

  return NextResponse.json({ data: created }, { status: 201 });
}
