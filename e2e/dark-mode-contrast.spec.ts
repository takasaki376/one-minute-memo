import { expect, test, type Page } from "@playwright/test";

import { expectTextContrast } from "./helpers/contrast";
import { resetE2eAppState } from "./helpers/reset";
import { SESSION_UI_TIMEOUT } from "./helpers/session";

const COLOR_SCHEMES = ["light", "dark"] as const;

async function prepare(page: Page, colorScheme: "light" | "dark", width: number, height: number) {
  await page.emulateMedia({ colorScheme });
  await page.setViewportSize({ width, height });
  await resetE2eAppState(page);
}

test.describe("ダークモードの文字コントラスト", () => {
  for (const colorScheme of COLOR_SCHEMES) {
    test(`${colorScheme} / 390x844 で主要画面の文字が背景から読める`, async ({
      page,
    }) => {
      await prepare(page, colorScheme, 390, 844);

      await expectTextContrast(
        page.getByRole("heading", { level: 1, name: "one-minute-memo" }),
        "トップのタイトル",
      );
      await expectTextContrast(
        page.getByText("1分で思考を書き出すメモアプリ"),
        "トップのサブタイトル",
      );
      await expectTextContrast(
        page.getByText("テーマに沿って、1分間思いつくままに書き出してみましょう。"),
        "トップの説明",
      );

      await page.getByTestId("header-menu-toggle").click();
      await expectTextContrast(
        page.getByTestId("header-nav").getByRole("link", { name: "テーマ管理" }),
        "メニューのリンク",
      );

      await page.goto("/themes");
      await expect(page.getByRole("heading", { name: "テーマ管理" })).toBeVisible({
        timeout: SESSION_UI_TIMEOUT,
      });
      await expectTextContrast(
        page.getByText("テーマの一覧を確認し、検索・編集・有効/無効・追加ができます。"),
        "テーマ管理の説明",
      );
      const editButton = page.getByRole("button", { name: "編集" }).first();
      await expect(editButton).toBeVisible();
      await expectTextContrast(editButton, "明るい面の編集ボタン");

      await page.getByLabel("テーマ名で検索").fill("仕事");
      await expectTextContrast(
        page.getByRole("button", { name: "フィルタをクリア" }),
        "明るい面のフィルタ解除",
      );

      await page.getByTestId("themes-add-open").click();
      const dialog = page.getByRole("dialog", { name: "テーマを追加" });
      await expect(dialog).toBeVisible();
      await expectTextContrast(
        dialog.getByText("追加したテーマの source は user 固定です。"),
        "追加ダイアログの説明",
      );
      await page.keyboard.press("Escape");

      await page.goto("/setting");
      const resetButton = page.getByRole("button", { name: "初期値に戻す" });
      await expect(resetButton).toBeVisible({ timeout: SESSION_UI_TIMEOUT });
      await expectTextContrast(resetButton, "暗い面の初期値に戻す");

      await page.goto("/session");
      const themeHeading = page
        .getByRole("heading", { level: 2 })
        .filter({ visible: true })
        .first();
      await expect(themeHeading).toBeVisible({ timeout: SESSION_UI_TIMEOUT });
      await expectTextContrast(themeHeading, "セッションのテーマ");

      await page.goto("/history");
      await expect(page.getByText("まだメモがありません")).toBeVisible({
        timeout: SESSION_UI_TIMEOUT,
      });
      await expectTextContrast(
        page.getByText("まだメモがありません"),
        "履歴が空のときの見出し",
      );

      await page.goto("/~offline");
      await expectTextContrast(
        page.getByRole("heading", { name: "オフラインです" }),
        "オフラインのタイトル",
      );

      await page.goto("/debug-sessions");
      await expectTextContrast(
        page.getByRole("heading", { name: "セッション一覧（デバッグ用）" }),
        "デバッグ一覧のタイトル",
      );
    });

    test(`${colorScheme} / 320 と 1440 でもトップと追加ダイアログが読める`, async ({
      page,
    }) => {
      await prepare(page, colorScheme, 320, 568);
      await expectTextContrast(
        page.getByRole("heading", { level: 1, name: "one-minute-memo" }),
        "320のトップタイトル",
      );

      await page.setViewportSize({ width: 1440, height: 900 });
      await expectTextContrast(
        page.getByRole("heading", { level: 1, name: "one-minute-memo" }),
        "1440のトップタイトル",
      );
      await page.goto("/themes");
      await expect(page.getByTestId("themes-add-open")).toBeVisible({
        timeout: SESSION_UI_TIMEOUT,
      });
      await page.getByTestId("themes-add-open").click();
      const dialog = page.getByRole("dialog", { name: "テーマを追加" });
      await expect(dialog).toBeVisible();
      await expectTextContrast(
        dialog.getByText("追加したテーマの source は user 固定です。"),
        "1440の追加ダイアログ",
      );
    });
  }
});
