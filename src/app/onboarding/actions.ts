"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { consume, LIMITS, RateLimitError } from "@/lib/rate-limit";
import { RESERVED_SLUGS, slugify } from "@/lib/slug";
import { normalizeArPhone } from "@/lib/phone";

const TRIAL_DAYS = 14;
const DEFAULT_PRICE_ARS = 20000;

const schema = z.object({
  name: z.string().trim().min(2, "Poné el nombre de tu barbería").max(60),
  ownerName: z.string().trim().min(2, "Poné tu nombre").max(40),
  phone: z.string().trim().optional(),
  address: z.string().trim().max(120).optional(),
});

export type OnboardingState = { error?: string } | undefined;

async function uniqueSlug(name: string) {
  const base = slugify(name) || "barberia";
  for (let i = 0; i < 50; i++) {
    const slug = i === 0 ? base : `${base}-${i + 1}`;
    if (RESERVED_SLUGS.has(slug)) continue;
    if (!(await db.business.findUnique({ where: { slug }, select: { id: true } }))) return slug;
  }
  return `${base}-${Date.now().toString(36)}`;
}

export async function createBusiness(_: OnboardingState, formData: FormData): Promise<OnboardingState> {
  const user = await requireUser();
  const limit = await consume(`onboarding:${user.id}`, LIMITS.onboardingPerUser);
  if (!limit.allowed) return { error: new RateLimitError(limit.retryAfter ?? 3600).message };
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { name, ownerName, address } = parsed.data;
  const phone = parsed.data.phone ? normalizeArPhone(parsed.data.phone) : null;
  if (parsed.data.phone && !phone) return { error: "El teléfono no parece válido" };

  if (await db.membership.findFirst({ where: { userId: user.id } })) redirect("/panel");

  const slug = await uniqueSlug(name);
  await db.$transaction(async (tx) => {
    const business = await tx.business.create({
      data: {
        slug,
        name,
        phone,
        address: address || null,
        memberships: { create: { userId: user.id, role: "OWNER" } },
        subscription: {
          create: {
            status: "TRIAL",
            priceArs: DEFAULT_PRICE_ARS,
            trialEndsAt: new Date(Date.now() + TRIAL_DAYS * 86_400_000),
          },
        },
      },
    });
    const service = await tx.service.create({
      data: { businessId: business.id, name: "Corte", durationMinutes: 30, priceArs: 10000 },
    });
    // Horario típico de barbería (editable): martes a sábado, 9–13 y 16–20
    const hours = [2, 3, 4, 5, 6].flatMap((weekday) => [
      { weekday, startMinute: 9 * 60, endMinute: 13 * 60 },
      { weekday, startMinute: 16 * 60, endMinute: 20 * 60 },
    ]);
    await tx.staff.create({
      data: {
        businessId: business.id,
        userId: user.id,
        name: ownerName,
        services: { create: { serviceId: service.id } },
        workingHours: { create: hours },
      },
    });
    await tx.user.update({ where: { id: user.id }, data: { name: ownerName } });
  });

  redirect("/panel?bienvenida=1");
}
