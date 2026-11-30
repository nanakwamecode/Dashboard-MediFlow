import { NextRequest, NextResponse } from "next/server";
import { db, ensureControlSchema } from "@/lib/db";
import { labInvestigations, patients } from "@/lib/schema";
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
      id: labInvestigations.id,
      patientId: labInvestigations.patientId,
      timeRequested: labInvestigations.timeRequested,
      timeCompleted: labInvestigations.timeCompleted,
      requestedBy: labInvestigations.requestedBy,
      testName: labInvestigations.testName,
      status: labInvestigations.status,
      result: labInvestigations.result,
      notes: labInvestigations.notes,
      ptName: patients.name,
      ptOpd: patients.opdNumber,
      ptAge: patients.age,
      ptGender: patients.gender,
    })
    .from(labInvestigations)
    .innerJoin(patients, eq(labInvestigations.patientId, patients.id));

  const rows = patientId
    ? await query
        .where(eq(labInvestigations.patientId, patientId))
        .orderBy(desc(labInvestigations.timeRequested))
    : await query.orderBy(desc(labInvestigations.timeRequested));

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
  const requestedBy =
    typeof body.requestedBy === "string" && body.requestedBy.trim()
      ? body.requestedBy.trim()
      : operator.displayName;
  const notes =
    typeof body.notes === "string" && body.notes.trim()
      ? body.notes.trim()
      : null;

  const testNames: string[] = Array.isArray(body.testNames)
    ? body.testNames
        .filter((t): t is string => typeof t === "string" && !!t.trim())
        .map((t) => t.trim())
    : typeof body.testName === "string" && body.testName.trim()
      ? [body.testName.trim()]
      : [];

  if (!patientId || testNames.length === 0) {
    return NextResponse.json(
      { error: "patientId and at least one testName are required" },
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

  const created = await db
    .insert(labInvestigations)
    .values(
      testNames.map((testName) => ({
        patientId,
        testName,
        requestedBy,
        notes,
        timeRequested: body.timeRequested
          ? new Date(String(body.timeRequested))
          : new Date(),
      }))
    )
    .returning();

  await logAudit({
    actor: operator,
    action: "lab.create",
    entityType: "lab",
    entityId: created.map((c) => c.id).join(","),
    summary: `Ordered ${created.length} lab test(s) for ${pt.name}: ${testNames.join(", ")}.`,
  });

  return NextResponse.json({ data: created }, { status: 201 });
}
