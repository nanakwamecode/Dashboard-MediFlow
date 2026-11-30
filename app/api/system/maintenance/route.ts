import { NextRequest, NextResponse } from "next/server";
import { db, ensureControlSchema } from "@/lib/db";
import {
  labInvestigations,
  otpCodes,
  prescriptions,
  vitals,
} from "@/lib/schema";
import { requireOperator } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { calculateBmi } from "@/lib/clinical";
import { eq, isNotNull, isNull, lt, and } from "drizzle-orm";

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

  const action = body.action;

  if (action === "purge_expired_otps") {
    const deleted = await db
      .delete(otpCodes)
      .where(lt(otpCodes.expiresAt, new Date()))
      .returning({ id: otpCodes.id });

    await logAudit({
      actor: operator,
      action: "maintenance.purge_expired_otps",
      entityType: "otp",
      summary: `Purged ${deleted.length} expired OTP rows.`,
    });

    return NextResponse.json({
      data: { message: `Purged ${deleted.length} expired OTP record(s).` },
    });
  }

  if (action === "purge_cancelled_labs") {
    const deleted = await db
      .delete(labInvestigations)
      .where(eq(labInvestigations.status, "cancelled"))
      .returning({ id: labInvestigations.id });

    await logAudit({
      actor: operator,
      action: "maintenance.purge_cancelled_labs",
      entityType: "lab",
      summary: `Removed ${deleted.length} cancelled lab investigation record(s).`,
    });

    return NextResponse.json({
      data: { message: `Removed ${deleted.length} cancelled lab record(s).` },
    });
  }

  if (action === "purge_cancelled_prescriptions") {
    const deleted = await db
      .delete(prescriptions)
      .where(eq(prescriptions.status, "cancelled"))
      .returning({ id: prescriptions.id });

    await logAudit({
      actor: operator,
      action: "maintenance.purge_cancelled_prescriptions",
      entityType: "prescription",
      summary: `Removed ${deleted.length} cancelled prescription record(s).`,
    });

    return NextResponse.json({
      data: {
        message: `Removed ${deleted.length} cancelled prescription record(s).`,
      },
    });
  }

  if (action === "recalculate_bmis") {
    const rows = await db
      .select()
      .from(vitals)
      .where(
        and(
          isNotNull(vitals.weight),
          isNotNull(vitals.height),
          isNull(vitals.bmi)
        )
      );

    let updatedCount = 0;
    for (const row of rows) {
      const bmi = calculateBmi(row.weight, row.height);
      if (bmi !== null) {
        await db.update(vitals).set({ bmi }).where(eq(vitals.id, row.id));
        updatedCount += 1;
      }
    }

    await logAudit({
      actor: operator,
      action: "maintenance.recalculate_bmis",
      entityType: "vitals",
      summary: `Recalculated missing BMI on ${updatedCount} vitals record(s).`,
    });

    return NextResponse.json({
      data: {
        message: `Recalculated BMI on ${updatedCount} vitals record(s).`,
      },
    });
  }

  return NextResponse.json(
    { error: "Unknown maintenance action" },
    { status: 400 }
  );
}
