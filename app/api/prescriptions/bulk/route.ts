import { NextRequest, NextResponse } from "next/server";
import { db, ensureControlSchema } from "@/lib/db";
import { prescriptions } from "@/lib/schema";
import { requireOperator } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { inArray } from "drizzle-orm";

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

  const ids = Array.isArray(body.ids)
    ? body.ids.map(Number).filter((n) => !isNaN(n))
    : [];
  const action = body.action;

  if (ids.length === 0) {
    return NextResponse.json(
      { error: "At least one prescription ID is required" },
      { status: 400 }
    );
  }

  if (action === "dispense") {
    const updated = await db
      .update(prescriptions)
      .set({ status: "dispensed", timeDispensed: new Date() })
      .where(inArray(prescriptions.id, ids))
      .returning({ id: prescriptions.id });

    await logAudit({
      actor: operator,
      action: "prescription.bulk_dispense",
      entityType: "prescription",
      entityId: `${updated.length} records`,
      summary: `Bulk dispensed ${updated.length} prescriptions.`,
    });

    return NextResponse.json({ data: { count: updated.length } });
  }

  if (action === "cancel") {
    const updated = await db
      .update(prescriptions)
      .set({ status: "cancelled" })
      .where(inArray(prescriptions.id, ids))
      .returning({ id: prescriptions.id });

    await logAudit({
      actor: operator,
      action: "prescription.bulk_cancel",
      entityType: "prescription",
      entityId: `${updated.length} records`,
      summary: `Bulk cancelled ${updated.length} prescriptions.`,
    });

    return NextResponse.json({ data: { count: updated.length } });
  }

  if (action === "delete") {
    const deleted = await db
      .delete(prescriptions)
      .where(inArray(prescriptions.id, ids))
      .returning({ id: prescriptions.id });

    await logAudit({
      actor: operator,
      action: "prescription.bulk_delete",
      entityType: "prescription",
      entityId: `${deleted.length} records`,
      summary: `Bulk deleted ${deleted.length} prescriptions.`,
    });

    return NextResponse.json({ data: { count: deleted.length } });
  }

  return NextResponse.json({ error: "Unsupported bulk action" }, { status: 400 });
}
