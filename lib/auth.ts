import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { db, ensureControlSchema } from "./db";
import { rolePermissions, staffProfiles, users } from "./schema";
import {
  ALL_NAV_KEYS,
  ALL_TAB_KEYS,
  DEFAULT_ROLE_DEFINITIONS,
  type NavPermissionKey,
  type TabPermissionKey,
} from "./permissions";
import { eq } from "drizzle-orm";

const SESSION_COOKIE = "mf_admin_session";
const SESSION_DURATION = 60 * 60 * 24 * 7; // 7 days

function getSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error("JWT_SECRET environment variable is not set");
  return new TextEncoder().encode(secret);
}

export interface SessionPayload {
  userId: string;
  username: string;
  displayName: string;
  role?: string;
}

export interface OperatorContext extends SessionPayload {
  role: string;
  department: string;
  phone: string | null;
  allowedNavs: string[];
  allowedTabs: string[];
  hasCustomOverride: boolean;
}

export async function createSession(payload: SessionPayload) {
  const token = await new SignJWT(payload as unknown as Record<string, unknown>)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_DURATION}s`)
    .sign(getSecret());

  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_DURATION,
  });

  return token;
}

export async function getSession(): Promise<SessionPayload | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  if (!token) return null;

  try {
    const { payload } = await jwtVerify(token, getSecret());
    return payload as unknown as SessionPayload;
  } catch {
    return null;
  }
}

export async function resolveUserPermissions(
  role: string,
  customNavs?: string[] | null,
  customTabs?: string[] | null
): Promise<{
  allowedNavs: string[];
  allowedTabs: string[];
  hasCustomOverride: boolean;
}> {
  const [roleRow] = await db
    .select()
    .from(rolePermissions)
    .where(eq(rolePermissions.role, role))
    .limit(1);

  const fallback =
    DEFAULT_ROLE_DEFINITIONS.find((d) => d.role === role) ??
    (role === "admin"
      ? { allowedNavs: ALL_NAV_KEYS, allowedTabs: ALL_TAB_KEYS }
      : { allowedNavs: ["overview"], allowedTabs: [] });

  const baseNavs = roleRow?.allowedNavs ?? fallback.allowedNavs;
  const baseTabs = roleRow?.allowedTabs ?? fallback.allowedTabs;

  const hasCustomOverride =
    Array.isArray(customNavs) || Array.isArray(customTabs);

  return {
    allowedNavs: Array.isArray(customNavs) ? customNavs : baseNavs,
    allowedTabs: Array.isArray(customTabs) ? customTabs : baseTabs,
    hasCustomOverride,
  };
}

export async function requireOperator(): Promise<OperatorContext | null> {
  const session = await getSession();
  if (!session) return null;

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
      customNavs: staffProfiles.customNavs,
      customTabs: staffProfiles.customTabs,
    })
    .from(users)
    .leftJoin(staffProfiles, eq(users.id, staffProfiles.userId))
    .where(eq(users.id, session.userId))
    .limit(1);

  if (!row || row.status === "suspended") {
    return null;
  }

  const role = row.role ?? "admin";
  const perms = await resolveUserPermissions(
    role,
    row.customNavs,
    row.customTabs
  );

  return {
    userId: row.id,
    username: row.username,
    displayName: row.displayName,
    phone: row.phone,
    role,
    department: row.department ?? "Administration",
    ...perms,
  };
}

export async function requireAccess(options?: {
  anyNav?: NavPermissionKey[];
  tab?: TabPermissionKey;
}): Promise<
  | { ok: true; operator: OperatorContext }
  | { ok: false; response: NextResponse }
> {
  const operator = await requireOperator();
  if (!operator) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    };
  }

  if (options?.anyNav && options.anyNav.length > 0) {
    const hasNav = options.anyNav.some((n) =>
      operator.allowedNavs.includes(n)
    );
    if (!hasNav) {
      return {
        ok: false,
        response: NextResponse.json(
          { error: "Forbidden: your role cannot access this module." },
          { status: 403 }
        ),
      };
    }
  }

  if (options?.tab && !operator.allowedTabs.includes(options.tab)) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Forbidden: your role cannot access this tab." },
        { status: 403 }
      ),
    };
  }

  return { ok: true, operator };
}

export async function deleteSession() {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE);
}
