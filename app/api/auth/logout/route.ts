import { NextResponse } from "next/server";
import { deleteSession, getSession } from "@/lib/auth";
import { logAudit } from "@/lib/audit";

export async function POST() {
  const session = await getSession();
  if (session) {
    await logAudit({
      actor: session,
      action: "auth.logout",
      entityType: "user",
      entityId: session.userId,
      summary: `${session.displayName} signed out of Control Dashboard.`,
    });
  }
  await deleteSession();
  return NextResponse.json({ ok: true });
}
