import "server-only";

export type AuthUserRecord = {
  uid: string;
  emailVerified: boolean;
};

export type AuthUserLookup = {
  getUserByEmail: (email: string) => Promise<AuthUserRecord>;
};

function isUserNotFound(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code: unknown }).code === "auth/user-not-found"
  );
}

/** 登録済みならそのユーザーを返す。未登録なら null。アカウントは削除しない。 */
export async function findAuthUserByEmail(
  auth: AuthUserLookup,
  email: string,
): Promise<AuthUserRecord | null> {
  try {
    return await auth.getUserByEmail(email);
  } catch (error) {
    if (isUserNotFound(error)) {
      return null;
    }
    throw error;
  }
}
