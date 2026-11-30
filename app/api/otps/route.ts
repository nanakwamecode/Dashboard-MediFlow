import { NextRequest, NextResponse } from "next/server";
import { db, ensureControlSchema } from "@/lib/db";
import { otpCodes } from "@/lib/schema";
import { requireOperator } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { desc, eq, lt } from "drizzle-orm";

export async function GET() {
  const operator = await requireOperator();
  if (!operator) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await ensureControlSchema();
  const rows = await db
    .select()
    .from(otpCodes)
    .orderBy(desc(otpCodes.createdAt))
    .limit(100);

  return NextResponse.json({ data: rows });
}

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

  if (body.action === "purge_expired") {
    const deleted = await db
      .delete(otpCodes)
      .where(lt(otpCodes.expiresAt, new Date()))
      .returning({ id: otpCodes.id });

    await logAudit({
      actor: operator,
      action: "otp.purge_expired",
      entityType: "otp",
      summary: `Purged ${deleted.length} expired OTP verification codes.`,
    });

    return NextResponse.json({ data: { deletedCount: deleted.length } });
  }

  if (body.action === "invalidate_active") {
    const updated = await db
      .update(otpCodes)
      .set({ used: 1 })
      .where(eq(otpCodes.used, 0))
      .returning({ id: otpCodes.id });

    await logAudit({
      actor: operator,
      action: "otp.invalidate_all",
      entityType: "otp",
      summary: `Invalidated ${updated.length} active OTP verification codes.`,
    });

    return NextResponse.json({ data: { invalidatedCount: updated.length } });
  }

  if (body.action === "delete_one" && typeof body.id === "number") {
    await db.delete(otpCodes).where(eq(otpCodes.id, body.id));
    await logAudit({
      actor: operator,
      action: "otp.delete",
      entityType: "otp",
      entityId: body.id,
      summary: `Deleted OTP code #${body.id}.`,
    });
    return NextResponse.json({ data: { deletedCount: 1 } });
  }

  return NextResponse.json({ error: "Unsupported OTP action" }, { status: 400 });
}
