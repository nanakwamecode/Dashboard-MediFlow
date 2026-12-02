import { NextRequest, NextResponse } from "next/server";
import { db, ensureControlSchema } from "@/lib/db";
import {
  consultations,
  labInvestigations,
  patients,
  prescriptions,
  vitals,
} from "@/lib/schema";
import { requireAccess } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { desc, eq } from "drizzle-orm";

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function GET(_req: NextRequest, { params }: RouteParams) {
  const auth = await requireAccess({ anyNav: ["patients"] });
  if (!auth.ok) return auth.response;
  const operator = auth.operator;

  await ensureControlSchema();
  const { id } = await params;

  const [patient] = await db
    .select()
    .from(patients)
    .where(eq(patients.id, id))
    .limit(1);

  if (!patient) {
    return NextResponse.json({ error: "Patient not found" }, { status: 404 });
  }

  const [ptVitals, ptConsults, ptLabs, ptRx] = await Promise.all([
    db
      .select()
      .from(vitals)
      .where(eq(vitals.patientId, id))
      .orderBy(desc(vitals.time)),
    db
      .select()
      .from(consultations)
      .where(eq(consultations.patientId, id))
      .orderBy(desc(consultations.time)),
    db
      .select()
      .from(labInvestigations)
      .where(eq(labInvestigations.patientId, id))
      .orderBy(desc(labInvestigations.timeRequested)),
    db
      .select()
      .from(prescriptions)
      .where(eq(prescriptions.patientId, id))
      .orderBy(desc(prescriptions.timePrescribed)),
  ]);

  return NextResponse.json({
    data: {
      patient,
      vitals: operator.allowedTabs.includes("tab:patient_vitals")
        ? ptVitals
        : [],
      consultations: operator.allowedTabs.includes("tab:patient_consultations")
        ? ptConsults
        : [],
      labs: operator.allowedTabs.includes("tab:patient_labs") ? ptLabs : [],
      prescriptions: operator.allowedTabs.includes("tab:patient_pharmacy")
        ? ptRx
        : [],
    },
  });
}

export async function PATCH(req: NextRequest, { params }: RouteParams) {
  const auth = await requireAccess({ anyNav: ["patients"] });
  if (!auth.ok) return auth.response;
  const operator = auth.operator;

  await ensureControlSchema();
  const { id } = await params;

  const body = (await req.json().catch(() => null)) as Record<
    string,
    unknown
  > | null;
  if (!body) {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const updates: Record<string, string | null> = {};
  const fields = [
    "name",
    "opdNumber",
    "age",
    "phone",
    "town",
    "gender",
    "dob",
    "notes",
  ] as const;

  for (const field of fields) {
    if (field in body) {
      const val = body[field];
      updates[field] =
        typeof val === "string" && val.trim() ? val.trim() : null;
    }
  }

  if ("name" in updates && !updates.name) {
    return NextResponse.json(
      { error: "Patient name cannot be empty" },
      { status: 400 }
    );
  }

  if (Object.keys(updates).length === 0) {
    return NextResponse.json(
      { error: "No fields to update" },
      { status: 400 }
    );
  }

  const [updated] = await db
    .update(patients)
    .set(updates)
    .where(eq(patients.id, id))
    .returning();

  if (!updated) {
    return NextResponse.json({ error: "Patient not found" }, { status: 404 });
  }

  await logAudit({
    actor: operator,
    action: "patient.update",
    entityType: "patient",
    entityId: updated.id,
    summary: `Updated patient record for ${updated.name}.`,
    details: { fields: Object.keys(updates) },
  });

  return NextResponse.json({ data: updated });
}

export async function DELETE(_req: NextRequest, { params }: RouteParams) {
  const auth = await requireAccess({ anyNav: ["patients"] });
  if (!auth.ok) return auth.response;
  const operator = auth.operator;

  await ensureControlSchema();
  const { id } = await params;

  const [deleted] = await db
    .delete(patients)
    .where(eq(patients.id, id))
    .returning({ id: patients.id, name: patients.name });

  if (!deleted) {
    return NextResponse.json({ error: "Patient not found" }, { status: 404 });
  }

  await logAudit({
    actor: operator,
    action: "patient.delete",
    entityType: "patient",
    entityId: deleted.id,
    summary: `Deleted patient ${deleted.name} and all cascaded clinical records.`,
  });

  return NextResponse.json({ data: { id: deleted.id } });
}
