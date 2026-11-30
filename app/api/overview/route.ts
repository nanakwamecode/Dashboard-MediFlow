import { NextResponse } from "next/server";
import { db, ensureControlSchema, sql } from "@/lib/db";
import {
  auditLogs,
  clinicSettings,
  consultations,
  labInvestigations,
  otpCodes,
  patients,
  prescriptions,
  staffProfiles,
  users,
  vitals,
} from "@/lib/schema";
import { requireOperator } from "@/lib/auth";
import { classifyBp, classifyPulse, classifyTemp } from "@/lib/clinical";
import { desc, eq } from "drizzle-orm";

export async function GET() {
  const operator = await requireOperator();
  if (!operator) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const start = Date.now();
  await ensureControlSchema();

  const [
    allPatients,
    allUsers,
    allProfiles,
    allVitals,
    allConsultations,
    allLabs,
    allPrescriptions,
    allOtps,
    recentAudit,
    settingsRows,
  ] = await Promise.all([
    db.select().from(patients).orderBy(desc(patients.createdAt)),
    db
      .select({
        id: users.id,
        username: users.username,
        displayName: users.displayName,
        phone: users.phone,
        createdAt: users.createdAt,
      })
      .from(users)
      .orderBy(desc(users.createdAt)),
    db.select().from(staffProfiles),
    db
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
      .innerJoin(patients, eq(vitals.patientId, patients.id))
      .orderBy(desc(vitals.time)),
    db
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
      .innerJoin(patients, eq(consultations.patientId, patients.id))
      .orderBy(desc(consultations.time)),
    db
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
      })
      .from(labInvestigations)
      .innerJoin(patients, eq(labInvestigations.patientId, patients.id))
      .orderBy(desc(labInvestigations.timeRequested)),
    db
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
      .innerJoin(patients, eq(prescriptions.patientId, patients.id))
      .orderBy(desc(prescriptions.timePrescribed)),
    db.select().from(otpCodes).orderBy(desc(otpCodes.createdAt)),
    db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(15),
    db
      .select()
      .from(clinicSettings)
      .where(eq(clinicSettings.id, "default"))
      .limit(1),
  ]);

  await sql`SELECT 1`;
  const latencyMs = Date.now() - start;

  const now = new Date();
  const todayKey = now.toISOString().slice(0, 10);

  // BP distribution & Clinical alerts
  const bpDist = { Normal: 0, Elevated: 0, High: 0, Crisis: 0 };
  let febrileCount = 0;
  let tachyCount = 0;
  const clinicalAlerts: Array<{
    id: number;
    patientId: string;
    ptName: string;
    ptOpd: string | null;
    time: string;
    severity: "critical" | "warning";
    reasons: string[];
    bp?: string;
    temp?: number | null;
    pulse?: number | null;
  }> = [];

  for (const v of allVitals) {
    const reasons: string[] = [];
    let severity: "critical" | "warning" = "warning";

    if (v.sys != null && v.dia != null) {
      const cat = classifyBp(v.sys, v.dia);
      bpDist[cat.label] += 1;
      if (cat.label === "Crisis") {
        reasons.push(`BP Crisis ${v.sys}/${v.dia}`);
        severity = "critical";
      } else if (cat.label === "High") {
        reasons.push(`High BP ${v.sys}/${v.dia}`);
      }
    }
    if (v.temperature != null) {
      const t = classifyTemp(v.temperature);
      if (t.alert) {
        febrileCount += 1;
        reasons.push(`${t.label} (${v.temperature}°C)`);
        if (v.temperature >= 39) severity = "critical";
      }
    }
    if (v.pulse != null) {
      const p = classifyPulse(v.pulse);
      if (p.alert) {
        tachyCount += 1;
        reasons.push(`${p.label} (${v.pulse} bpm)`);
      }
    }

    if (reasons.length > 0 && clinicalAlerts.length < 15) {
      clinicalAlerts.push({
        id: v.id,
        patientId: v.patientId,
        ptName: v.ptName,
        ptOpd: v.ptOpd,
        time: new Date(v.time).toISOString(),
        severity,
        reasons,
        bp: v.sys != null && v.dia != null ? `${v.sys}/${v.dia}` : undefined,
        temp: v.temperature,
        pulse: v.pulse,
      });
    }
  }

  // 14-day series
  const daysMap = new Map<
    string,
    {
      date: string;
      label: string;
      vitals: number;
      consultations: number;
      labs: number;
      prescriptions: number;
    }
  >();

  for (let i = 13; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(d.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    const label = d.toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
    });
    daysMap.set(key, {
      date: key,
      label,
      vitals: 0,
      consultations: 0,
      labs: 0,
      prescriptions: 0,
    });
  }

  for (const v of allVitals) {
    const k = new Date(v.time).toISOString().slice(0, 10);
    const entry = daysMap.get(k);
    if (entry) entry.vitals += 1;
  }
  for (const c of allConsultations) {
    const k = new Date(c.time).toISOString().slice(0, 10);
    const entry = daysMap.get(k);
    if (entry) entry.consultations += 1;
  }
  for (const l of allLabs) {
    const k = new Date(l.timeRequested).toISOString().slice(0, 10);
    const entry = daysMap.get(k);
    if (entry) entry.labs += 1;
  }
  for (const r of allPrescriptions) {
    const k = new Date(r.timePrescribed).toISOString().slice(0, 10);
    const entry = daysMap.get(k);
    if (entry) entry.prescriptions += 1;
  }

  // Frequency tallies
  const countMap = (items: Array<string | null | undefined>) => {
    const map = new Map<string, number>();
    for (const item of items) {
      const clean = item?.trim();
      if (!clean) continue;
      map.set(clean, (map.get(clean) ?? 0) + 1);
    }
    return Array.from(map.entries())
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 6);
  };

  const pendingLabs = allLabs.filter((l) => l.status === "pending");
  const completedLabs = allLabs.filter((l) => l.status === "completed");
  const cancelledLabs = allLabs.filter((l) => l.status === "cancelled");

  const pendingRx = allPrescriptions.filter((p) => p.status === "pending");
  const dispensedRx = allPrescriptions.filter((p) => p.status === "dispensed");
  const cancelledRx = allPrescriptions.filter((p) => p.status === "cancelled");

  const profileMap = new Map(allProfiles.map((p) => [p.userId, p]));
  const suspendedUsers = allUsers.filter(
    (u) => profileMap.get(u.id)?.status === "suspended"
  ).length;

  const activeOtps = allOtps.filter(
    (o) => o.used === 0 && new Date(o.expiresAt) > now
  ).length;

  const todayConsults = allConsultations.filter(
    (c) => new Date(c.time).toISOString().slice(0, 10) === todayKey
  ).length;

  const todayVitals = allVitals.filter(
    (v) => new Date(v.time).toISOString().slice(0, 10) === todayKey
  ).length;

  return NextResponse.json({
    data: {
      stats: {
        totalPatients: allPatients.length,
        totalUsers: allUsers.length,
        activeUsers: allUsers.length - suspendedUsers,
        suspendedUsers,
        totalVitals: allVitals.length,
        todayVitals,
        crisisVitals: bpDist.Crisis,
        highBpVitals: bpDist.High,
        febrileVitals: febrileCount,
        tachyVitals: tachyCount,
        totalConsultations: allConsultations.length,
        todayConsultations: todayConsults,
        totalLabs: allLabs.length,
        pendingLabs: pendingLabs.length,
        completedLabs: completedLabs.length,
        cancelledLabs: cancelledLabs.length,
        totalPrescriptions: allPrescriptions.length,
        pendingPrescriptions: pendingRx.length,
        dispensedPrescriptions: dispensedRx.length,
        cancelledPrescriptions: cancelledRx.length,
        activeOtps,
      },
      dailySeries: Array.from(daysMap.values()),
      bpDistribution: [
        { name: "Normal", value: bpDist.Normal, color: "#1f6e42" },
        { name: "Elevated", value: bpDist.Elevated, color: "#b85418" },
        { name: "High", value: bpDist.High, color: "#c8392b" },
        { name: "Crisis", value: bpDist.Crisis, color: "#7a1010" },
      ],
      topTests: countMap(allLabs.map((l) => l.testName)),
      topMedications: countMap(allPrescriptions.map((p) => p.medication)),
      topDiagnoses: countMap(allConsultations.map((c) => c.diagnosis)),
      topDoctors: countMap(allConsultations.map((c) => c.doctorId)),
      pendingLabQueue: pendingLabs.slice(0, 12),
      pendingRxQueue: pendingRx.slice(0, 12),
      clinicalAlerts,
      recentPatients: allPatients.slice(0, 8),
      recentAudit,
      settings: settingsRows[0] ?? null,
      dbHealth: {
        connected: true,
        latencyMs,
        checkedAt: new Date().toISOString(),
      },
    },
  });
}
