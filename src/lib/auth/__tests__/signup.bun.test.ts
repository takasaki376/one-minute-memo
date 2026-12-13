import { beforeEach, describe, expect, it, mock } from "bun:test";

import { AuthNotConfiguredError } from "../authErrors";

const createUser = mock(
  async (_input: { email: string; password: string }) => ({ uid: "uid-1" }),
);
const deleteUser = mock(async (_uid: string) => undefined);
const getUserByEmail = mock(
  async (
    _email: string,
  ): Promise<{
    uid: string;
    emailVerified: boolean;
    metadata: { creationTime: string };
  }> => {
    throw Object.assign(new Error("not found"), { code: "auth/user-not-found" });
  },
);

mock.module("@/lib/firebase/admin", () => ({
  getFirebaseAdminAuth: () => ({
    createUser,
    deleteUser,
    getUserByEmail,
  }),
  getFirebaseAdminApp: () => null,
}));

const { createAuthUser, sendSignupVerificationEmail } = await import(
  "../signup"
);

describe("sendSignupVerificationEmail", () => {
  beforeEach(() => {
    process.env.FIREBASE_WEB_API_KEY = "test-api-key";
  });

  it("throws AuthNotConfiguredError when API key is missing", async () => {
    delete process.env.FIREBASE_WEB_API_KEY;
    await expect(
      sendSignupVerificationEmail("user@example.com", "secret1"),
    ).rejects.toBeInstanceOf(AuthNotConfiguredError);
  });

  it("signs in then requests VERIFY_EMAIL oob code", async () => {
    const calls: Array<{ url: string; body: unknown }> = [];
    const fetchImpl = mock(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      calls.push({
        url,
        body: init?.body ? JSON.parse(String(init.body)) : null,
      });

      if (url.includes("signInWithPassword")) {
        return new Response(JSON.stringify({ idToken: "id-token-1" }), {
          status: 200,
        });
      }
      return new Response("{}", { status: 200 });
    });

    await sendSignupVerificationEmail(
      "user@example.com",
      "secret1",
      fetchImpl as unknown as typeof fetch,
    );

    expect(calls).toHaveLength(2);
    expect(calls[0]?.url).toContain("accounts:signInWithPassword");
    expect(calls[0]?.body).toEqual({
      email: "user@example.com",
      password: "secret1",
      returnSecureToken: true,
    });
    expect(calls[1]?.url).toContain("accounts:sendOobCode");
    expect(calls[1]?.body).toEqual({
      requestType: "VERIFY_EMAIL",
      idToken: "id-token-1",
    });
  });
});

describe("createAuthUser", () => {
  beforeEach(() => {
    createUser.mockReset();
    deleteUser.mockReset();
    getUserByEmail.mockReset();
    createUser.mockImplementation(async () => ({ uid: "uid-1" }));
    deleteUser.mockImplementation(async () => undefined);
    getUserByEmail.mockImplementation(async () => {
      throw Object.assign(new Error("not found"), {
        code: "auth/user-not-found",
      });
    });
    process.env.FIREBASE_WEB_API_KEY = "test-api-key";
  });

  it("creates a user and sends verification email", async () => {
    const fetchImpl = mock(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("signInWithPassword")) {
        return new Response(JSON.stringify({ idToken: "id-token-1" }), {
          status: 200,
        });
      }
      return new Response("{}", { status: 200 });
    });

    await expect(
      createAuthUser("user@example.com", "secret1", {
        fetchImpl: fetchImpl as unknown as typeof fetch,
      }),
    ).resolves.toEqual({ uid: "uid-1" });

    expect(createUser).toHaveBeenCalledWith({
      email: "user@example.com",
      password: "secret1",
    });
    expect(deleteUser).not.toHaveBeenCalled();
  });

  it("deletes the user when verification email sending fails", async () => {
    const fetchImpl = mock(async () => {
      return new Response(
        JSON.stringify({ error: { message: "TOO_MANY_ATTEMPTS_TRY_LATER" } }),
        { status: 400 },
      );
    });

    await expect(
      createAuthUser("user@example.com", "secret1", {
        fetchImpl: fetchImpl as unknown as typeof fetch,
      }),
    ).rejects.toMatchObject({ code: "auth/too-many-requests" });

    expect(deleteUser).toHaveBeenCalledWith("uid-1");
  });

  it("replaces an unverified account after the hold period", async () => {
    getUserByEmail.mockImplementation(async () => ({
      uid: "old-uid",
      emailVerified: false,
      metadata: {
        creationTime: new Date(Date.now() - 25 * 60 * 60 * 1000).toISOString(),
      },
    }));

    await expect(
      createAuthUser("owner@example.com", "secret1", {
        fetchImpl: mock(async (input: RequestInfo | URL) => {
          const url = String(input);
          if (url.includes("signInWithPassword")) {
            return new Response(JSON.stringify({ idToken: "id-token-1" }), {
              status: 200,
            });
          }
          return new Response("{}", { status: 200 });
        }) as unknown as typeof fetch,
      }),
    ).resolves.toEqual({ uid: "uid-1" });

    expect(deleteUser).toHaveBeenCalledWith("old-uid");
    expect(createUser).toHaveBeenCalled();
  });

  it("keeps a recent unverified account so signup still reports it is taken", async () => {
    getUserByEmail.mockImplementation(async () => ({
      uid: "fresh-uid",
      emailVerified: false,
      metadata: { creationTime: new Date().toISOString() },
    }));
    createUser.mockImplementationOnce(async () => {
      throw Object.assign(new Error("already exists"), {
        code: "auth/email-already-exists",
      });
    });

    await expect(
      createAuthUser("owner@example.com", "secret1", {
        fetchImpl: mock(
          async () => new Response("{}", { status: 200 }),
        ) as unknown as typeof fetch,
      }),
    ).rejects.toMatchObject({ code: "auth/email-already-exists" });

    expect(deleteUser).not.toHaveBeenCalled();
  });

  it("maps Admin email-already-exists from createUser", async () => {
    createUser.mockImplementationOnce(async () => {
      throw Object.assign(new Error("already exists"), {
        code: "auth/email-already-exists",
      });
    });

    await expect(
      createAuthUser("user@example.com", "secret1", {
        fetchImpl: mock(
          async () => new Response("{}", { status: 200 }),
        ) as unknown as typeof fetch,
      }),
    ).rejects.toMatchObject({ code: "auth/email-already-exists" });
  });

  it("retries delete and surfaces rollback failure when cleanup fails", async () => {
    const fetchImpl = mock(async () => {
      return new Response(
        JSON.stringify({ error: { message: "TOO_MANY_ATTEMPTS_TRY_LATER" } }),
        { status: 400 },
      );
    });
    deleteUser.mockImplementation(async () => {
      throw new Error("delete failed");
    });

    let thrown: unknown;
    try {
      await createAuthUser("user@example.com", "secret1", {
        fetchImpl: fetchImpl as unknown as typeof fetch,
        sink: () => undefined,
      });
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toMatchObject({ code: "auth/internal-error" });
    const message = String((thrown as { message?: unknown }).message ?? "");
    expect(message.includes("rollback")).toBe(true);
    expect(message.includes("uid-1")).toBe(false);
    expect(deleteUser.mock.calls.length).toBeGreaterThanOrEqual(3);
  });
});
