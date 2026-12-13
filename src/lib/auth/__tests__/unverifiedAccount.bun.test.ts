import { describe, expect, it, mock } from "bun:test";

import { findAuthUserByEmail } from "../unverifiedAccount";

describe("findAuthUserByEmail", () => {
  it("returns the existing user without deleting the account", async () => {
    const deleteUser = mock(async () => undefined);
    const found = await findAuthUserByEmail(
      {
        getUserByEmail: async () => ({
          uid: "existing-uid",
          emailVerified: false,
        }),
      },
      "owner@example.com",
    );

    expect(found).toEqual({ uid: "existing-uid", emailVerified: false });
    expect(deleteUser).not.toHaveBeenCalled();
  });

  it("returns null when the email is not registered", async () => {
    const found = await findAuthUserByEmail(
      {
        getUserByEmail: async () => {
          throw Object.assign(new Error("not found"), {
            code: "auth/user-not-found",
          });
        },
      },
      "owner@example.com",
    );

    expect(found).toBeNull();
  });

  it("rethrows lookup failures other than user-not-found", async () => {
    await expect(
      findAuthUserByEmail(
        {
          getUserByEmail: async () => {
            throw Object.assign(new Error("unavailable"), {
              code: "auth/internal-error",
            });
          },
        },
        "owner@example.com",
      ),
    ).rejects.toMatchObject({ code: "auth/internal-error" });
  });
});
