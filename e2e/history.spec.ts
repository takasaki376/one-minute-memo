import { test, expect } from "@playwright/test";
import { resetE2eAppState } from "./helpers/reset";
import {
  getThemeTotal,
  getVisibleSessionTextarea,
  SESSION_UI_TIMEOUT,
  themeProgressLocator,
} from "./helpers/session";

test.describe("履歴確認フロー", () => {
  test.beforeEach(async ({ page }) => {
    await resetE2eAppState(page);
  });

  test("履歴がない状態で空メッセージが表示される", async ({ page }) => {
    await page.goto("/history");

    await expect(page.getByText("まだメモがありません")).toBeVisible({
      timeout: SESSION_UI_TIMEOUT,
    });
  });

  test("セッション完了後、履歴一覧に表示される", async ({ page }) => {
    await page.goto("/session");
    const total = await getThemeTotal(page);

    for (let i = 0; i < total; i++) {
      const nextButton = page.getByRole("button", {
        name: /次へ|終了して次へ|このテーマを終了/,
      });
      await nextButton.click();
      if (i < total - 1) {
        const nextIndex = i + 2;
        await expect(themeProgressLocator(page, nextIndex, total)).toBeVisible({
          timeout: SESSION_UI_TIMEOUT,
        });
      }
    }
    await expect(page).toHaveURL(/\/session\/complete/, {
      timeout: SESSION_UI_TIMEOUT,
    });

    // 履歴一覧に遷移
    await page.getByRole("link", { name: /履歴一覧/ }).click();

    // 履歴一覧画面
    await expect(page).toHaveURL(/\/history/);

    // セッションカードが表示される
    await expect(
      page.getByText(/テーマ \d+ 件・メモ \d+ 件/),
    ).toBeVisible({ timeout: SESSION_UI_TIMEOUT });
  });

  test("履歴詳細画面でメモ一覧が表示される", async ({ page }) => {
    await page.goto("/session");
    const total = await getThemeTotal(page);
    const textarea = await getVisibleSessionTextarea(page);
    await textarea.fill("テスト用メモ内容");

    for (let i = 0; i < total; i++) {
      const nextButton = page.getByRole("button", {
        name: /次へ|終了して次へ|このテーマを終了/,
      });
      await nextButton.click();
      if (i < total - 1) {
        const nextIndex = i + 2;
        await expect(themeProgressLocator(page, nextIndex, total)).toBeVisible({
          timeout: SESSION_UI_TIMEOUT,
        });
      }
    }
    await expect(page).toHaveURL(/\/session\/complete/, {
      timeout: SESSION_UI_TIMEOUT,
    });

    // 完了画面から直接、当該セッションの詳細へ遷移
    const detailLink = page.getByRole("link", {
      name: "このセッションの詳細を見る",
    });
    await expect(detailLink).toHaveAttribute("href", /\/history\/.+/);
    await Promise.all([
      page.waitForURL(/\/history\/.+/, { timeout: SESSION_UI_TIMEOUT }),
      detailLink.click(),
    ]);

    // メモ一覧が表示される（見出しで一意に特定）
    await expect(page.getByRole("heading", { name: "メモ一覧" })).toBeVisible({
      timeout: SESSION_UI_TIMEOUT,
    });
  });

  test("履歴詳細から履歴一覧に戻れる", async ({ page }) => {
    await page.goto("/session");
    const total = await getThemeTotal(page);

    for (let i = 0; i < total; i++) {
      const nextButton = page.getByRole("button", {
        name: /次へ|終了して次へ|このテーマを終了/,
      });
      await nextButton.click();
      if (i < total - 1) {
        const nextIndex = i + 2;
        await expect(themeProgressLocator(page, nextIndex, total)).toBeVisible({
          timeout: SESSION_UI_TIMEOUT,
        });
      }
    }
    await expect(page).toHaveURL(/\/session\/complete/, {
      timeout: SESSION_UI_TIMEOUT,
    });

    // 完了画面から詳細へ
    const detailLink = page.getByRole("link", {
      name: "このセッションの詳細を見る",
    });
    await expect(detailLink).toHaveAttribute("href", /\/history\/.+/);
    await Promise.all([
      page.waitForURL(/\/history\/.+/, { timeout: SESSION_UI_TIMEOUT }),
      detailLink.click(),
    ]);

    // 戻るボタンをクリック
    const backButton = page.getByRole("link", { name: "履歴一覧に戻る" });
    await backButton.click();

    // 履歴一覧に戻った
    await expect(page).toHaveURL("/history");
  });

  test("履歴一覧から詳細へ移動し、一覧へ戻れる", async ({ page }) => {
    await page.goto("/session");
    const total = await getThemeTotal(page);
    const textarea = await getVisibleSessionTextarea(page);
    await textarea.fill("一覧から詳細へ進むメモ");

    for (let i = 0; i < total; i++) {
      const nextButton = page.getByRole("button", {
        name: /次へ|終了して次へ|このテーマを終了/,
      });
      await nextButton.click();
      if (i < total - 1) {
        const nextIndex = i + 2;
        await expect(themeProgressLocator(page, nextIndex, total)).toBeVisible({
          timeout: SESSION_UI_TIMEOUT,
        });
      }
    }
    await expect(page).toHaveURL(/\/session\/complete/, {
      timeout: SESSION_UI_TIMEOUT,
    });

    await page.getByRole("link", { name: /履歴一覧/ }).click();
    await expect(page).toHaveURL(/\/history\/?$/, {
      timeout: SESSION_UI_TIMEOUT,
    });

    const listDetailLink = page.getByRole("link", { name: /詳細を見る/ }).first();
    await expect(listDetailLink).toHaveAttribute("href", /\/history\/.+/);
    const detailHref = await listDetailLink.getAttribute("href");
    expect(detailHref).toBeTruthy();

    await Promise.all([
      page.waitForURL(detailHref ?? /\/history\/.+/, {
        timeout: SESSION_UI_TIMEOUT,
      }),
      listDetailLink.click(),
    ]);

    await expect(page.getByRole("heading", { name: "セッション詳細" })).toBeVisible({
      timeout: SESSION_UI_TIMEOUT,
    });
    await expect(page.getByText("一覧から詳細へ進むメモ")).toBeVisible({
      timeout: SESSION_UI_TIMEOUT,
    });

    await page.getByRole("link", { name: "履歴一覧に戻る" }).click();
    await expect(page).toHaveURL(/\/history\/?$/, {
      timeout: SESSION_UI_TIMEOUT,
    });
    await expect(
      page.getByText(/テーマ \d+ 件・メモ \d+ 件/),
    ).toBeVisible({ timeout: SESSION_UI_TIMEOUT });
  });
});
