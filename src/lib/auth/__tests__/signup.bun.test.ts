import { beforeEach, describe, expect, it, mock } from "bun:test";

import type { MemoRecord } from "@/types/memo";

import { handleSyncPull } from "@/lib/sync/syncHandlers";
import type { SyncStore } from "@/lib/sync/syncExecute";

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

  it("resends verification for the same unverified uid and does not delete it", async () => {
    getUserByEmail.mockImplementation(async () => ({
      uid: "existing-uid",
      emailVerified: false,
      metadata: { creationTime: "2026-01-01T00:00:00.000Z" },
    }));
    const calls: string[] = [];
    const fetchImpl = mock(async (input: RequestInfo | URL) => {
      const url = String(input);
      calls.push(url);
      if (url.includes("signInWithPassword")) {
        return new Response(JSON.stringify({ idToken: "existing-token" }), {
          status: 200,
        });
      }
      return new Response("{}", { status: 200 });
    });

    await expect(
      createAuthUser("owner@example.com", "secret1", {
        fetchImpl: fetchImpl as unknown as typeof fetch,
      }),
    ).resolves.toEqual({ uid: "existing-uid" });

    expect(createUser).not.toHaveBeenCalled();
    expect(deleteUser).not.toHaveBeenCalled();
    expect(calls.some((url) => url.includes("signInWithPassword"))).toBe(true);
    expect(calls.some((url) => url.includes("sendOobCode"))).toBe(true);
  });

  it("keeps cloud memos readable for the same uid after the verification email is resent", async () => {
    getUserByEmail.mockImplementation(async () => ({
      uid: "existing-uid",
      emailVerified: false,
      metadata: { creationTime: "2026-01-01T00:00:00.000Z" },
    }));
    const fetchImpl = mock(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("signInWithPassword")) {
        return new Response(JSON.stringify({ idToken: "existing-token" }), {
          status: 200,
        });
      }
      return new Response("{}", { status: 200 });
    });

    const created = await createAuthUser("owner@example.com", "secret1", {
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    const memo: MemoRecord = {
      id: "memo-1",
      sessionId: "sess-1",
      themeId: "theme-0001",
      order: 1,
      textContent: "端末Aで同期したメモ",
      handwritingType: "none",
      createdAt: "2026-03-01T00:00:00.000Z",
      updatedAt: "2026-03-01T00:00:01.000Z",
    };
    const store: SyncStore = {
      async load(uid: string) {
        expect(uid).toBe(created.uid);
        return {
          memos: new Map([[memo.id, memo]]),
          sessions: new Map(),
          themes: new Map(),
          themeSettings: new Map(),
        };
      },
      async writeUpload() {
        throw new Error("upload is not part of this restore");
      },
      async getLastSyncedAt() {
        return "2026-03-02T00:00:00.000Z";
      },
      async setLastSyncedAt() {
        return undefined;
      },
    };

    const response = await handleSyncPull(
      created.uid,
      { memos: [], sessions: [], themes: [], themeSettings: [] },
      store,
    );

    expect(response.status).toBe(200);
    const json = (await response.json()) as {
      data: { memos: MemoRecord[] };
    };
    expect(json.data.memos).toEqual([memo]);
    expect(deleteUser).not.toHaveBeenCalled();
  });

  it("does not delete an unverified account when the password does not match", async () => {
    getUserByEmail.mockImplementation(async () => ({
      uid: "existing-uid",
      emailVerified: false,
      metadata: { creationTime: "2026-01-01T00:00:00.000Z" },
    }));
    const fetchImpl = mock(async () => {
      return new Response(
        JSON.stringify({ error: { message: "INVALID_PASSWORD" } }),
        { status: 400 },
      );
    });

    await expect(
      createAuthUser("owner@example.com", "wrong-password", {
        fetchImpl: fetchImpl as unknown as typeof fetch,
      }),
    ).rejects.toMatchObject({ code: "auth/email-already-exists" });

    expect(createUser).not.toHaveBeenCalled();
    expect(deleteUser).not.toHaveBeenCalled();
  });

  it("keeps a resend failure that is not a wrong password", async () => {
    getUserByEmail.mockImplementation(async () => ({
      uid: "existing-uid",
      emailVerified: false,
      metadata: { creationTime: "2026-01-01T00:00:00.000Z" },
    }));
    const fetchImpl = mock(async () => {
      return new Response(
        JSON.stringify({ error: { message: "TOO_MANY_ATTEMPTS_TRY_LATER" } }),
        { status: 400 },
      );
    });

    await expect(
      createAuthUser("owner@example.com", "secret1", {
        fetchImpl: fetchImpl as unknown as typeof fetch,
      }),
    ).rejects.toMatchObject({ code: "auth/too-many-requests" });

    expect(deleteUser).not.toHaveBeenCalled();
  });

  it("does not delete a verified account when the email is already registered", async () => {
    getUserByEmail.mockImplementation(async () => ({
      uid: "verified-uid",
      emailVerified: true,
      metadata: { creationTime: "2026-01-01T00:00:00.000Z" },
    }));
    const fetchImpl = mock(async () => {
      throw new Error("password check should not run");
    });

    await expect(
      createAuthUser("owner@example.com", "secret1", {
        fetchImpl: fetchImpl as unknown as typeof fetch,
      }),
    ).rejects.toMatchObject({ code: "auth/email-already-exists" });

    expect(createUser).not.toHaveBeenCalled();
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
