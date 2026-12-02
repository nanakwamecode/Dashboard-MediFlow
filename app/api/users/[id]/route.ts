import { NextRequest, NextResponse } from "next/server";
import { db, ensureControlSchema } from "@/lib/db";
import { staffProfiles, users } from "@/lib/schema";
import { requireAccess } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { ALL_NAV_KEYS, ALL_TAB_KEYS } from "@/lib/permissions";
import { eq } from "drizzle-orm";
import bcrypt from "bcryptjs";

const VALID_NAV = new Set<string>(ALL_NAV_KEYS);
const VALID_TAB = new Set<string>(ALL_TAB_KEYS);

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function PATCH(req: NextRequest, { params }: RouteParams) {
  const auth = await requireAccess({ anyNav: ["users"], tab: "tab:users_staff" });
  if (!auth.ok) return auth.response;

  await ensureControlSchema();
  const { id } = await params;

  const body = (await req.json().catch(() => null)) as Record<
    string,
    unknown
  > | null;
  if (!body) {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (id === auth.operator.userId && body.status === "suspended") {
    return NextResponse.json(
      { error: "You cannot suspend your own currently signed-in account." },
      { status: 400 }
    );
  }

  const userUpdates: Record<string, unknown> = {};
  if (typeof body.displayName === "string" && body.displayName.trim()) {
    userUpdates.displayName = body.displayName.trim();
  }
  if ("phone" in body) {
    userUpdates.phone =
      typeof body.phone === "string" && body.phone.trim()
        ? body.phone.trim()
        : null;
  }
  if (typeof body.newPassword === "string" && body.newPassword.length >= 4) {
    userUpdates.passwordHash = await bcrypt.hash(body.newPassword, 12);
  }

  if (Object.keys(userUpdates).length > 0) {
    const [updatedUser] = await db
      .update(users)
      .set(userUpdates)
      .where(eq(users.id, id))
      .returning({ id: users.id });

    if (!updatedUser) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }
  }

  const profileUpdates: Record<string, unknown> = { updatedAt: new Date() };
  if (typeof body.role === "string" && body.role.trim()) {
    profileUpdates.role = body.role.trim();
  }
  if (body.status === "active" || body.status === "suspended") {
    profileUpdates.status = body.status;
  }
  if (typeof body.department === "string" && body.department.trim()) {
    profileUpdates.department = body.department.trim();
  }
  if ("notes" in body) {
    profileUpdates.notes =
      typeof body.notes === "string" && body.notes.trim()
        ? body.notes.trim()
        : null;
  }
  if ("customNavs" in body) {
    profileUpdates.customNavs = Array.isArray(body.customNavs)
      ? body.customNavs.filter(
          (x): x is string => typeof x === "string" && VALID_NAV.has(x)
        )
      : null;
  }
  if ("customTabs" in body) {
    profileUpdates.customTabs = Array.isArray(body.customTabs)
      ? body.customTabs.filter(
          (x): x is string => typeof x === "string" && VALID_TAB.has(x)
        )
      : null;
  }

  const [existingUser] = await db
    .select({
      id: users.id,
      username: users.username,
      displayName: users.displayName,
    })
    .from(users)
    .where(eq(users.id, id))
    .limit(1);

  if (!existingUser) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  await db
    .insert(staffProfiles)
    .values({
      userId: id,
      role: (profileUpdates.role as string) ?? "doctor",
      status: (profileUpdates.status as string) ?? "active",
      department: (profileUpdates.department as string) ?? "General OPD",
      customNavs: (profileUpdates.customNavs as string[] | null) ?? null,
      customTabs: (profileUpdates.customTabs as string[] | null) ?? null,
      notes: (profileUpdates.notes as string | null) ?? null,
    })
    .onConflictDoUpdate({
      target: staffProfiles.userId,
      set: profileUpdates,
    });

  await logAudit({
    actor: auth.operator,
    action: body.newPassword ? "user.password_reset" : "user.update",
    entityType: "user",
    entityId: id,
    summary: body.newPassword
      ? `Reset password & updated staff account @${existingUser.username}.`
      : `Updated staff account @${existingUser.username} (role: ${profileUpdates.role ?? "unchanged"}).`,
  });

  return NextResponse.json({ data: { id } });
}

export async function DELETE(_req: NextRequest, { params }: RouteParams) {
  const auth = await requireAccess({ anyNav: ["users"], tab: "tab:users_staff" });
  if (!auth.ok) return auth.response;

  await ensureControlSchema();
  const { id } = await params;

  if (id === auth.operator.userId) {
    return NextResponse.json(
      { error: "Cannot delete your own currently signed-in account." },
      { status: 400 }
    );
  }

  const [deleted] = await db
    .delete(users)
    .where(eq(users.id, id))
    .returning({
      id: users.id,
      username: users.username,
      displayName: users.displayName,
    });

  if (!deleted) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  await logAudit({
    actor: auth.operator,
    action: "user.delete",
    entityType: "user",
    entityId: deleted.id,
    summary: `Deleted staff account ${deleted.displayName} (@${deleted.username}).`,
  });

  return NextResponse.json({ data: { id: deleted.id } });
}
