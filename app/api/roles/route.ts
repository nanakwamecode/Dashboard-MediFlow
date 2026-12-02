import { NextRequest, NextResponse } from "next/server";
import { db, ensureControlSchema } from "@/lib/db";
import { rolePermissions, staffProfiles } from "@/lib/schema";
import { requireAccess } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import {
  ALL_NAV_KEYS,
  ALL_TAB_KEYS,
  DEFAULT_ROLE_DEFINITIONS,
  NAV_PERMISSIONS,
  TAB_PERMISSIONS,
} from "@/lib/permissions";
import { asc, eq } from "drizzle-orm";

const VALID_NAV_SET = new Set<string>(ALL_NAV_KEYS);
const VALID_TAB_SET = new Set<string>(ALL_TAB_KEYS);

function sanitizeNavs(input: unknown): string[] {
  if (!Array.isArray(input)) return [];
  return Array.from(
    new Set(
      input.filter((x): x is string => typeof x === "string" && VALID_NAV_SET.has(x))
    )
  );
}

function sanitizeTabs(input: unknown): string[] {
  if (!Array.isArray(input)) return [];
  return Array.from(
    new Set(
      input.filter((x): x is string => typeof x === "string" && VALID_TAB_SET.has(x))
    )
  );
}

export async function GET() {
  const auth = await requireAccess({ anyNav: ["users", "settings"] });
  if (!auth.ok) return auth.response;

  await ensureControlSchema();
  const roles = await db
    .select()
    .from(rolePermissions)
    .orderBy(asc(rolePermissions.isSystem), asc(rolePermissions.label));

  return NextResponse.json({
    data: {
      roles,
      navDefinitions: NAV_PERMISSIONS,
      tabDefinitions: TAB_PERMISSIONS,
    },
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireAccess({ anyNav: ["users"], tab: "tab:users_roles" });
  if (!auth.ok) return auth.response;

  await ensureControlSchema();
  const body = (await req.json().catch(() => null)) as Record<
    string,
    unknown
  > | null;
  if (!body) {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const label = typeof body.label === "string" ? body.label.trim() : "";
  const rawKey =
    typeof body.role === "string" && body.role.trim()
      ? body.role.trim().toLowerCase()
      : label.toLowerCase();
  const roleKey = rawKey.replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 40);

  if (!roleKey || !label) {
    return NextResponse.json(
      { error: "Role key and display label are required." },
      { status: 400 }
    );
  }

  const [existing] = await db
    .select({ role: rolePermissions.role })
    .from(rolePermissions)
    .where(eq(rolePermissions.role, roleKey))
    .limit(1);

  if (existing) {
    return NextResponse.json(
      { error: `Role "${roleKey}" already exists.` },
      { status: 409 }
    );
  }

  const allowedNavs = sanitizeNavs(body.allowedNavs);
  const allowedTabs = sanitizeTabs(body.allowedTabs);

  const [created] = await db
    .insert(rolePermissions)
    .values({
      role: roleKey,
      label,
      description:
        typeof body.description === "string" && body.description.trim()
          ? body.description.trim()
          : null,
      allowedNavs,
      allowedTabs,
      isSystem: false,
      updatedBy: auth.operator.displayName,
    })
    .returning();

  await logAudit({
    actor: auth.operator,
    action: "role.create",
    entityType: "role",
    entityId: created.role,
    summary: `Created custom role "${created.label}" (${created.role}) with ${allowedNavs.length} navs & ${allowedTabs.length} tabs.`,
  });

  return NextResponse.json({ data: created }, { status: 201 });
}

export async function PATCH(req: NextRequest) {
  const auth = await requireAccess({ anyNav: ["users"], tab: "tab:users_roles" });
  if (!auth.ok) return auth.response;

  await ensureControlSchema();
  const body = (await req.json().catch(() => null)) as Record<
    string,
    unknown
  > | null;
  if (!body) {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  // Optional: reset all default roles to factory permissions
  if (body.resetDefaults === true) {
    for (const def of DEFAULT_ROLE_DEFINITIONS) {
      await db
        .update(rolePermissions)
        .set({
          label: def.label,
          description: def.description,
          allowedNavs: def.allowedNavs,
          allowedTabs: def.allowedTabs,
          updatedBy: auth.operator.displayName,
          updatedAt: new Date(),
        })
        .where(eq(rolePermissions.role, def.role));
    }

    await logAudit({
      actor: auth.operator,
      action: "role.reset_defaults",
      entityType: "role",
      summary: "Reset standard role navigation & tab permissions to defaults.",
    });

    const refreshed = await db
      .select()
      .from(rolePermissions)
      .orderBy(asc(rolePermissions.isSystem), asc(rolePermissions.label));

    return NextResponse.json({ data: refreshed });
  }

  const roleKey = typeof body.role === "string" ? body.role.trim() : "";
  if (!roleKey) {
    return NextResponse.json({ error: "role is required" }, { status: 400 });
  }

  let allowedNavs = sanitizeNavs(body.allowedNavs);
  let allowedTabs = sanitizeTabs(body.allowedTabs);

  // Safeguard: Administrator role always retains access to Staff/Roles & Settings
  if (roleKey === "admin") {
    if (!allowedNavs.includes("users")) allowedNavs = ["users", ...allowedNavs];
    if (!allowedNavs.includes("settings")) allowedNavs = [...allowedNavs, "settings"];
    if (!allowedTabs.includes("tab:users_roles")) {
      allowedTabs = ["tab:users_roles", ...allowedTabs];
    }
    if (!allowedTabs.includes("tab:users_staff")) {
      allowedTabs = ["tab:users_staff", ...allowedTabs];
    }
  }

  const updates: Record<string, unknown> = {
    allowedNavs,
    allowedTabs,
    updatedBy: auth.operator.displayName,
    updatedAt: new Date(),
  };

  if (typeof body.label === "string" && body.label.trim()) {
    updates.label = body.label.trim();
  }
  if ("description" in body) {
    updates.description =
      typeof body.description === "string" && body.description.trim()
        ? body.description.trim()
        : null;
  }

  const [updated] = await db
    .update(rolePermissions)
    .set(updates)
    .where(eq(rolePermissions.role, roleKey))
    .returning();

  if (!updated) {
    return NextResponse.json({ error: "Role not found" }, { status: 404 });
  }

  await logAudit({
    actor: auth.operator,
    action: "role.update",
    entityType: "role",
    entityId: updated.role,
    summary: `Updated "${updated.label}" permissions (${allowedNavs.length} navs, ${allowedTabs.length} tabs).`,
    details: { allowedNavs, allowedTabs },
  });

  return NextResponse.json({ data: updated });
}

export async function DELETE(req: NextRequest) {
  const auth = await requireAccess({ anyNav: ["users"], tab: "tab:users_roles" });
  if (!auth.ok) return auth.response;

  await ensureControlSchema();
  const roleKey = req.nextUrl.searchParams.get("role")?.trim() ?? "";
  if (!roleKey) {
    return NextResponse.json({ error: "role query parameter required" }, { status: 400 });
  }

  const [roleRow] = await db
    .select()
    .from(rolePermissions)
    .where(eq(rolePermissions.role, roleKey))
    .limit(1);

  if (!roleRow) {
    return NextResponse.json({ error: "Role not found" }, { status: 404 });
  }
  if (roleRow.isSystem) {
    return NextResponse.json(
      { error: "Built-in system roles cannot be deleted." },
      { status: 400 }
    );
  }

  // Reassign any staff using this custom role to "doctor" before deleting
  await db
    .update(staffProfiles)
    .set({ role: "doctor", updatedAt: new Date() })
    .where(eq(staffProfiles.role, roleKey));

  await db.delete(rolePermissions).where(eq(rolePermissions.role, roleKey));

  await logAudit({
    actor: auth.operator,
    action: "role.delete",
    entityType: "role",
    entityId: roleKey,
    summary: `Deleted custom role "${roleRow.label}" (${roleKey}).`,
  });

  return NextResponse.json({ data: { role: roleKey } });
}
