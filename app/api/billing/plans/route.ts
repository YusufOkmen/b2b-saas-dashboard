import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { successResponse, errorResponse } from "@/lib/api-response";
import { isStripeConfigured } from "@/lib/stripe";

/** List upgradeable plans for the authenticated tenant (OWNER/STAFF). */
export async function GET() {
  const session = await getSession();
  if (!session?.tenantId) {
    return errorResponse("Unauthorized.", 401);
  }

  const [tenant, plans] = await Promise.all([
    prisma.tenant.findUnique({
      where: { id: session.tenantId },
      select: { planId: true, subscriptionStatus: true },
    }),
    prisma.plan.findMany({
      orderBy: { price: "asc" },
      select: {
        id: true,
        name: true,
        price: true,
        max_appointments: true,
        stripePriceId: true,
      },
    }),
  ]);

  if (!tenant) {
    return errorResponse("Tenant not found.", 404);
  }

  return successResponse({
    currentPlanId: tenant.planId,
    subscriptionStatus: tenant.subscriptionStatus,
    stripeEnabled: isStripeConfigured(),
    plans,
  });
}
