import { NextRequest, NextResponse } from "next/server";
import { db, ensureControlSchema } from "@/lib/db";
import { staffProfiles, users } from "@/lib/schema";
import { createSession, resolveUserPermissions } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { eq } from "drizzle-orm";
import bcrypt from "bcryptjs";

export async function POST(req: NextRequest) {
  try {
    await ensureControlSchema();
    const body = (await req.json().catch(() => null)) as Record<
      string,
      unknown
    > | null;
    if (!body) {
      return NextResponse.json(
        { error: "Invalid JSON request body." },
        { status: 400 }
      );
    }

    const username =
      typeof body.username === "string" ? body.username.trim() : "";
    const password = typeof body.password === "string" ? body.password : "";

    if (!username || !password) {
      return NextResponse.json(
        { error: "Username and password are required." },
        { status: 400 }
      );
    }

    const [row] = await db
      .select({
        id: users.id,
        username: users.username,
        displayName: users.displayName,
        passwordHash: users.passwordHash,
        phone: users.phone,
        role: staffProfiles.role,
        status: staffProfiles.status,
        department: staffProfiles.department,
        customNavs: staffProfiles.customNavs,
        customTabs: staffProfiles.customTabs,
      })
      .from(users)
      .leftJoin(staffProfiles, eq(users.id, staffProfiles.userId))
      .where(eq(users.username, username))
      .limit(1);

    if (!row) {
      return NextResponse.json(
        { error: "Invalid username or password." },
        { status: 401 }
      );
    }

    if (row.status === "suspended") {
      return NextResponse.json(
        {
          error:
            "This staff account is currently suspended. Contact an administrator.",
        },
        { status: 403 }
      );
    }

    const valid = await bcrypt.compare(password, row.passwordHash);
    if (!valid) {
      return NextResponse.json(
        { error: "Invalid username or password." },
        { status: 401 }
      );
    }

    const role = row.role ?? "admin";
    await db
      .insert(staffProfiles)
      .values({ userId: row.id, role, status: "active" })
      .onConflictDoNothing();

    const perms = await resolveUserPermissions(
      role,
      row.customNavs,
      row.customTabs
    );

    await createSession({
      userId: row.id,
      username: row.username,
      displayName: row.displayName,
      role,
    });

    await logAudit({
      actor: { userId: row.id, displayName: row.displayName },
      action: "auth.login",
      entityType: "user",
      entityId: row.id,
      summary: `${row.displayName} (@${row.username}) signed in to MediFlow Control Dashboard.`,
    });

    return NextResponse.json({
      user: {
        id: row.id,
        username: row.username,
        displayName: row.displayName,
        phone: row.phone,
        role,
        department: row.department ?? "Administration",
        ...perms,
      },
    });
  } catch (error) {
    console.error("Control login error:", error);
    return NextResponse.json(
      { error: "Authentication service error." },
      { status: 500 }
    );
  }
}
