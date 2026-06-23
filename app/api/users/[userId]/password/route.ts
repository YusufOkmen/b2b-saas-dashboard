import { NextRequest } from "next/server";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { successResponse, errorResponse } from "@/lib/api-response";

const schema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8),
});

// PATCH /api/users/[userId]/password
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ userId: string }> }
) {
  const { userId } = await params;
  const session = await getSession();

  if (!session) return errorResponse("Unauthorized.", 401);

  // Users may only change their own password
  if (session.sub !== userId) return errorResponse("Forbidden.", 403);

  const body: unknown = await request.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) return errorResponse(parsed.error.issues[0]?.message ?? "Invalid input.", 422);

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, password: true },
  });

  if (!user) return errorResponse("User not found.", 404);

  const valid = await bcrypt.compare(parsed.data.currentPassword, user.password);
  if (!valid) return errorResponse("Current password is incorrect.", 401);

  const hashed = await bcrypt.hash(parsed.data.newPassword, 12);
  await prisma.user.update({ where: { id: userId }, data: { password: hashed } });

  return successResponse({ updated: true });
}
