import { beforeEach, describe, expect, it, mock } from "bun:test";

import { SYNC_ERROR_CODES } from "../errorContract";

const getAuthCookie = mock(async () => "session-cookie" as string | undefined);
const verifyAuthSessionCookie = mock(async (_sessionCookie: string) => ({
  uid: "uid-1",
  email: "alice@acme.example",
  email_verified: false as boolean | undefined,
}));

mock.module("@/lib/auth/authCookies", () => ({
  getAuthCookie,
}));

mock.module("@/lib/auth/sessionToken", () => ({
  verifyAuthSessionCookie,
}));

mock.module("@/lib/firebase/admin", () => ({
  getFirebaseAdminApp: () => null,
  getFirebaseAdminAuth: () => null,
}));

const { readSyncState } = await import("../syncRoutes");

describe("GET /api/sync/state", () => {
  beforeEach(() => {
    getAuthCookie.mockReset();
    verifyAuthSessionCookie.mockReset();
    getAuthCookie.mockImplementation(async () => "session-cookie");
    verifyAuthSessionCookie.mockImplementation(async () => ({
      uid: "uid-1",
      email: "alice@acme.example",
      email_verified: false,
    }));
  });

  it("rejects a session whose email is not verified", async () => {
    const response = await readSyncState(
      new Request("http://localhost/api/sync/state"),
    );

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toEqual({
      success: false,
      error: {
        code: SYNC_ERROR_CODES.UNAUTHENTICATED,
        message: expect.any(String),
      },
    });
    expect(verifyAuthSessionCookie).toHaveBeenCalledWith("session-cookie");
  });

  it("rejects a session that omits email_verified", async () => {
    verifyAuthSessionCookie.mockImplementationOnce(async () => ({
      uid: "uid-1",
      email: "alice@acme.example",
      email_verified: undefined,
    }));

    const response = await readSyncState(
      new Request("http://localhost/api/sync/state"),
    );

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toMatchObject({
      success: false,
      error: { code: SYNC_ERROR_CODES.UNAUTHENTICATED },
    });
  });
});
