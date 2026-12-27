import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";

import { AuthModal } from "../AuthModal";
import { AuthApiError } from "@/lib/auth/clientApi";
import { AUTH_ERROR_CODES, AUTH_ERROR_MESSAGES } from "@/lib/auth/errorContract";
import { AUTH_VERIFICATION_RESENT_MESSAGE } from "@/lib/auth/messages";

function deferred<T>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function unverifiedError() {
  return new AuthApiError(
    AUTH_ERROR_CODES.EMAIL_NOT_VERIFIED,
    AUTH_ERROR_MESSAGES.AUTH_EMAIL_NOT_VERIFIED,
  );
}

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

function AuthModalHarness({
  onSignIn,
  onSignUp,
}: {
  onSignIn: (email: string, password: string) => Promise<void>;
  onSignUp: (email: string, password: string) => Promise<void>;
}) {
  const [open, setOpen] = useState(true);

  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        モーダルを開く
      </button>
      <AuthModal
        open={open}
        mode="login"
        onClose={() => setOpen(false)}
        onModeChange={vi.fn()}
        onSignIn={onSignIn}
        onSignUp={onSignUp}
      />
    </>
  );
}

describe("AuthModal", () => {
  it("switches to the verification guide when login returns AUTH_EMAIL_NOT_VERIFIED", async () => {
    const onSignIn = vi.fn().mockRejectedValue(unverifiedError());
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
    const onSignIn = vi.fn().mockRejectedValue(unverifiedError());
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
    const onSignIn = vi.fn().mockRejectedValue(unverifiedError());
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
    const onSignIn = vi.fn().mockRejectedValue(unverifiedError());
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

  it("keeps the submitted credentials for the guide even if inputs change while login is pending", async () => {
    const login = deferred<void>();
    const onSignIn = vi.fn().mockReturnValue(login.promise);
    const onSignUp = vi.fn().mockResolvedValue(undefined);
    renderLoginModal({ onSignIn, onSignUp });

    const user = userEvent.setup();
    await user.type(screen.getByLabelText("メールアドレス"), "first@example.com");
    await user.type(screen.getByLabelText("パスワード"), "secret1");
    await user.click(screen.getByTestId("auth-modal-submit"));

    expect(screen.getByLabelText("メールアドレス")).toBeDisabled();
    expect(screen.getByLabelText("パスワード")).toBeDisabled();

    login.reject(unverifiedError());

    expect(
      await screen.findByRole("heading", { name: "メール確認が必要です" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/first@example.com/)).toBeInTheDocument();

    await user.click(screen.getByTestId("auth-modal-resend"));
    expect(onSignUp).toHaveBeenCalledWith("first@example.com", "secret1");
  });

  it("ignores a delayed unverified login response after the modal is closed", async () => {
    const login = deferred<void>();
    const onSignIn = vi.fn().mockReturnValue(login.promise);
    const user = userEvent.setup();

    render(
      <AuthModalHarness onSignIn={onSignIn} onSignUp={vi.fn()} />,
    );

    await user.type(screen.getByLabelText("メールアドレス"), "pending@example.com");
    await user.type(screen.getByLabelText("パスワード"), "secret1");
    await user.click(screen.getByTestId("auth-modal-submit"));
    await user.click(screen.getByRole("button", { name: "キャンセル" }));

    login.reject(unverifiedError());
    await user.click(screen.getByRole("button", { name: "モーダルを開く" }));

    expect(screen.getByRole("heading", { name: "ログイン" })).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "メール確認が必要です" }),
    ).not.toBeInTheDocument();
    expect(screen.getByLabelText("メールアドレス")).toHaveValue("");
  });

  it("ignores a delayed resend result after returning to the login form", async () => {
    const onSignIn = vi.fn().mockRejectedValue(unverifiedError());
    const resend = deferred<void>();
    const onSignUp = vi.fn().mockReturnValue(resend.promise);
    renderLoginModal({ onSignIn, onSignUp });

    const user = await submitLogin("pending@example.com", "secret1");
    await user.click(await screen.findByTestId("auth-modal-resend"));
    await user.click(screen.getByRole("button", { name: "ログイン画面へ戻る" }));

    resend.resolve();

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "ログイン" })).toBeInTheDocument();
    });
    expect(
      screen.queryByText(AUTH_VERIFICATION_RESENT_MESSAGE),
    ).not.toBeInTheDocument();
  });
});
