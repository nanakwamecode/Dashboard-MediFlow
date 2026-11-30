import { NextRequest, NextResponse } from "next/server";
import { db, ensureControlSchema } from "@/lib/db";
import { patients } from "@/lib/schema";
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

  const action = body.action;
  const ids = Array.isArray(body.ids)
    ? body.ids.filter((x): x is string => typeof x === "string" && x.length > 0)
    : [];

  if (ids.length === 0) {
    return NextResponse.json(
      { error: "At least one patient ID is required." },
      { status: 400 }
    );
  }

  if (action === "delete") {
    const deleted = await db
      .delete(patients)
      .where(inArray(patients.id, ids))
      .returning({ id: patients.id, name: patients.name });

    await logAudit({
      actor: operator,
      action: "patient.bulk_delete",
      entityType: "patient",
      entityId: `${deleted.length} records`,
      summary: `Bulk deleted ${deleted.length} patient records (cascading vitals, consults, labs, Rx).`,
      details: { deletedNames: deleted.map((d) => d.name) },
    });

    return NextResponse.json({ data: { deletedCount: deleted.length } });
  }

  return NextResponse.json({ error: "Unsupported bulk action" }, { status: 400 });
}
