import { toNextJsHandler } from "better-auth/next-js";
import type { NextRequest } from "next/server";
import { auth } from "@/lib/auth";
import { handleApiError } from "@/lib/http";
import {
  enforceLoginRateLimit,
  extractClientIp,
} from "@/lib/services/rate-limit";

const handlers = toNextJsHandler(auth);

export const GET = handlers.GET;

export async function POST(request: NextRequest) {
  const pathname = request.nextUrl.pathname.replace(/\/+$/, "");

  if (pathname === "/api/auth/sign-in/email") {
    try {
      const ip = extractClientIp(request.headers);
      let email: string | undefined;

      try {
        const cloned = request.clone();
        const body = (await cloned.json()) as { email?: unknown } | null;
        if (body && typeof body.email === "string") {
          email = body.email;
        }
      } catch {
        // Malformed JSON will still be rejected downstream by Better-Auth;
        // per-IP rate limit still applies.
      }

      await enforceLoginRateLimit({ ip, email });
    } catch (error) {
      return handleApiError(error);
    }
  }

  return handlers.POST(request);
}
