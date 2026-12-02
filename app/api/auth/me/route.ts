import { NextRequest, NextResponse } from "next/server";
import { db, ensureControlSchema } from "@/lib/db";
import {
  clinicSettings,
  labInvestigations,
  prescriptions,
  users,
  vitals,
} from "@/lib/schema";
import { createSession, deleteSession, requireOperator } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { count, eq, gte, or } from "drizzle-orm";
import bcrypt from "bcryptjs";

export async function GET() {
  try {
    const start = Date.now();
    const operator = await requireOperator();
    if (!operator) {
      await deleteSession();
      return NextResponse.json({ user: null }, { status: 401 });
    }

    const [
      [pendingLabsRow],
      [pendingRxRow],
      [crisisVitalsRow],
      [settingsRow],
    ] = await Promise.all([
      operator.allowedNavs.includes("labs")
        ? db
            .select({ value: count() })
            .from(labInvestigations)
            .where(eq(labInvestigations.status, "pending"))
        : Promise.resolve([{ value: 0 }]),
      operator.allowedNavs.includes("pharmacy")
        ? db
            .select({ value: count() })
            .from(prescriptions)
            .where(eq(prescriptions.status, "pending"))
        : Promise.resolve([{ value: 0 }]),
      operator.allowedNavs.includes("vitals")
        ? db
            .select({ value: count() })
            .from(vitals)
            .where(or(gte(vitals.sys, 180), gte(vitals.dia, 120)))
        : Promise.resolve([{ value: 0 }]),
      db
        .select({
          maintenanceMode: clinicSettings.maintenanceMode,
          maintenanceMessage: clinicSettings.maintenanceMessage,
        })
        .from(clinicSettings)
        .where(eq(clinicSettings.id, "default"))
        .limit(1),
    ]);

    const latencyMs = Date.now() - start;

    return NextResponse.json({
      user: {
        id: operator.userId,
        username: operator.username,
        displayName: operator.displayName,
        phone: operator.phone,
        role: operator.role,
        department: operator.department,
        allowedNavs: operator.allowedNavs,
        allowedTabs: operator.allowedTabs,
        hasCustomOverride: operator.hasCustomOverride,
      },
      shellMeta: {
        badges: {
          pendingLabs: Number(pendingLabsRow?.value ?? 0),
          pendingPrescriptions: Number(pendingRxRow?.value ?? 0),
          crisisVitals: Number(crisisVitalsRow?.value ?? 0),
        },
        maintenanceMode: settingsRow?.maintenanceMode ?? false,
        maintenanceMessage: settingsRow?.maintenanceMessage ?? "",
        dbLatencyMs: latencyMs,
      },
    });
  } catch (error) {
    console.error("GET /api/auth/me error:", error);
    return NextResponse.json({ user: null }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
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

    const updates: { displayName?: string; passwordHash?: string } = {};
    if (typeof body.displayName === "string" && body.displayName.trim()) {
      updates.displayName = body.displayName.trim().slice(0, 200);
    }
    if (typeof body.newPassword === "string" && body.newPassword.length >= 4) {
      updates.passwordHash = await bcrypt.hash(body.newPassword, 12);
    }

    if (Object.keys(updates).length === 0) {
      return NextResponse.json(
        { error: "Provide a valid displayName or newPassword (min 4 chars)." },
        { status: 400 }
      );
    }

    const [updated] = await db
      .update(users)
      .set(updates)
      .where(eq(users.id, operator.userId))
      .returning({
        id: users.id,
        username: users.username,
        displayName: users.displayName,
      });

    if (!updated) {
      return NextResponse.json({ error: "Account not found" }, { status: 404 });
    }

    await createSession({
      userId: updated.id,
      username: updated.username,
      displayName: updated.displayName,
      role: operator.role,
    });

    await logAudit({
      actor: operator,
      action: "auth.profile_update",
      entityType: "user",
      entityId: updated.id,
      summary: `Updated own operator profile (${updated.displayName}).`,
    });

    return NextResponse.json({ user: updated });
  } catch (error) {
    console.error("PATCH /api/auth/me error:", error);
    return NextResponse.json(
      { error: "Could not update profile." },
      { status: 500 }
    );
  }
}
