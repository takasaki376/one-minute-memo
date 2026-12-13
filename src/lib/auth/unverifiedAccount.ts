import "server-only";

/** 確認メールを放置したアカウントを、本当の持ち主が登録し直せるまでの時間。 */
export const UNVERIFIED_ACCOUNT_TTL_MS = 24 * 60 * 60 * 1000;

export type UnverifiedAccountRecord = {
  uid: string;
  emailVerified: boolean;
  metadata: {
    creationTime?: string;
  };
};

export type UnverifiedAccountAuth = {
  getUserByEmail: (email: string) => Promise<UnverifiedAccountRecord>;
  deleteUser: (uid: string) => Promise<void>;
};

function isUserNotFound(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code: unknown }).code === "auth/user-not-found"
  );
}

/**
 * メール未認証のまま TTL を超えたアカウントを削除する。
 * 認証済みアカウントと、まだ期限内の未認証アカウントは残す。
 */
export async function deleteStaleUnverifiedUser(
  auth: UnverifiedAccountAuth,
  email: string,
  now = Date.now(),
): Promise<void> {
  let existing: UnverifiedAccountRecord;
  try {
    existing = await auth.getUserByEmail(email);
  } catch (error) {
    if (isUserNotFound(error)) {
      return;
    }
    throw error;
  }

  if (existing.emailVerified) {
    return;
  }

  const createdAt = Date.parse(existing.metadata.creationTime ?? "");
  if (!Number.isFinite(createdAt)) {
    return;
  }
  if (now - createdAt < UNVERIFIED_ACCOUNT_TTL_MS) {
    return;
  }

  await auth.deleteUser(existing.uid);
}
