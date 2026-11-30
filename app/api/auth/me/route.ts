import { NextRequest, NextResponse } from "next/server";
import { db, ensureControlSchema } from "@/lib/db";
import { staffProfiles, users } from "@/lib/schema";
import { createSession, deleteSession, getSession } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { eq } from "drizzle-orm";
import bcrypt from "bcryptjs";

export async function GET() {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ user: null }, { status: 401 });
    }

    await ensureControlSchema();
    const [row] = await db
      .select({
        id: users.id,
        username: users.username,
        displayName: users.displayName,
        phone: users.phone,
        role: staffProfiles.role,
        status: staffProfiles.status,
        department: staffProfiles.department,
      })
      .from(users)
      .leftJoin(staffProfiles, eq(users.id, staffProfiles.userId))
      .where(eq(users.id, session.userId))
      .limit(1);

    if (!row || row.status === "suspended") {
      await deleteSession();
      return NextResponse.json({ user: null }, { status: 401 });
    }

    return NextResponse.json({
      user: {
        id: row.id,
        username: row.username,
        displayName: row.displayName,
        phone: row.phone,
        role: row.role ?? "admin",
        department: row.department ?? "Administration",
      },
    });
  } catch (error) {
    console.error("GET /api/auth/me error:", error);
    return NextResponse.json({ user: null }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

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
      .where(eq(users.id, session.userId))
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
      role: session.role ?? "admin",
    });

    await logAudit({
      actor: session,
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
