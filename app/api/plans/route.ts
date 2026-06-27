import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { successResponse, errorResponse } from "@/lib/api-response";
import { UserRole } from "@prisma/client";

async function requireSuperAdmin() {
  const session = await getSession();
  if (!session || session.role !== UserRole.SUPER_ADMIN) {
    return { error: errorResponse("Forbidden.", 403) };
  }
  return { error: null };
}

const createPlanSchema = z.object({
  name: z.string().min(2).max(80),
  price: z.number().nonnegative(),
  max_appointments: z.number().int().positive(),
  stripePriceId: z.string().min(3).optional().nullable(),
});

export async function GET() {
  const { error } = await requireSuperAdmin();
  if (error) return error;

  const plans = await prisma.plan.findMany({ orderBy: { price: "asc" } });
  return successResponse(plans);
}

export async function POST(request: NextRequest) {
  const { error } = await requireSuperAdmin();
  if (error) return error;

  const body: unknown = await request.json().catch(() => null);
  const parsed = createPlanSchema.safeParse(body);

  if (!parsed.success) {
    return errorResponse(parsed.error.issues[0]?.message ?? "Invalid input.", 422);
  }

  const plan = await prisma.plan.create({ data: parsed.data });
  return successResponse(plan, 201);
}
