import { NextRequest, NextResponse } from "next/server";
import { db, ensureControlSchema } from "@/lib/db";
import { clinicSettings } from "@/lib/schema";
import { requireOperator } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { eq } from "drizzle-orm";

export async function GET() {
  const operator = await requireOperator();
  if (!operator) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await ensureControlSchema();
  const [settings] = await db
    .select()
    .from(clinicSettings)
    .where(eq(clinicSettings.id, "default"))
    .limit(1);

  return NextResponse.json({ data: settings });
}

export async function PATCH(req: NextRequest) {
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

  const updates: Record<string, unknown> = {
    updatedBy: operator.displayName,
    updatedAt: new Date(),
  };

  const strFields = [
    "facilityName",
    "address",
    "tel",
    "email",
    "website",
    "signedBy",
    "rank",
    "membership",
    "pinCode",
    "maintenanceMessage",
  ] as const;

  for (const key of strFields) {
    if (typeof body[key] === "string" && body[key].trim()) {
      updates[key] = body[key].trim();
    }
  }

  if (typeof body.pinEnabled === "boolean") {
    updates.pinEnabled = body.pinEnabled;
  }
  if (
    typeof body.pinTimeoutMinutes === "number" &&
    body.pinTimeoutMinutes >= 1 &&
    body.pinTimeoutMinutes <= 240
  ) {
    updates.pinTimeoutMinutes = Math.round(body.pinTimeoutMinutes);
  }
  if (Array.isArray(body.lockedModules)) {
    updates.lockedModules = body.lockedModules.filter(
      (m): m is string => typeof m === "string"
    );
  }
  if (typeof body.allowSelfRegistration === "boolean") {
    updates.allowSelfRegistration = body.allowSelfRegistration;
  }
  if (typeof body.maintenanceMode === "boolean") {
    updates.maintenanceMode = body.maintenanceMode;
  }

  const [updated] = await db
    .update(clinicSettings)
    .set(updates)
    .where(eq(clinicSettings.id, "default"))
    .returning();

  await logAudit({
    actor: operator,
    action: "settings.update",
    entityType: "settings",
    entityId: "default",
    summary: `Updated MediFlow clinic & security policy settings.`,
    details: { updatedFields: Object.keys(updates) },
  });

  return NextResponse.json({ data: updated });
}
