import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { successResponse, errorResponse } from "@/lib/api-response";

export async function GET() {
  const session = await getSession();

  if (!session) {
    return errorResponse("Unauthorized.", 401);
  }

  const user = await prisma.user.findUnique({
    where: { id: session.sub },
    select: { id: true, email: true, role: true, tenantId: true, createdAt: true },
  });

  if (!user) {
    return errorResponse("User not found.", 404);
  }

  return successResponse(user);
}
