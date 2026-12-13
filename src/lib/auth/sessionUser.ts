import type { SessionUser } from "@/types/auth";

export type DecodedIdTokenLike = {
  uid: string;
  email?: string;
  email_verified?: boolean;
};

/** 同期とセッションは、メール確認が済んだトークンだけを受け入れる。 */
export function isVerifiedEmail(decoded: DecodedIdTokenLike): boolean {
  return decoded.email_verified === true;
}

export function decodedIdTokenToSessionUser(
  decoded: DecodedIdTokenLike,
): SessionUser {
  return {
    uid: decoded.uid,
    email: decoded.email ?? null,
    emailVerified: decoded.email_verified ?? false,
  };
}
