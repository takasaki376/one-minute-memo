"use client";

import { Button } from "@/components/ui/Button";
import { useThemeSeedState } from "@/components/providers/ThemeSeedProvider";

export default function HomePage() {
  const { isReady, isSeeding, error } = useThemeSeedState();

  return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] space-y-8 max-w-xl mx-auto px-4">
      {/* アプリ名・サブタイトル */}
      <div className="text-center space-y-2">
        <h1 className="text-4xl font-bold text-slate-900 dark:text-slate-100">
          one-minute-memo
        </h1>
        <p className="text-lg text-slate-600 dark:text-slate-300">
          1分で思考を書き出すメモアプリ
        </p>
      </div>

      {/* 初期テーマ投入の進行状況 */}
      {!isReady && (
        <div className="w-full max-w-sm text-sm text-slate-700 bg-white border border-slate-200 rounded-lg px-4 py-3 shadow-sm">
          {error
            ? "初期データの準備に失敗しました。ページを再読み込みしてください。"
            : isSeeding
              ? "初期テーマを準備しています…"
              : "初期データの準備を待機しています。"}
        </div>
      )}

      {/* 説明文 */}
      <p className="text-center text-slate-700 max-w-md dark:text-slate-300">
        テーマに沿って、1分間思いつくままに書き出してみましょう。
        書き終えた内容は履歴として振り返ることができます。
      </p>

      {/* メインアクション：セッション開始ボタン */}
      <div className="w-full max-w-sm">
        <Button
          href="/session"
          variant="primary"
          className="w-full text-lg py-4"
          disabled={!isReady}
        >
          セッションを開始
        </Button>
      </div>

      {/* その他のアクション */}
      <div className="w-full max-w-sm space-y-3">
        <Button
          href="/history"
          variant="secondary"
          className="w-full"
          disabled={!isReady}
        >
          履歴を見る
        </Button>
        <Button
          href="/themes"
          variant="secondary"
          className="w-full"
          disabled={!isReady}
        >
          テーマを管理
        </Button>
        <Button
          href="/setting"
          variant="secondary"
          className="w-full"
          disabled={!isReady}
        >
          設定
        </Button>
      </div>

      {/* 将来的に統計を置くスペース */}
      <div className="w-full max-w-sm mt-8 pt-8 border-t border-slate-200 dark:border-slate-700">
        {/* TODO: 簡易統計（総セッション数など）をここに配置 */}
      </div>
    </div>
  );
}
