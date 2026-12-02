import { NextRequest, NextResponse } from "next/server";
import { db, ensureControlSchema } from "@/lib/db";
import { customLabTests } from "@/lib/schema";
import { requireAccess } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { LAB_CATEGORIES } from "@/lib/clinical";
import { desc, eq } from "drizzle-orm";

export async function GET() {
  const auth = await requireAccess({ anyNav: ["labs", "patients", "overview"] });
  if (!auth.ok) return auth.response;

  await ensureControlSchema();
  const custom = await db
    .select()
    .from(customLabTests)
    .orderBy(desc(customLabTests.createdAt));

  return NextResponse.json({
    data: {
      standardCategories: LAB_CATEGORIES,
      customTests: custom,
    },
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireAccess({ anyNav: ["labs"], tab: "tab:labs_catalog" });
  if (!auth.ok) return auth.response;
  const operator = auth.operator;

  await ensureControlSchema();
  const body = (await req.json().catch(() => null)) as Record<
    string,
    unknown
  > | null;
  if (!body) {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const category =
    typeof body.category === "string" && body.category.trim()
      ? body.category.trim()
      : "Custom / Special";
  const testName =
    typeof body.testName === "string" ? body.testName.trim() : "";
  if (!testName) {
    return NextResponse.json(
      { error: "Test name is required" },
      { status: 400 }
    );
  }

  const [created] = await db
    .insert(customLabTests)
    .values({
      category,
      testName,
      defaultUnit:
        typeof body.defaultUnit === "string" && body.defaultUnit.trim()
          ? body.defaultUnit.trim()
          : null,
      defaultRef:
        typeof body.defaultRef === "string" && body.defaultRef.trim()
          ? body.defaultRef.trim()
          : null,
      enabled: true,
    })
    .returning();

  await logAudit({
    actor: operator,
    action: "catalog.create",
    entityType: "catalog",
    entityId: created.id,
    summary: `Added custom lab test "${created.testName}" under ${created.category}.`,
  });

  return NextResponse.json({ data: created }, { status: 201 });
}

export async function DELETE(req: NextRequest) {
  const auth = await requireAccess({ anyNav: ["labs"], tab: "tab:labs_catalog" });
  if (!auth.ok) return auth.response;
  const operator = auth.operator;

  await ensureControlSchema();
  const idParam = req.nextUrl.searchParams.get("id");
  const id = idParam ? parseInt(idParam, 10) : NaN;
  if (isNaN(id)) {
    return NextResponse.json({ error: "Invalid test ID" }, { status: 400 });
  }

  const [deleted] = await db
    .delete(customLabTests)
    .where(eq(customLabTests.id, id))
    .returning();

  if (!deleted) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  await logAudit({
    actor: operator,
    action: "catalog.delete",
    entityType: "catalog",
    entityId: id,
    summary: `Removed custom lab test "${deleted.testName}".`,
  });

  return NextResponse.json({ data: { id } });
}
