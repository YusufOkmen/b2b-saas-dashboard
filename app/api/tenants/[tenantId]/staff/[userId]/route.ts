import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { successResponse, errorResponse } from "@/lib/api-response";
import { UserRole } from "@prisma/client";

async function authoriseOwner(tenantId: string) {
  const session = await getSession();
  if (!session) return { session: null, error: errorResponse("Unauthorized.", 401) };
  if (
    session.role !== UserRole.SUPER_ADMIN &&
    (session.role !== UserRole.OWNER || session.tenantId !== tenantId)
  ) {
    return { session: null, error: errorResponse("Forbidden.", 403) };
  }
  return { session, error: null };
}

// DELETE /api/tenants/[tenantId]/staff/[userId]
export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ tenantId: string; userId: string }> }
) {
  const { tenantId, userId } = await params;
  const { session, error } = await authoriseOwner(tenantId);
  if (error) return error;

  // Prevent owner from deleting themselves
  if (session?.sub === userId) {
    return errorResponse("You cannot remove yourself.", 400);
  }

  const member = await prisma.user.findFirst({
    where: { id: userId, tenantId },
    select: { id: true, role: true },
  });

  if (!member) return errorResponse("Staff member not found.", 404);

  // Prevent deleting the tenant owner
  if (member.role === UserRole.OWNER) {
    return errorResponse("The tenant owner cannot be removed.", 400);
  }

  await prisma.user.delete({ where: { id: userId } });
  return successResponse({ deleted: true });
}
