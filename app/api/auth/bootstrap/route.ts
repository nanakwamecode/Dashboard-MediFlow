import { NextRequest, NextResponse } from "next/server";
import { db, ensureControlSchema } from "@/lib/db";
import { staffProfiles, users } from "@/lib/schema";
import { createSession, resolveUserPermissions } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { count } from "drizzle-orm";
import bcrypt from "bcryptjs";

export async function GET() {
  try {
    await ensureControlSchema();
    const [row] = await db.select({ value: count() }).from(users);
    return NextResponse.json({ hasUsers: Number(row?.value ?? 0) > 0 });
  } catch (error) {
    console.error("Bootstrap check error:", error);
    return NextResponse.json({ hasUsers: true });
  }
}

export async function POST(req: NextRequest) {
  try {
    await ensureControlSchema();
    const [row] = await db.select({ value: count() }).from(users);
    if (Number(row?.value ?? 0) > 0) {
      return NextResponse.json(
        { error: "Bootstrap disabled because staff accounts already exist." },
        { status: 403 }
      );
    }

    const body = (await req.json().catch(() => null)) as Record<
      string,
      unknown
    > | null;
    if (!body) {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }

    const username =
      typeof body.username === "string" ? body.username.trim() : "";
    const password = typeof body.password === "string" ? body.password : "";
    const displayName =
      typeof body.displayName === "string" && body.displayName.trim()
        ? body.displayName.trim()
        : username;

    if (!username || password.length < 4) {
      return NextResponse.json(
        { error: "Username and password (min 4 characters) are required." },
        { status: 400 }
      );
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const [created] = await db
      .insert(users)
      .values({ username, passwordHash, displayName })
      .returning({
        id: users.id,
        username: users.username,
        displayName: users.displayName,
      });

    await db.insert(staffProfiles).values({
      userId: created.id,
      role: "admin",
      status: "active",
      department: "Administration",
    });

    const perms = await resolveUserPermissions("admin");

    await createSession({
      userId: created.id,
      username: created.username,
      displayName: created.displayName,
      role: "admin",
    });

    await logAudit({
      actor: { userId: created.id, displayName: created.displayName },
      action: "auth.bootstrap",
      entityType: "user",
      entityId: created.id,
      summary: `Bootstrapped initial MediFlow administrator account (@${created.username}).`,
    });

    return NextResponse.json(
      { user: { ...created, role: "admin", ...perms } },
      { status: 201 }
    );
  } catch (error) {
    console.error("Bootstrap POST error:", error);
    return NextResponse.json(
      { error: "Failed to create initial administrator." },
      { status: 500 }
    );
  }
}
