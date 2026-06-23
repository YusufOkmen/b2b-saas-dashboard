import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { successResponse, errorResponse } from "@/lib/api-response";

/**
 * GET /api/public/[slug]/services
 *
 * Public endpoint — no authentication required.
 * Returns all services belonging to the tenant identified by `slug`.
 */
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params;
  const tenant = await prisma.tenant.findUnique({
    where: { slug },
    select: { id: true },
  });

  if (!tenant) {
    return errorResponse("Business not found.", 404);
  }

  const services = await prisma.service.findMany({
    where: { tenantId: tenant.id },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      title: true,
      durationMin: true,
      price: true,
    },
  });

  return successResponse(services);
}
