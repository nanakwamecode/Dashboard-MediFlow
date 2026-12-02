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
import { calculateBmi } from "@/lib/clinical";
import { desc, ilike, or } from "drizzle-orm";

export async function GET(req: NextRequest) {
  const auth = await requireAccess({
    anyNav: ["patients", "vitals", "consultations", "labs", "pharmacy", "overview"],
  });
  if (!auth.ok) return auth.response;

  await ensureControlSchema();
  const search = req.nextUrl.searchParams.get("search")?.trim();

  const [rows, allVitals, allConsults, allLabs, allRx] = await Promise.all([
    search
      ? db
          .select()
          .from(patients)
          .where(
            or(
              ilike(patients.name, `%${search}%`),
              ilike(patients.opdNumber, `%${search}%`),
              ilike(patients.phone, `%${search}%`),
              ilike(patients.town, `%${search}%`)
            )
          )
          .orderBy(desc(patients.createdAt))
      : db.select().from(patients).orderBy(desc(patients.createdAt)),
    db.select().from(vitals).orderBy(desc(vitals.time)),
    db.select({ patientId: consultations.patientId }).from(consultations),
    db
      .select({
        patientId: labInvestigations.patientId,
        status: labInvestigations.status,
      })
      .from(labInvestigations),
    db
      .select({
        patientId: prescriptions.patientId,
        status: prescriptions.status,
      })
      .from(prescriptions),
  ]);

  const vitalsCount = new Map<string, number>();
  const latestVitals = new Map<
    string,
    { sys: number | null; dia: number | null; pulse: number | null; time: string }
  >();
  for (const v of allVitals) {
    vitalsCount.set(v.patientId, (vitalsCount.get(v.patientId) ?? 0) + 1);
    if (!latestVitals.has(v.patientId)) {
      latestVitals.set(v.patientId, {
        sys: v.sys,
        dia: v.dia,
        pulse: v.pulse,
        time: new Date(v.time).toISOString(),
      });
    }
  }

  const consultCount = new Map<string, number>();
  for (const c of allConsults) {
    consultCount.set(c.patientId, (consultCount.get(c.patientId) ?? 0) + 1);
  }

  const labStats = new Map<string, { total: number; pending: number }>();
  for (const l of allLabs) {
    const cur = labStats.get(l.patientId) ?? { total: 0, pending: 0 };
    cur.total += 1;
    if (l.status === "pending") cur.pending += 1;
    labStats.set(l.patientId, cur);
  }

  const rxStats = new Map<string, { total: number; pending: number }>();
  for (const r of allRx) {
    const cur = rxStats.get(r.patientId) ?? { total: 0, pending: 0 };
    cur.total += 1;
    if (r.status === "pending") cur.pending += 1;
    rxStats.set(r.patientId, cur);
  }

  const enriched = rows.map((p) => ({
    ...p,
    vitalsCount: vitalsCount.get(p.id) ?? 0,
    consultationsCount: consultCount.get(p.id) ?? 0,
    labsTotal: labStats.get(p.id)?.total ?? 0,
    pendingLabs: labStats.get(p.id)?.pending ?? 0,
    prescriptionsTotal: rxStats.get(p.id)?.total ?? 0,
    pendingPrescriptions: rxStats.get(p.id)?.pending ?? 0,
    latestVitals: latestVitals.get(p.id) ?? null,
  }));

  return NextResponse.json({ data: enriched });
}

export async function POST(req: NextRequest) {
  const auth = await requireAccess({ anyNav: ["patients", "overview"] });
  if (!auth.ok) return auth.response;
  const operator = auth.operator;

  await ensureControlSchema();
  const body = (await req.json().catch(() => null)) as Record<
    string,
    unknown
  > | null;
  if (!body) {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const name = typeof body.name === "string" ? body.name.trim() : "";
  if (!name) {
    return NextResponse.json(
      { error: "Patient name is required" },
      { status: 400 }
    );
  }

  const cleanStr = (v: unknown) =>
    typeof v === "string" && v.trim() ? v.trim() : null;

  const [created] = await db
    .insert(patients)
    .values({
      name,
      opdNumber: cleanStr(body.opdNumber),
      age: cleanStr(body.age),
      phone: cleanStr(body.phone),
      town: cleanStr(body.town),
      gender: cleanStr(body.gender),
      dob: cleanStr(body.dob),
      notes: cleanStr(body.notes),
    })
    .returning();

  // Optional initial vitals
  const iv = body.initialVitals as Record<string, unknown> | undefined;
  if (iv && typeof iv === "object") {
    const num = (k: string) =>
      typeof iv[k] === "number" && !isNaN(iv[k] as number)
        ? (iv[k] as number)
        : null;
    const sys = num("sys");
    const dia = num("dia");
    const pulse = num("pulse");
    const temperature = num("temperature");
    const respiratoryRate = num("respiratoryRate");
    const weight = num("weight");
    const height = num("height");
    const bmi = num("bmi") ?? calculateBmi(weight, height);
    if (
      sys !== null ||
      dia !== null ||
      pulse !== null ||
      temperature !== null ||
      respiratoryRate !== null ||
      weight !== null ||
      height !== null
    ) {
      await db.insert(vitals).values({
        patientId: created.id,
        sys,
        dia,
        pulse,
        temperature,
        respiratoryRate,
        weight,
        height,
        bmi,
        notes: cleanStr(iv.notes),
      });
    }
  }

  await logAudit({
    actor: operator,
    action: "patient.create",
    entityType: "patient",
    entityId: created.id,
    summary: `Registered patient ${created.name}${created.opdNumber ? ` (${created.opdNumber})` : ""}.`,
  });

  return NextResponse.json({ data: created }, { status: 201 });
}
