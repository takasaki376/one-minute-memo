import { NextResponse } from "next/server";

import { fail, ok } from "@/lib/api/envelope";
import type { AuthSessionData, SessionUser } from "@/types/auth";

import {
  asAuthErrorCode,
  authErrorHttpStatus,
  toAuthApiError,
} from "./apiError";
import {
  annotateAuthFailure,
  createAuthRequestId,
  logAuthHandlerFault,
  resolveAuthFailureRequestId,
} from "./authDiagnostics";
import {
  AUTH_ERROR_CODES,
  authErrorMessage,
} from "./errorContract";
import { AuthNotConfiguredError, EmailNotVerifiedError } from "./authErrors";
import {
  decodedIdTokenToSessionUser,
  isVerifiedEmail,
  type DecodedIdTokenLike,
} from "./sessionUser";

export type SessionHandlerDeps = {
  getAuthCookie: () => Promise<string | undefined>;
  verifySessionCookie: (sessionCookie: string) => Promise<DecodedIdTokenLike>;
  clearAuthCookie: () => Promise<void>;
  isAuthConfigured: () => boolean;
};

/**
 * GET /api/auth/session (PJ1-199-01 / PJ1-201):
 * - no cookie → 200 { user: null, configured }
 * - valid cookie → 200 { user, configured: true }
 * - invalid cookie → 401 AUTH_UNAUTHENTICATED (+ clear cookie)
 */
export async function handleSessionGet(
  deps: SessionHandlerDeps,
): Promise<Response> {
  const requestId = createAuthRequestId();
  const route = "/api/auth/session";

  let sessionCookie: string | undefined;
  try {
    sessionCookie = await deps.getAuthCookie();
  } catch (error) {
    const annotated = annotateAuthFailure(error, {
      stage: "cookie.read",
      requestId,
      diagnosticClass: "cookie.read_failed",
    });
    const failure = toAuthApiError(annotated);
    const status = authErrorHttpStatus(
      asAuthErrorCode(failure.error.code),
    );
    logAuthHandlerFault({
      error: annotated,
      requestId,
      route,
      httpStatus: status,
      publicErrorCode: failure.error.code,
    });
    return NextResponse.json(failure, { status });
  }

  if (!sessionCookie) {
    const data: AuthSessionData = {
      user: null,
      configured: deps.isAuthConfigured(),
    };
    return NextResponse.json(ok(data), { status: 200 });
  }

  try {
    const decoded = await deps.verifySessionCookie(sessionCookie);
    if (!isVerifiedEmail(decoded)) {
      throw new EmailNotVerifiedError();
    }
    const user: SessionUser = decodedIdTokenToSessionUser(decoded);
    const data: AuthSessionData = { user, configured: true };
    return NextResponse.json(ok(data), { status: 200 });
  } catch (error) {
    if (error instanceof AuthNotConfiguredError) {
      const annotated = annotateAuthFailure(error, {
        stage: "admin.initialize",
        requestId,
        diagnosticClass: "config.missing_env",
      });
      const failure = toAuthApiError(annotated);
      const status = authErrorHttpStatus(AUTH_ERROR_CODES.NOT_CONFIGURED);
      logAuthHandlerFault({
        error: annotated,
        requestId: resolveAuthFailureRequestId(annotated) ?? requestId,
        route,
        httpStatus: status,
        publicErrorCode: failure.error.code,
      });
      return NextResponse.json(failure, { status });
    }

    try {
      await deps.clearAuthCookie();
    } catch {
      // best-effort clear; still return unauthenticated
    }

    // Invalid / expired session → 401 (not a server fault log)
    return NextResponse.json(
      fail(
        AUTH_ERROR_CODES.UNAUTHENTICATED,
        authErrorMessage(AUTH_ERROR_CODES.UNAUTHENTICATED),
      ),
      { status: 401 },
    );
  }
}
