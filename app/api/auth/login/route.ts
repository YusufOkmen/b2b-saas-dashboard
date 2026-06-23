import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { signToken, getCookieName } from "@/lib/auth";
import { successResponse, errorResponse } from "@/lib/api-response";

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export async function POST(request: NextRequest) {
  const body: unknown = await request.json().catch(() => null);
  const parsed = loginSchema.safeParse(body);

  if (!parsed.success) {
    return errorResponse("Invalid credentials.", 400);
  }

  const { email, password } = parsed.data;

  const user = await prisma.user.findUnique({ where: { email } });

  if (!user) {
    // Constant-time response to prevent user enumeration
    await bcrypt.compare(password, "$2a$12$placeholderHashToAvoidTimingAttack.");
    return errorResponse("Invalid credentials.", 401);
  }

  const passwordMatch = await bcrypt.compare(password, user.password);

  if (!passwordMatch) {
    return errorResponse("Invalid credentials.", 401);
  }

  const token = await signToken({
    sub: user.id,
    email: user.email,
    role: user.role,
    tenantId: user.tenantId,
  });

  const response = successResponse(
    { id: user.id, email: user.email, role: user.role, tenantId: user.tenantId },
    200
  );

  // Set httpOnly cookie so the token is never accessible from JS
  response.cookies.set({
    name: getCookieName(),
    value: token,
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 7, // 7 days
  });

  return response;
}
