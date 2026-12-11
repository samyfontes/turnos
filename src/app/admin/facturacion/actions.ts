"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/admin";
import { db } from "@/lib/db";
import {
  generateStatement,
  markStatementPaid,
  markStatementSent,
  PERIOD_RE,
  sendStatement,
  StatementError,
  unmarkStatementPaid,
  updatePlan,
  voidStatement,
} from "@/lib/statements";
import { localToUtc } from "@/lib/time";

export type AdminState = { error?: string; ok?: string } | undefined;

const id = z.string().min(1);
const money = (v: FormDataEntryValue | null) => z.coerce.number().int().min(0).max(10_000_000).parse(String(v ?? "").replace(/\D/g, "") || "0");

async function run(fn: () => Promise<unknown>, ok?: string): Promise<AdminState> {
  await requireAdmin();
  try {
    await fn();
  } catch (e) {
    if (e instanceof StatementError || e instanceof z.ZodError) return { error: e instanceof z.ZodError ? "Datos inválidos" : e.message };
    console.error("[admin/facturacion]", e);
    return { error: "No se pudo completar. Mirá los logs." };
  }
  revalidatePath("/admin/facturacion");
  revalidatePath("/admin");
  return ok ? { ok } : undefined;
}

export async function generateAction(formData: FormData) {
  await run(() => generateStatement(id.parse(formData.get("businessId")), z.string().regex(PERIOD_RE).parse(formData.get("period"))));
}

export async function generateAllAction(formData: FormData) {
  await run(async () => {
    const period = z.string().regex(PERIOD_RE).parse(formData.get("period"));
    const subs = await db.subscription.findMany({ select: { businessId: true, business: { select: { statements: { where: { period }, select: { status: true } } } } } });
    for (const s of subs) {
      const st = s.business.statements[0];
      if (!st || st.status === "DRAFT") await generateStatement(s.businessId, period);
    }
  });
}

export async function sendAction(_: AdminState, formData: FormData): Promise<AdminState> {
  return run(() => sendStatement(id.parse(formData.get("statementId"))), "Enviada por email");
}

export async function markSentAction(formData: FormData) {
  await run(() => markStatementSent(id.parse(formData.get("statementId"))));
}

export async function markPaidStatementAction(formData: FormData) {
  await run(() => markStatementPaid(id.parse(formData.get("statementId"))));
}

export async function voidAction(formData: FormData) {
  await run(() => voidStatement(id.parse(formData.get("statementId"))));
}

export async function updatePlanAction(_: AdminState, formData: FormData): Promise<AdminState> {
  return run(async () => {
    const until = String(formData.get("discountUntil") ?? "");
    const capRaw = String(formData.get("capArs") ?? "").trim();
    await updatePlan(id.parse(formData.get("businessId")), {
      plan: z.enum(["FIXED", "PER_BOOKING"]).parse(formData.get("plan")),
      priceArs: money(formData.get("priceArs")),
      perBookingArs: money(formData.get("perBookingArs")),
      includedBookings: money(formData.get("includedBookings")),
      capArs: capRaw === "" ? null : money(capRaw),
      whatsappAutoArs: money(formData.get("whatsappAutoArs")),
      discountPct: z.coerce.number().int().min(0).max(100).parse(formData.get("discountPct") || 0),
      discountUntil: /^\d{4}-\d{2}-\d{2}$/.test(until) ? localToUtc(until, 0, "America/Argentina/Mendoza") : null,
    });
  }, "Plan guardado");
}

export async function unmarkPaidAction(formData: FormData) {
  await run(() => unmarkStatementPaid(id.parse(formData.get("statementId"))));
}
