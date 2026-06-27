import { NextRequest } from "next/server";
import { z } from "zod";
import { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { successResponse, errorResponse } from "@/lib/api-response";
import { appUrl, getStripe, isStripeConfigured } from "@/lib/stripe";

const bodySchema = z.object({
  planId: z.string().uuid(),
});

export async function POST(request: NextRequest) {
  if (!isStripeConfigured()) {
    return errorResponse("Billing is not configured.", 503);
  }

  const session = await getSession();
  if (!session?.tenantId) {
    return errorResponse("Unauthorized.", 401);
  }
  if (session.role !== UserRole.OWNER) {
    return errorResponse("Only the account owner can change the subscription.", 403);
  }

  const body: unknown = await request.json().catch(() => null);
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return errorResponse(parsed.error.issues[0]?.message ?? "Invalid input.", 422);
  }

  const [tenant, plan, owner] = await Promise.all([
    prisma.tenant.findUnique({
      where: { id: session.tenantId },
      select: {
        id: true,
        name: true,
        planId: true,
        stripeCustomerId: true,
      },
    }),
    prisma.plan.findUnique({
      where: { id: parsed.data.planId },
      select: { id: true, name: true, stripePriceId: true },
    }),
    prisma.user.findUnique({
      where: { id: session.sub },
      select: { email: true },
    }),
  ]);

  if (!tenant || !owner) {
    return errorResponse("Tenant not found.", 404);
  }
  if (!plan) {
    return errorResponse("Plan not found.", 404);
  }
  if (!plan.stripePriceId) {
    return errorResponse("This plan is not available for online checkout.", 422);
  }
  if (tenant.planId === plan.id) {
    return errorResponse("You are already on this plan.", 409);
  }

  const stripe = getStripe();
  let customerId = tenant.stripeCustomerId;

  if (!customerId) {
    const customer = await stripe.customers.create({
      email: owner.email,
      name: tenant.name,
      metadata: { tenantId: tenant.id },
    });
    customerId = customer.id;
    await prisma.tenant.update({
      where: { id: tenant.id },
      data: { stripeCustomerId: customerId },
    });
  }

  const base = appUrl();
  const checkoutSession = await stripe.checkout.sessions.create({
    mode: "subscription",
    customer: customerId,
    line_items: [{ price: plan.stripePriceId, quantity: 1 }],
    metadata: {
      tenantId: tenant.id,
      planId: plan.id,
    },
    subscription_data: {
      metadata: {
        tenantId: tenant.id,
        planId: plan.id,
      },
    },
    success_url: `${base}/dashboard/settings?billing=success`,
    cancel_url: `${base}/dashboard/settings?billing=cancelled`,
  });

  if (!checkoutSession.url) {
    return errorResponse("Unable to start checkout.", 500);
  }

  return successResponse({ url: checkoutSession.url });
}
