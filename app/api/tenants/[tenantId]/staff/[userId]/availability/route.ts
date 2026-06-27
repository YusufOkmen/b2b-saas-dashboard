import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { successResponse, errorResponse } from "@/lib/api-response";
import { UserRole } from "@prisma/client";

async function authoriseOwner(tenantId: string) {
  const session = await getSession();
  if (!session) return { error: errorResponse("Unauthorized.", 401) };
  if (
    session.role !== UserRole.SUPER_ADMIN &&
    (session.role !== UserRole.OWNER || session.tenantId !== tenantId)
  ) {
    return { error: errorResponse("Forbidden.", 403) };
  }
  return { error: null };
}

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

const windowSchema = z
  .object({
    dayOfWeek: z.number().int().min(0).max(6),
    startTime: z.string().regex(TIME_RE, "startTime must be HH:mm"),
    endTime: z.string().regex(TIME_RE, "endTime must be HH:mm"),
  })
  .refine((w) => w.startTime < w.endTime, {
    message: "Each day's start time must be before its end time.",
    path: ["endTime"],
  });

const putSchema = z.object({
  windows: z.array(windowSchema).max(7),
});

// GET /api/tenants/[tenantId]/staff/[userId]/availability
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ tenantId: string; userId: string }> }
) {
  const { tenantId, userId } = await params;
  const { error } = await authoriseOwner(tenantId);
  if (error) return error;

  const member = await prisma.user.findFirst({
    where: { id: userId, tenantId },
    select: { id: true },
  });
  if (!member) return errorResponse("Staff member not found.", 404);

  const windows = await prisma.staffAvailability.findMany({
    where: { userId },
    orderBy: { dayOfWeek: "asc" },
    select: { dayOfWeek: true, startTime: true, endTime: true },
  });

  return successResponse(windows);
}

// PUT /api/tenants/[tenantId]/staff/[userId]/availability
// Replaces the staff member's entire weekly schedule.
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ tenantId: string; userId: string }> }
) {
  const { tenantId, userId } = await params;
  const { error } = await authoriseOwner(tenantId);
  if (error) return error;

  const member = await prisma.user.findFirst({
    where: { id: userId, tenantId },
    select: { id: true },
  });
  if (!member) return errorResponse("Staff member not found.", 404);

  const body: unknown = await request.json().catch(() => null);
  const parsed = putSchema.safeParse(body);
  if (!parsed.success) {
    return errorResponse(parsed.error.issues[0]?.message ?? "Invalid input.", 422);
  }

  const days = parsed.data.windows.map((w) => w.dayOfWeek);
  if (new Set(days).size !== days.length) {
    return errorResponse("Each weekday can appear at most once.", 422);
  }

  await prisma.$transaction([
    prisma.staffAvailability.deleteMany({ where: { userId } }),
    prisma.staffAvailability.createMany({
      data: parsed.data.windows.map((w) => ({ ...w, userId })),
    }),
  ]);

  const windows = await prisma.staffAvailability.findMany({
    where: { userId },
    orderBy: { dayOfWeek: "asc" },
    select: { dayOfWeek: true, startTime: true, endTime: true },
  });

  return successResponse(windows);
}
