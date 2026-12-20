"use server";

import { requireBrandAccess } from "@/core/auth/session";
import { generateReport } from "@/core/learning/reports";
import { safeAction, type ActionResult } from "@/lib/action";

export async function generateReportAction(brandId: string, kind: "weekly" | "monthly"): Promise<ActionResult<string>> {
  return safeAction(async () => {
    await requireBrandAccess(brandId, "editor");
    const res = await generateReport(brandId, kind);
    return res.id;
  }, "Bilan généré.");
}
