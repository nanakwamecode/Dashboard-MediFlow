import { NextRequest, NextResponse } from "next/server";
import { db, ensureControlSchema } from "@/lib/db";
import {
  auditLogs,
  consultations,
  labInvestigations,
  patients,
  prescriptions,
  vitals,
} from "@/lib/schema";
import { requireAccess } from "@/lib/auth";
import { desc, eq } from "drizzle-orm";

export async function GET(req: NextRequest) {
  const auth = await requireAccess({ anyNav: ["audit"] });
  if (!auth.ok) return auth.response;
  const operator = auth.operator;

  await ensureControlSchema();
  const limitParam = parseInt(req.nextUrl.searchParams.get("limit") || "150", 10);
  const limit = isNaN(limitParam) ? 150 : Math.min(Math.max(limitParam, 10), 500);

  const [audits, allVitals, allConsults, allLabs, allRx] = await Promise.all([
    db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(limit),
    db
      .select({
        id: vitals.id,
        patientId: vitals.patientId,
        time: vitals.time,
        sys: vitals.sys,
        dia: vitals.dia,
        pulse: vitals.pulse,
        temperature: vitals.temperature,
        ptName: patients.name,
        ptOpd: patients.opdNumber,
      })
      .from(vitals)
      .innerJoin(patients, eq(vitals.patientId, patients.id))
      .orderBy(desc(vitals.time))
      .limit(120),
    db
      .select({
        id: consultations.id,
        patientId: consultations.patientId,
        time: consultations.time,
        doctorId: consultations.doctorId,
        diagnosis: consultations.diagnosis,
        ptName: patients.name,
        ptOpd: patients.opdNumber,
      })
      .from(consultations)
      .innerJoin(patients, eq(consultations.patientId, patients.id))
      .orderBy(desc(consultations.time))
      .limit(120),
    db
      .select({
        id: labInvestigations.id,
        patientId: labInvestigations.patientId,
        timeRequested: labInvestigations.timeRequested,
        testName: labInvestigations.testName,
        status: labInvestigations.status,
        requestedBy: labInvestigations.requestedBy,
        ptName: patients.name,
        ptOpd: patients.opdNumber,
      })
      .from(labInvestigations)
      .innerJoin(patients, eq(labInvestigations.patientId, patients.id))
      .orderBy(desc(labInvestigations.timeRequested))
      .limit(120),
    db
      .select({
        id: prescriptions.id,
        patientId: prescriptions.patientId,
        timePrescribed: prescriptions.timePrescribed,
        medication: prescriptions.medication,
        dosage: prescriptions.dosage,
        status: prescriptions.status,
        prescribedBy: prescriptions.prescribedBy,
        ptName: patients.name,
        ptOpd: patients.opdNumber,
      })
      .from(prescriptions)
      .innerJoin(patients, eq(prescriptions.patientId, patients.id))
      .orderBy(desc(prescriptions.timePrescribed))
      .limit(120),
  ]);

  const clinicalFeed = [
    ...allVitals.map((v) => ({
      uid: `v-${v.id}`,
      type: "Vitals" as const,
      time: new Date(v.time).toISOString(),
      patientId: v.patientId,
      ptName: v.ptName,
      ptOpd: v.ptOpd,
      title: `BP ${v.sys ?? "-"}/${v.dia ?? "-"} mmHg · Pulse ${v.pulse ?? "-"} bpm · Temp ${v.temperature ?? "-"} °C`,
      subtitle: "Vitals recording",
    })),
    ...allConsults.map((c) => ({
      uid: `c-${c.id}`,
      type: "Consultation" as const,
      time: new Date(c.time).toISOString(),
      patientId: c.patientId,
      ptName: c.ptName,
      ptOpd: c.ptOpd,
      title: c.diagnosis ? `Dx: ${c.diagnosis}` : "Consultation encounter logged",
      subtitle: `Clinician: ${c.doctorId}`,
    })),
    ...allLabs.map((l) => ({
      uid: `l-${l.id}`,
      type: "Lab" as const,
      time: new Date(l.timeRequested).toISOString(),
      patientId: l.patientId,
      ptName: l.ptName,
      ptOpd: l.ptOpd,
      title: `${l.testName} (${l.status})`,
      subtitle: `Ordered by ${l.requestedBy}`,
    })),
    ...allRx.map((r) => ({
      uid: `r-${r.id}`,
      type: "Prescription" as const,
      time: new Date(r.timePrescribed).toISOString(),
      patientId: r.patientId,
      ptName: r.ptName,
      ptOpd: r.ptOpd,
      title: `${r.medication} · ${r.dosage} (${r.status})`,
      subtitle: `Prescribed by ${r.prescribedBy}`,
    })),
  ].sort((a, b) => new Date(b.time).getTime() - new Date(a.time).getTime());

  return NextResponse.json({
    data: {
      auditLogs: operator.allowedTabs.includes("tab:audit_governance")
        ? audits
        : [],
      clinicalFeed: operator.allowedTabs.includes("tab:audit_clinical")
        ? clinicalFeed
        : [],
    },
  });
}
