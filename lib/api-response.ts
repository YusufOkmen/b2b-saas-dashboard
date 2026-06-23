import { NextResponse } from "next/server";

type ApiSuccessResponse<T> = {
  success: true;
  data: T;
};

type ApiErrorResponse = {
  success: false;
  error: string;
};

export function successResponse<T>(data: T, status: number = 200): NextResponse {
  const body: ApiSuccessResponse<T> = { success: true, data };
  return NextResponse.json(body, { status });
}

export function errorResponse(message: string, status: number = 400): NextResponse {
  const body: ApiErrorResponse = { success: false, error: message };
  return NextResponse.json(body, { status });
}
