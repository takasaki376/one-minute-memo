import { AUTH_ERROR_CODES } from "./errorContract";

export class EmailNotVerifiedError extends Error {
  readonly code = "auth/email-not-verified";

  constructor() {
    super("Email address is not verified");
    this.name = "EmailNotVerifiedError";
  }
}

export class AuthNotConfiguredError extends Error {
  readonly code = AUTH_ERROR_CODES.NOT_CONFIGURED;

  constructor() {
    super("Firebase Admin is not configured");
    this.name = "AuthNotConfiguredError";
  }
}
