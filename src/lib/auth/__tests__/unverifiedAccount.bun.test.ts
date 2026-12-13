import { describe, expect, it, mock } from "bun:test";

import {
  UNVERIFIED_ACCOUNT_TTL_MS,
  deleteStaleUnverifiedUser,
} from "../unverifiedAccount";

const NOW = Date.parse("2026-12-13T00:00:00.000Z");

describe("deleteStaleUnverifiedUser", () => {
  it("deletes an unverified account older than the hold period", async () => {
    const deleteUser = mock(async () => undefined);
    await deleteStaleUnverifiedUser(
      {
        getUserByEmail: async () => ({
          uid: "old-uid",
          emailVerified: false,
          metadata: {
            creationTime: new Date(NOW - UNVERIFIED_ACCOUNT_TTL_MS - 1).toISOString(),
          },
        }),
        deleteUser,
      },
      "alice@acme.example",
      NOW,
    );

    expect(deleteUser).toHaveBeenCalledWith("old-uid");
  });

  it("keeps an unverified account inside the hold period", async () => {
    const deleteUser = mock(async () => undefined);
    await deleteStaleUnverifiedUser(
      {
        getUserByEmail: async () => ({
          uid: "fresh-uid",
          emailVerified: false,
          metadata: {
            creationTime: new Date(NOW - UNVERIFIED_ACCOUNT_TTL_MS + 1).toISOString(),
          },
        }),
        deleteUser,
      },
      "alice@acme.example",
      NOW,
    );

    expect(deleteUser).not.toHaveBeenCalled();
  });

  it("keeps a verified account even after the hold period", async () => {
    const deleteUser = mock(async () => undefined);
    await deleteStaleUnverifiedUser(
      {
        getUserByEmail: async () => ({
          uid: "verified-uid",
          emailVerified: true,
          metadata: {
            creationTime: new Date(NOW - UNVERIFIED_ACCOUNT_TTL_MS - 1).toISOString(),
          },
        }),
        deleteUser,
      },
      "alice@acme.example",
      NOW,
    );

    expect(deleteUser).not.toHaveBeenCalled();
  });

  it("does nothing when the email is not registered", async () => {
    const deleteUser = mock(async () => undefined);
    await deleteStaleUnverifiedUser(
      {
        getUserByEmail: async () => {
          throw Object.assign(new Error("not found"), {
            code: "auth/user-not-found",
          });
        },
        deleteUser,
      },
      "alice@acme.example",
      NOW,
    );

    expect(deleteUser).not.toHaveBeenCalled();
  });
});
