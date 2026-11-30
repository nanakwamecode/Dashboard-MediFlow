import { NextResponse } from "next/server";
import { db, ensureControlSchema } from "@/lib/db";
import {
  clinicSettings,
  consultations,
  customLabTests,
  labInvestigations,
  patients,
  prescriptions,
  staffProfiles,
  users,
  vitals,
} from "@/lib/schema";
import { requireOperator } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { desc } from "drizzle-orm";

export async function GET() {
  const operator = await requireOperator();
  if (!operator) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await ensureControlSchema();

  const [
    allPatients,
    allVitals,
    allConsultations,
    allLabs,
    allPrescriptions,
    allUsers,
    allProfiles,
    settings,
    customTests,
  ] = await Promise.all([
    db.select().from(patients).orderBy(desc(patients.createdAt)),
    db.select().from(vitals).orderBy(desc(vitals.time)),
    db.select().from(consultations).orderBy(desc(consultations.time)),
    db.select().from(labInvestigations).orderBy(desc(labInvestigations.timeRequested)),
    db.select().from(prescriptions).orderBy(desc(prescriptions.timePrescribed)),
    db
      .select({
        id: users.id,
        username: users.username,
        displayName: users.displayName,
        phone: users.phone,
        createdAt: users.createdAt,
      })
      .from(users),
    db.select().from(staffProfiles),
    db.select().from(clinicSettings),
    db.select().from(customLabTests),
  ]);

  await logAudit({
    actor: operator,
    action: "system.export_backup",
    entityType: "settings",
    summary: `Exported complete MediFlow database snapshot (${allPatients.length} patients).`,
  });

  return NextResponse.json({
    exportedAt: new Date().toISOString(),
    exportedBy: operator.displayName,
    data: {
      patients: allPatients,
      vitals: allVitals,
      consultations: allConsultations,
      labInvestigations: allLabs,
      prescriptions: allPrescriptions,
      staff: { users: allUsers, profiles: allProfiles },
      clinicSettings: settings,
      customLabTests: customTests,
    },
  });
}
