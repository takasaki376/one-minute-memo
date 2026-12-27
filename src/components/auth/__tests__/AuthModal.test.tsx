import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { AuthModal } from "../AuthModal";
import { AuthApiError } from "@/lib/auth/clientApi";
import { AUTH_ERROR_CODES, AUTH_ERROR_MESSAGES } from "@/lib/auth/errorContract";
import { AUTH_VERIFICATION_RESENT_MESSAGE } from "@/lib/auth/messages";

function renderLoginModal(
  overrides?: Partial<{
    onSignIn: (email: string, password: string) => Promise<void>;
    onSignUp: (email: string, password: string) => Promise<void>;
  }>,
) {
  const onSignIn = overrides?.onSignIn ?? vi.fn().mockResolvedValue(undefined);
  const onSignUp = overrides?.onSignUp ?? vi.fn().mockResolvedValue(undefined);
  const onClose = vi.fn();
  const onModeChange = vi.fn();

  render(
    <AuthModal
      open
      mode="login"
      onClose={onClose}
      onModeChange={onModeChange}
      onSignIn={onSignIn}
      onSignUp={onSignUp}
    />,
  );

  return { onSignIn, onSignUp, onClose, onModeChange };
}

async function submitLogin(email: string, password: string) {
  const user = userEvent.setup();
  await user.type(screen.getByLabelText("メールアドレス"), email);
  await user.type(screen.getByLabelText("パスワード"), password);
  await user.click(screen.getByTestId("auth-modal-submit"));
  return user;
}

describe("AuthModal", () => {
  it("switches to the verification guide when login returns AUTH_EMAIL_NOT_VERIFIED", async () => {
    const onSignIn = vi.fn().mockRejectedValue(
      new AuthApiError(
        AUTH_ERROR_CODES.EMAIL_NOT_VERIFIED,
        AUTH_ERROR_MESSAGES.AUTH_EMAIL_NOT_VERIFIED,
      ),
    );
    renderLoginModal({ onSignIn });

    await submitLogin("pending@example.com", "secret1");

    expect(
      await screen.findByRole("heading", { name: "メール確認が必要です" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/pending@example.com/)).toBeInTheDocument();
    expect(screen.getByTestId("auth-modal-resend")).toBeInTheDocument();
    expect(screen.queryByLabelText("パスワード")).not.toBeInTheDocument();
  });

  it("resends the verification email with the credentials kept in memory", async () => {
    const onSignIn = vi.fn().mockRejectedValue(
      new AuthApiError(
        AUTH_ERROR_CODES.EMAIL_NOT_VERIFIED,
        AUTH_ERROR_MESSAGES.AUTH_EMAIL_NOT_VERIFIED,
      ),
    );
    const onSignUp = vi.fn().mockResolvedValue(undefined);
    renderLoginModal({ onSignIn, onSignUp });

    const user = await submitLogin("pending@example.com", "secret1");
    await user.click(await screen.findByTestId("auth-modal-resend"));

    expect(onSignUp).toHaveBeenCalledWith("pending@example.com", "secret1");
    expect(
      await screen.findByText(AUTH_VERIFICATION_RESENT_MESSAGE),
    ).toBeInTheDocument();
  });

  it("shows a resend failure on the verification guide", async () => {
    const onSignIn = vi.fn().mockRejectedValue(
      new AuthApiError(
        AUTH_ERROR_CODES.EMAIL_NOT_VERIFIED,
        AUTH_ERROR_MESSAGES.AUTH_EMAIL_NOT_VERIFIED,
      ),
    );
    const onSignUp = vi.fn().mockRejectedValue(
      new AuthApiError(
        AUTH_ERROR_CODES.TOO_MANY_REQUESTS,
        AUTH_ERROR_MESSAGES.AUTH_TOO_MANY_REQUESTS,
      ),
    );
    renderLoginModal({ onSignIn, onSignUp });

    const user = await submitLogin("pending@example.com", "secret1");
    await user.click(await screen.findByTestId("auth-modal-resend"));

    expect(
      await screen.findByText(AUTH_ERROR_MESSAGES.AUTH_TOO_MANY_REQUESTS),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "メール確認が必要です" }),
    ).toBeInTheDocument();
  });

  it("returns to the login form from the verification guide", async () => {
    const onSignIn = vi.fn().mockRejectedValue(
      new AuthApiError(
        AUTH_ERROR_CODES.EMAIL_NOT_VERIFIED,
        AUTH_ERROR_MESSAGES.AUTH_EMAIL_NOT_VERIFIED,
      ),
    );
    const onModeChange = vi.fn();
    render(
      <AuthModal
        open
        mode="login"
        onClose={vi.fn()}
        onModeChange={onModeChange}
        onSignIn={onSignIn}
        onSignUp={vi.fn()}
      />,
    );

    const user = await submitLogin("pending@example.com", "secret1");
    await user.click(
      await screen.findByRole("button", { name: "ログイン画面へ戻る" }),
    );

    expect(onModeChange).toHaveBeenCalledWith("login");
    expect(screen.getByRole("heading", { name: "ログイン" })).toBeInTheDocument();
    expect(screen.getByLabelText("メールアドレス")).toHaveValue(
      "pending@example.com",
    );
  });
});
