// src/app/session/__tests__/SessionPage.test.tsx
import React from 'react';
import { describe, it, expect, vi, beforeEach, type Mock } from 'vitest';
import { render, screen, fireEvent, waitFor, act, within } from '@testing-library/react';

// vi.mock の hoisting を考慮して、factory 内で定義
vi.mock("@/lib/utils/selectRandomThemes", () => {
  const mockPickRandomActiveThemes = vi.fn(async (count = 10) =>
    Array.from({ length: 10 }, (_, index) => ({
      id: `theme-${index + 1}`,
      title: `theme ${index + 1}`,
      category: 'general',
      isActive: true,
      source: 'builtin' as const,
      createdAt: '2025-01-01T00:00:00.000Z',
      updatedAt: '2025-01-01T00:00:00.000Z',
    })).slice(0, count)
  );
  return {
    pickRandomActiveThemes: mockPickRandomActiveThemes,
  };
});

const mockPush = vi.fn();
vi.mock("next/navigation", () => {
  return {
    useRouter: () => ({ push: mockPush }),
  };
});

let lastOnFinish: (() => void) | undefined;
const startMock = vi.fn();
const resetMock = vi.fn();

vi.mock("@/lib/timer/useCountdown", () => {
  return {
    useCountdown: ({
      initialSeconds,
      onFinish,
    }: {
      initialSeconds: number;
      autoStart?: boolean;
      onFinish?: () => void;
    }) => {
      lastOnFinish = onFinish;
      return {
        secondsLeft: initialSeconds,
        isRunning: true,
        start: startMock,
        reset: resetMock,
      };
    },
  };
});

function callLastOnFinish() {
  if (lastOnFinish) lastOnFinish();
}

vi.mock("@/lib/db/sessionsRepo", () => {
  const createSession = vi.fn(async (themeIds: string[]) => ({
    id: "session-1",
    themeIds,
    startedAt: "2025-01-01T00:00:00.000Z",
    endedAt: null,
    memoCount: 0,
  }));

  const completeSession = vi.fn(async () => {});

  return { createSession, completeSession };
});

vi.mock("@/lib/db/memosRepo", () => {
  const saveMemo = vi.fn(async (memo) => ({
    ...memo,
    id: memo.id ?? "memo-mocked-id",
    createdAt: "2025-01-01T00:00:00.000Z",
    updatedAt: "2025-01-01T00:00:00.000Z",
  }));

  const getMemosBySession = vi.fn(async (sessionId: string) => {
    // saveMemoが何回呼ばれたかに基づいてメモ数を返す
    const saveCallCount = (saveMemo as unknown as Mock).mock.calls.length;
    return Array.from({ length: saveCallCount }, (_, i) => ({
      id: `memo-${i + 1}`,
      sessionId,
      themeId: `theme-${i + 1}`,
      order: i + 1,
      textContent: `memo ${i + 1}`,
      handwritingType: "none" as const,
      createdAt: "2025-01-01T00:00:00.000Z",
      updatedAt: "2025-01-01T00:00:00.000Z",
    }));
  });

  return { saveMemo, getMemosBySession };
});

// settingsRepo をモック
const mockGetSettings = vi.fn();
vi.mock("@/lib/db/settingsRepo", () => {
  return {
    getSettings: () => mockGetSettings(),
  };
});

vi.mock("@/components/providers/ThemeSeedProvider", async () => {
  const { themeSeedReadyState } = await import("@/test/mocks/themeSeedProvider");
  return {
    useThemeSeedState: () => themeSeedReadyState,
  };
});

vi.mock("@/components/session/HandwritingCanvas", () => {
  const HandwritingCanvas = ({
    onChange,
  }: {
    onChange?: (dataUrl: string | null) => void;
  }) => (
    <button
      type="button"
      onClick={() => onChange?.("data:image/png;base64,handwriting")}
    >
      手書き入力
    </button>
  );

  return { HandwritingCanvas };
});

vi.mock("@/components/session/ThemeHeader", () => {
  const ThemeHeader = ({
    currentIndex,
    total,
    title,
  }: {
    currentIndex: number;
    total: number;
    title: string;
  }) => (
    <header>
      <p>{`${currentIndex} / ${total}`}</p>
      <h2>{title}</h2>
    </header>
  );

  return { ThemeHeader };
});

import SessionPage from "../page";
import * as sessionsRepo from "@/lib/db/sessionsRepo";
import * as memosRepo from "@/lib/db/memosRepo";
import type { SettingsRecord } from "@/types/settings";
import { DEFAULT_SETTINGS } from "@/types/settings";

/** テキスト入力タブへ切り替える（スマホ初期はテキスト、タブレット初期は手書き） */
async function switchToTextTab() {
  const textTab = screen.getByRole("tab", { name: "テキスト入力" });
  await act(async () => {
    fireEvent.click(textTab);
  });
}

async function switchToHandwritingTab() {
  const tab = screen.getByRole("tab", { name: "手書き入力" });
  await act(async () => {
    fireEvent.click(tab);
  });
}

function getSplitTextPanel() {
  return screen.getByTestId("split-text-panel");
}

function getSplitHandwritingPanel() {
  return screen.getByTestId("split-handwriting-panel");
}

function getSessionControls() {
  return screen.getByTestId("session-controls");
}

function setViewportWidth(cssPixels: number) {
  Object.defineProperty(window, "innerWidth", {
    writable: true,
    configurable: true,
    value: cssPixels,
  });
  window.dispatchEvent(new Event("resize"));
}

describe("/session page", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setViewportWidth(700);
    // デフォルト設定をモック
    const defaultSettings: SettingsRecord = {
      id: "default",
      ...DEFAULT_SETTINGS,
      updatedAt: "2025-01-01T00:00:00.000Z",
    };
    mockGetSettings.mockResolvedValue(defaultSettings);
  });

  it("creates a session and saves a memo when moving to the next theme", async () => {
    await act(async () => {
      render(<SessionPage />);
    });

    await waitFor(() => {
      expect(screen.getByText("1 / 10")).toBeInTheDocument();
    });

    // セッションはまだ作成されていない（最初のメモ保存時に作成される）
    expect(sessionsRepo.createSession).toHaveBeenCalledTimes(0);

    await switchToTextTab();
    const textarea = within(getSplitTextPanel()).getByRole("textbox");
    const nextButton = within(getSessionControls()).getByRole("button", {
      name: /次へ/,
    });
    await act(async () => {
      fireEvent.change(textarea, { target: { value: "first memo" } });
      fireEvent.click(nextButton);
    });

    // 最初のメモ保存時にセッションが作成される
    await waitFor(() => {
      expect(sessionsRepo.createSession).toHaveBeenCalledTimes(1);
    });

    await waitFor(() => {
      expect(memosRepo.saveMemo).toHaveBeenCalledTimes(1);
    });
    const savedArg = (memosRepo.saveMemo as unknown as Mock).mock.calls[0][0];

    expect(savedArg.sessionId).toBe("session-1");
    expect(savedArg.order).toBe(1);
    expect(savedArg.textContent).toBe("first memo");

    await waitFor(() => {
      expect(screen.getByText("2 / 10")).toBeInTheDocument();
    });
  });

  it("saves text input memo with no handwriting data", async () => {
    await act(async () => {
      render(<SessionPage />);
    });

    await waitFor(() => {
      expect(screen.getByText("1 / 10")).toBeInTheDocument();
    });

    await switchToTextTab();
    const textarea = within(getSplitTextPanel()).getByRole("textbox");
    const nextButton = within(getSessionControls()).getByRole("button", {
      name: /次へ/,
    });

    await act(async () => {
      fireEvent.change(textarea, { target: { value: "text only memo" } });
      fireEvent.click(nextButton);
    });

    await waitFor(() => {
      expect(memosRepo.saveMemo).toHaveBeenCalledTimes(1);
    });

    const savedArg = (memosRepo.saveMemo as unknown as Mock).mock.calls[0][0];
    expect(savedArg.textContent).toBe("text only memo");
    expect(savedArg.handwritingType).toBe("none");
    expect(savedArg.handwritingDataUrl).toBeUndefined();
  });

  it("defaults to text input on mobile viewport", async () => {
    await act(async () => {
      render(<SessionPage />);
    });

    await waitFor(() => {
      expect(screen.getByText("1 / 10")).toBeInTheDocument();
    });

    expect(screen.getByRole("tab", { name: "テキスト入力" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(screen.getByTestId("split-text-panel")).not.toHaveAttribute("hidden");
    expect(screen.getByTestId("session-sticky-chrome")).toBeInTheDocument();
    expect(
      within(getSessionControls()).getByRole("button", { name: "一時停止" }),
    ).toBeInTheDocument();
    expect(
      within(getSessionControls()).getByRole("button", {
        name: "このテーマを終えて次へ",
      }),
    ).toBeInTheDocument();
  });

  it("saves handwriting input data when provided", async () => {
    await act(async () => {
      render(<SessionPage />);
    });

    await waitFor(() => {
      expect(screen.getByText("1 / 10")).toBeInTheDocument();
    });

    await switchToHandwritingTab();
    const handwritingButton = within(getSplitHandwritingPanel()).getByRole("button", {
      name: "手書き入力",
    });
    const nextButton = within(getSessionControls()).getByRole("button", {
      name: /次へ/,
    });

    await act(async () => {
      fireEvent.click(handwritingButton);
    });
    await act(async () => {});
    await act(async () => {
      fireEvent.click(nextButton);
    });

    await waitFor(() => {
      expect(memosRepo.saveMemo).toHaveBeenCalledTimes(1);
    });

    const savedArg = (memosRepo.saveMemo as unknown as Mock).mock.calls[0][0];
    expect(savedArg.handwritingType).toBe("dataUrl");
    expect(savedArg.handwritingDataUrl).toBe(
      "data:image/png;base64,handwriting"
    );
  });

  it("completes the session after 10 memos and navigates to complete page", async () => {
    const saveMemoMock = memosRepo.saveMemo as unknown as Mock;
    let saveMemoCallCount = 0;
    let resolveLastSave: (() => void) | undefined;
    saveMemoMock.mockImplementation((memo) => {
      saveMemoCallCount += 1;
      if (saveMemoCallCount === 10) {
        return new Promise((resolve) => {
          resolveLastSave = () =>
            resolve({
              ...memo,
              id: "memo-last",
              createdAt: "2025-01-01T00:00:00.000Z",
              updatedAt: "2025-01-01T00:00:00.000Z",
            });
        });
      }
      return Promise.resolve({
        ...memo,
        id: `memo-${saveMemoCallCount}`,
        createdAt: "2025-01-01T00:00:00.000Z",
        updatedAt: "2025-01-01T00:00:00.000Z",
      });
    });

    await act(async () => {
      render(<SessionPage />);
    });

    await waitFor(() => {
      expect(screen.getByText("1 / 10")).toBeInTheDocument();
    });

    // セッションはまだ作成されていない（最初のメモ保存時に作成される）
    expect(sessionsRepo.createSession).toHaveBeenCalledTimes(0);

    await switchToTextTab();
    const textarea = within(getSplitTextPanel()).getByRole("textbox");
    const nextButton = within(getSessionControls()).getByRole("button", {
      name: /次へ/,
    });

    for (let i = 1; i <= 10; i += 1) {
      await act(async () => {
        fireEvent.change(textarea, { target: { value: `memo ${i}` } });
        fireEvent.click(nextButton);
      });

      if (i < 10) {
        await waitFor(() => {
          expect(screen.getByText(`${i + 1} / 10`)).toBeInTheDocument();
        });
      }
    }

    // 最後のメモ保存を待つ
    await waitFor(() => {
      expect(memosRepo.saveMemo).toHaveBeenCalledTimes(10);
    });
    expect(sessionsRepo.completeSession).toHaveBeenCalledTimes(0);

    // 最初のメモ保存時にセッションが作成されることを確認
    await waitFor(() => {
      expect(sessionsRepo.createSession).toHaveBeenCalledTimes(1);
    });

    await act(async () => {
      resolveLastSave?.();
    });
    // セッション完了処理を待つ（最後のsaveMemo解決後に実行される）
    await waitFor(() => {
      expect(sessionsRepo.completeSession).toHaveBeenCalledTimes(1);
    });

    const [sessionIdArg, memoCountArg] = (
      sessionsRepo.completeSession as unknown as Mock
    ).mock.calls[0];
    expect(sessionIdArg).toBe("session-1");
    expect(memoCountArg).toBe(10);

    // router.pushの呼び出しを確認
    await waitFor(() => {
      expect(mockPush).toHaveBeenCalledWith(
        "/session/complete?sessionId=session-1"
      );
    });
  });

  it("prevents double save when manual next and timer finish race", async () => {
    const saveMemoMock = memosRepo.saveMemo as unknown as Mock;
    let resolveSave: (() => void) | undefined;
    saveMemoMock.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveSave = () =>
            resolve({
              id: "memo-race",
              sessionId: "session-1",
              themeId: "theme-1",
              order: 1,
              textContent: "memo race",
              handwritingType: "none",
              createdAt: "2025-01-01T00:00:00.000Z",
              updatedAt: "2025-01-01T00:00:00.000Z",
            });
        }),
    );

    await act(async () => {
      render(<SessionPage />);
    });

    await waitFor(() => {
      expect(screen.getByText("1 / 10")).toBeInTheDocument();
    });

    await switchToTextTab();
    const textarea = within(getSplitTextPanel()).getByRole("textbox");
    const nextButton = within(getSessionControls()).getByRole("button", {
      name: /次へ/,
    });

    await act(async () => {
      fireEvent.change(textarea, { target: { value: "memo race" } });
      fireEvent.click(nextButton);
      callLastOnFinish();
    });

    expect(memosRepo.saveMemo).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolveSave?.();
    });

    await waitFor(() => {
      expect(screen.getByText("2 / 10")).toBeInTheDocument();
    });
    expect(sessionsRepo.completeSession).toHaveBeenCalledTimes(0);
  });

  it("keeps input and allows retry when memo save fails", async () => {
    const saveMemoMock = memosRepo.saveMemo as unknown as Mock;
    saveMemoMock.mockRejectedValueOnce(new Error("save failed"));

    await act(async () => {
      render(<SessionPage />);
    });

    await waitFor(() => {
      expect(screen.getByText("1 / 10")).toBeInTheDocument();
    });

    await switchToTextTab();
    const textarea = within(getSplitTextPanel()).getByRole("textbox");
    const nextButton = within(getSessionControls()).getByRole("button", {
      name: /次へ/,
    });

    await act(async () => {
      fireEvent.change(textarea, { target: { value: "keep this memo" } });
      fireEvent.click(nextButton);
    });

    expect(await screen.findByTestId("session-save-error")).toBeInTheDocument();
    expect(screen.getByText("1 / 10")).toBeInTheDocument();
    expect(textarea).toHaveValue("keep this memo");

    await act(async () => {
      fireEvent.click(screen.getByTestId("session-save-retry"));
    });

    await waitFor(() => {
      expect(screen.getByText("2 / 10")).toBeInTheDocument();
    });
    expect(saveMemoMock).toHaveBeenCalledTimes(2);
  });

  it("blurs textarea focus when switching to handwriting tab", async () => {
    await act(async () => {
      render(<SessionPage />);
    });

    await waitFor(() => {
      expect(screen.getByText("1 / 10")).toBeInTheDocument();
    });

    const textarea = within(getSplitTextPanel()).getByRole("textbox");
    await waitFor(() => {
      expect(textarea).toHaveFocus();
    });

    await switchToHandwritingTab();
    expect(textarea).not.toHaveFocus();
  });

  it("saves memo when timer finishes automatically", async () => {
    await act(async () => {
      render(<SessionPage />);
    });

    await waitFor(() => {
      expect(screen.getByText("1 / 10")).toBeInTheDocument();
    });

    // セッションはまだ作成されていない
    expect(sessionsRepo.createSession).toHaveBeenCalledTimes(0);

    await switchToTextTab();
    const textarea = within(getSplitTextPanel()).getByRole("textbox");
    await act(async () => {
      fireEvent.change(textarea, { target: { value: "auto-finished memo" } });
    });

    await act(async () => {
      callLastOnFinish();
    });

    // 最初のメモ保存時にセッションが作成される
    await waitFor(() => {
      expect(sessionsRepo.createSession).toHaveBeenCalledTimes(1);
    });

    await waitFor(() => {
      expect(memosRepo.saveMemo).toHaveBeenCalledTimes(1);
    });

    const savedArg = (memosRepo.saveMemo as unknown as Mock).mock.calls[0][0];
    expect(savedArg.textContent).toBe("auto-finished memo");

    await waitFor(() => {
      expect(screen.getByText("2 / 10")).toBeInTheDocument();
    });
  });

  it("does not expose handwriting focus entry below md breakpoint", async () => {
    await act(async () => {
      render(<SessionPage />);
    });

    await waitFor(() => {
      expect(screen.getByText("1 / 10")).toBeInTheDocument();
    });

    expect(screen.queryByTestId("focus-mode-button")).not.toBeInTheDocument();
  });

  describe("handwriting focus mode (tablet viewport)", () => {
    beforeEach(() => {
      setViewportWidth(1024);
    });

    it("defaults to handwriting input on tablet viewport", async () => {
      await act(async () => {
        render(<SessionPage />);
      });

      await waitFor(() => {
        expect(screen.getByText("1 / 10")).toBeInTheDocument();
      });

      await waitFor(() => {
        expect(
          screen.getByRole("tab", { name: "手書き入力" }),
        ).toHaveAttribute("aria-selected", "true");
      });
    });

    it("switches between split and handwriting focus modes on tablet width", async () => {
      await act(async () => {
        render(<SessionPage />);
      });

      await waitFor(() => {
        expect(screen.getByText("1 / 10")).toBeInTheDocument();
      });

      expect(screen.getByTestId("split-layout")).toBeVisible();
      expect(screen.queryByTestId("focus-handwriting-modal")).not.toBeInTheDocument();

      await act(async () => {
        fireEvent.click(screen.getByTestId("focus-mode-button"));
      });

      expect(screen.getByTestId("focus-handwriting-modal")).toBeVisible();
      expect(screen.queryByTestId("split-layout")).not.toBeInTheDocument();

      await act(async () => {
        fireEvent.click(screen.getByTestId("split-mode-button"));
      });

      expect(screen.getByTestId("split-layout")).toBeVisible();
      expect(screen.queryByTestId("focus-handwriting-modal")).not.toBeInTheDocument();
    });

    it("keeps handwriting data after exiting handwriting focus mode", async () => {
      await act(async () => {
        render(<SessionPage />);
      });

      await waitFor(() => {
        expect(screen.getByText("1 / 10")).toBeInTheDocument();
      });

      await act(async () => {
        fireEvent.click(screen.getByTestId("focus-mode-button"));
      });

      const focusModal = screen.getByTestId("focus-handwriting-modal");
      const handwritingInFocus = within(focusModal).getByRole("button", {
        name: "手書き入力",
      });
      await act(async () => {
        fireEvent.click(handwritingInFocus);
      });

      await act(async () => {
        fireEvent.click(screen.getByTestId("split-mode-button"));
      });

      const nextButton = within(getSessionControls()).getByRole("button", {
        name: /次へ/,
      });
      await act(async () => {
        fireEvent.click(nextButton);
      });

      await waitFor(() => {
        expect(memosRepo.saveMemo).toHaveBeenCalledTimes(1);
      });

      const savedArg = (memosRepo.saveMemo as unknown as Mock).mock.calls[0][0];
      expect(savedArg.handwritingType).toBe("dataUrl");
      expect(savedArg.handwritingDataUrl).toBe(
        "data:image/png;base64,handwriting",
      );
    });

    it("keeps text value when opening and closing focus mode text modal", async () => {
      await act(async () => {
        render(<SessionPage />);
      });

      await waitFor(() => {
        expect(screen.getByText("1 / 10")).toBeInTheDocument();
      });

      await switchToTextTab();
      const splitTextarea = within(getSplitTextPanel()).getByRole("textbox");
      await act(async () => {
        fireEvent.change(splitTextarea, {
          target: { value: "focus modal memo" },
        });
        fireEvent.click(screen.getByTestId("focus-mode-button"));
      });

      await act(async () => {
        fireEvent.click(screen.getByTestId("focus-open-text-button"));
      });

      const modal = screen.getByTestId("focus-text-modal");
      const modalTextarea = within(modal).getByRole("textbox");
      expect(modalTextarea).toHaveValue("focus modal memo");

      await act(async () => {
        fireEvent.click(screen.getByTestId("focus-close-text-button"));
      });

      expect(screen.queryByTestId("focus-text-modal")).not.toBeInTheDocument();
    });

    it("closes focus text modal on Escape", async () => {
      await act(async () => {
        render(<SessionPage />);
      });

      await waitFor(() => {
        expect(screen.getByText("1 / 10")).toBeInTheDocument();
      });

      await act(async () => {
        fireEvent.click(screen.getByTestId("focus-mode-button"));
      });
      await act(async () => {
        fireEvent.click(screen.getByTestId("focus-open-text-button"));
      });

      expect(screen.getByTestId("focus-text-modal")).toBeInTheDocument();

      await act(async () => {
        fireEvent.keyDown(document, { key: "Escape", code: "Escape" });
      });

      expect(screen.queryByTestId("focus-text-modal")).not.toBeInTheDocument();
    });

    it("falls back to split when viewport shrinks below md while in focus mode", async () => {
      await act(async () => {
        render(<SessionPage />);
      });

      await waitFor(() => {
        expect(screen.getByText("1 / 10")).toBeInTheDocument();
      });

      await act(async () => {
        fireEvent.click(screen.getByTestId("focus-mode-button"));
      });

      expect(screen.getByTestId("focus-handwriting-modal")).toBeVisible();

      await act(async () => {
        setViewportWidth(700);
      });

      await waitFor(() => {
        expect(screen.queryByTestId("focus-handwriting-modal")).not.toBeInTheDocument();
      });

      expect(screen.getByTestId("split-layout")).toBeVisible();
      expect(screen.queryByTestId("focus-mode-button")).not.toBeInTheDocument();
    });

    it("stays in split after viewport shrinks and expands again", async () => {
      await act(async () => {
        render(<SessionPage />);
      });

      await waitFor(() => {
        expect(screen.getByText("1 / 10")).toBeInTheDocument();
      });

      await act(async () => {
        fireEvent.click(screen.getByTestId("focus-mode-button"));
      });

      expect(screen.getByTestId("focus-handwriting-modal")).toBeVisible();

      await act(async () => {
        setViewportWidth(700);
      });

      await waitFor(() => {
        expect(screen.queryByTestId("focus-handwriting-modal")).not.toBeInTheDocument();
      });

      await act(async () => {
        setViewportWidth(1024);
      });

      await waitFor(() => {
        expect(screen.getByTestId("focus-mode-button")).toBeInTheDocument();
      });

      expect(screen.queryByTestId("focus-handwriting-modal")).not.toBeInTheDocument();
      expect(screen.getByTestId("split-layout")).toBeVisible();
    });
  });

  describe("settings integration", () => {
    it("uses theme_count from settings for theme selection", async () => {
      const customSettings: SettingsRecord = {
        id: "default",
        theme_count: 3,
        time_limit: "60",
        updatedAt: "2025-01-01T00:00:00.000Z",
      };
      mockGetSettings.mockResolvedValue(customSettings);

      await act(async () => {
        render(<SessionPage />);
      });

      await waitFor(() => {
        expect(screen.getByText("1 / 3")).toBeInTheDocument();
      });

      // セッションはまだ作成されていない（最初のメモ保存時に作成される）
      expect(sessionsRepo.createSession).toHaveBeenCalledTimes(0);

      // pickRandomActiveThemes が theme_count=3 で呼ばれることを確認
      const { pickRandomActiveThemes } = await import("@/lib/utils/selectRandomThemes");
      expect(pickRandomActiveThemes).toHaveBeenCalledWith(3);
    });

    it("uses time_limit from settings for useCountdown initialSeconds", async () => {
      const customSettings: SettingsRecord = {
        id: "default",
        theme_count: 10,
        time_limit: "30",
        updatedAt: "2025-01-01T00:00:00.000Z",
      };
      mockGetSettings.mockResolvedValue(customSettings);

      await act(async () => {
        render(<SessionPage />);
      });

      await waitFor(() => {
        expect(screen.getByText("1 / 10")).toBeInTheDocument();
      });

      // セッションはまだ作成されていない（最初のメモ保存時に作成される）
      expect(sessionsRepo.createSession).toHaveBeenCalledTimes(0);

      // useCountdown が initialSeconds=30 で呼ばれることを確認
      // resetMock が 30 で呼ばれることを確認（初期化時に reset が呼ばれる）
      expect(resetMock).toHaveBeenCalledWith(30);
    });

    it("falls back to default values when getSettings fails", async () => {
      mockGetSettings.mockRejectedValue(new Error("Failed to load settings"));

      await act(async () => {
        render(<SessionPage />);
      });

      await waitFor(() => {
        expect(screen.getByText("1 / 10")).toBeInTheDocument();
      });

      // セッションはまだ作成されていない（最初のメモ保存時に作成される）
      expect(sessionsRepo.createSession).toHaveBeenCalledTimes(0);

      // デフォルト値（10テーマ、60秒）で進行できることを確認
      const { pickRandomActiveThemes } = await import("@/lib/utils/selectRandomThemes");
      expect(pickRandomActiveThemes).toHaveBeenCalledWith(10);
      expect(resetMock).toHaveBeenCalledWith(60);
    });

    it("completes session after theme_count memos when using custom theme_count", async () => {
      const customSettings: SettingsRecord = {
        id: "default",
        theme_count: 3,
        time_limit: "60",
        updatedAt: "2025-01-01T00:00:00.000Z",
      };
      mockGetSettings.mockResolvedValue(customSettings);

      await act(async () => {
        render(<SessionPage />);
      });

      await waitFor(() => {
        expect(screen.getByText("1 / 3")).toBeInTheDocument();
      });

      // セッションはまだ作成されていない（最初のメモ保存時に作成される）
      expect(sessionsRepo.createSession).toHaveBeenCalledTimes(0);

      await switchToTextTab();
      const textarea = within(getSplitTextPanel()).getByRole("textbox");
      const nextButton = within(getSessionControls()).getByRole("button", {
        name: /次へ/,
      });

      // 3回進める
      for (let i = 1; i <= 3; i += 1) {
        await act(async () => {
          fireEvent.change(textarea, { target: { value: `memo ${i}` } });
          fireEvent.click(nextButton);
        });

        if (i < 3) {
          await waitFor(() => {
            expect(screen.getByText(`${i + 1} / 3`)).toBeInTheDocument();
          });
        }
      }

      // 3回目のメモ保存を待つ
      await waitFor(() => {
        expect(memosRepo.saveMemo).toHaveBeenCalledTimes(3);
      });

      // 最初のメモ保存時にセッションが作成されることを確認
      await waitFor(() => {
        expect(sessionsRepo.createSession).toHaveBeenCalledTimes(1);
      });

      // セッション完了処理を待つ
      await waitFor(() => {
        expect(sessionsRepo.completeSession).toHaveBeenCalledTimes(1);
      });

      // router.pushの呼び出しを確認
      await waitFor(() => {
        expect(mockPush).toHaveBeenCalledWith(
          "/session/complete?sessionId=session-1"
        );
      });
    });

    it("shows warning when active themes are fewer than theme_count", async () => {
      const customSettings: SettingsRecord = {
        id: "default",
        theme_count: 3,
        time_limit: "60",
        updatedAt: "2025-01-01T00:00:00.000Z",
      };
      mockGetSettings.mockResolvedValue(customSettings);

      const { pickRandomActiveThemes } = await import("@/lib/utils/selectRandomThemes");
      (pickRandomActiveThemes as unknown as Mock).mockResolvedValueOnce([
        {
          id: "theme-1",
          title: "theme 1",
          category: "general",
          isActive: true,
          source: "builtin",
          createdAt: "2025-01-01T00:00:00.000Z",
          updatedAt: "2025-01-01T00:00:00.000Z",
        },
        {
          id: "theme-2",
          title: "theme 2",
          category: "general",
          isActive: true,
          source: "builtin",
          createdAt: "2025-01-01T00:00:00.000Z",
          updatedAt: "2025-01-01T00:00:00.000Z",
        },
      ]);

      await act(async () => {
        render(<SessionPage />);
      });

      await waitFor(() => {
        expect(screen.getByText("1 / 2")).toBeInTheDocument();
      });

      expect(screen.getByTestId("theme-shortage-warning")).toHaveTextContent(
        "有効なテーマが不足しているため、2件で開始します（設定:3件）。",
      );
    });
  });
});
