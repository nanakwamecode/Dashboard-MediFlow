import { NextRequest, NextResponse } from "next/server";
import { db, ensureControlSchema } from "@/lib/db";
import {
  consultations,
  labInvestigations,
  prescriptions,
  staffProfiles,
  users,
} from "@/lib/schema";
import { requireAccess } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { ALL_NAV_KEYS, ALL_TAB_KEYS } from "@/lib/permissions";
import { desc, eq } from "drizzle-orm";
import bcrypt from "bcryptjs";

const VALID_NAV = new Set<string>(ALL_NAV_KEYS);
const VALID_TAB = new Set<string>(ALL_TAB_KEYS);

export async function GET() {
  const auth = await requireAccess({ anyNav: ["users"], tab: "tab:users_staff" });
  if (!auth.ok) return auth.response;

  await ensureControlSchema();

  const [allUsers, profiles, allConsults, allLabs, allRx] = await Promise.all([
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
    db.select({ doctorId: consultations.doctorId }).from(consultations),
    db.select({ requestedBy: labInvestigations.requestedBy }).from(labInvestigations),
    db.select({ prescribedBy: prescriptions.prescribedBy }).from(prescriptions),
  ]);

  const profileMap = new Map(profiles.map((p) => [p.userId, p]));

  const countMatches = (
    items: Array<string | null | undefined>,
    displayName: string,
    username: string
  ) => {
    const d = displayName.trim().toLowerCase();
    const u = username.trim().toLowerCase();
    return items.filter((val) => {
      const s = (val || "").trim().toLowerCase();
      return s === d || s === u || (d && s.includes(d));
    }).length;
  };

  const rows = allUsers.map((u) => {
    const prof = profileMap.get(u.id);
    return {
      ...u,
      role: prof?.role ?? "doctor",
      status: prof?.status ?? "active",
      department: prof?.department ?? "General OPD",
      customNavs: prof?.customNavs ?? null,
      customTabs: prof?.customTabs ?? null,
      notes: prof?.notes ?? null,
      consultationsCount: countMatches(
        allConsults.map((c) => c.doctorId),
        u.displayName,
        u.username
      ),
      labsRequestedCount: countMatches(
        allLabs.map((l) => l.requestedBy),
        u.displayName,
        u.username
      ),
      prescriptionsCount: countMatches(
        allRx.map((r) => r.prescribedBy),
        u.displayName,
        u.username
      ),
    };
  });

  return NextResponse.json({ data: rows });
}

export async function POST(req: NextRequest) {
  const auth = await requireAccess({ anyNav: ["users"], tab: "tab:users_staff" });
  if (!auth.ok) return auth.response;

  await ensureControlSchema();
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
  const phone =
    typeof body.phone === "string" && body.phone.trim()
      ? body.phone.trim()
      : null;
  const role =
    typeof body.role === "string" && body.role.trim()
      ? body.role.trim()
      : "doctor";
  const department =
    typeof body.department === "string" && body.department.trim()
      ? body.department.trim()
      : "General OPD";

  const customNavs = Array.isArray(body.customNavs)
    ? body.customNavs.filter((x): x is string => typeof x === "string" && VALID_NAV.has(x))
    : null;
  const customTabs = Array.isArray(body.customTabs)
    ? body.customTabs.filter((x): x is string => typeof x === "string" && VALID_TAB.has(x))
    : null;

  if (!username || password.length < 4) {
    return NextResponse.json(
      { error: "Username and password (min 4 characters) are required." },
      { status: 400 }
    );
  }

  const existing = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.username, username))
    .limit(1);

  if (existing.length > 0) {
    return NextResponse.json(
      { error: "Username already exists." },
      { status: 409 }
    );
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const [created] = await db
    .insert(users)
    .values({
      username,
      passwordHash,
      displayName,
      phone,
    })
    .returning({
      id: users.id,
      username: users.username,
      displayName: users.displayName,
      phone: users.phone,
      createdAt: users.createdAt,
    });

  await db.insert(staffProfiles).values({
    userId: created.id,
    role,
    status: "active",
    department,
    customNavs,
    customTabs,
    notes:
      typeof body.notes === "string" && body.notes.trim()
        ? body.notes.trim()
        : null,
  });

  await logAudit({
    actor: auth.operator,
    action: "user.create",
    entityType: "user",
    entityId: created.id,
    summary: `Created staff account ${created.displayName} (@${created.username}) with role ${role}.`,
  });

  return NextResponse.json(
    {
      data: {
        ...created,
        role,
        status: "active",
        department,
        customNavs,
        customTabs,
      },
    },
    { status: 201 }
  );
}
