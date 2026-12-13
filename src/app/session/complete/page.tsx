"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";

import { Button, GHOST_ON_DARK_CLASS } from "@/components/ui/Button";
import { PageError, PageLoading } from "@/components/ui/PageStatus";
import { getSessionById } from "@/lib/db/sessionsRepo";
import {
  calculateDurationMinutes,
  formatSessionDateTime,
} from "@/lib/utils/dateFormatters";
import type { SessionRecord } from "@/types/session";

type PageStage = "loading" | "success" | "error";

function SessionCompleteContent() {
  const searchParams = useSearchParams();
  const [stage, setStage] = useState<PageStage>("loading");
  const [session, setSession] = useState<SessionRecord | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const loadSession = async () => {
      const sessionId = searchParams.get("sessionId");

      if (!sessionId) {
        setError("セッションIDが指定されていません");
        setStage("error");
        return;
      }

      try {
        const loadedSession = await getSessionById(sessionId);

        if (!loadedSession) {
          setError("セッションが見つかりませんでした");
          setStage("error");
          return;
        }

        setSession(loadedSession);
        setStage("success");
      } catch (e) {
        console.error("Failed to load session", e);
        setError("セッション情報の取得に失敗しました");
        setStage("error");
      }
    };

    void loadSession();
  }, [searchParams]);

  if (stage === "loading") {
    return (
      <PageLoading
        title="セッション情報を読み込んでいます…"
        description="お待ちください。"
      />
    );
  }

  if (stage === "error" || !session) {
    return (
      <PageError title="セッション情報を取得できませんでした" message={error}>
        <Button href="/session" variant="primary">
          新しくセッションを始める
        </Button>
        <Button href="/history" variant="secondary">
          履歴一覧を見る
        </Button>
        <Button href="/" variant="ghost" className={GHOST_ON_DARK_CLASS}>
          トップへ戻る
        </Button>
      </PageError>
    );
  }

  const memoCount = session.memoCount;
  const themeCount = session.themeIds.length;
  const started = session.startedAt ? new Date(session.startedAt) : null;
  const ended = session.endedAt ? new Date(session.endedAt) : null;

  const startedLabel = formatSessionDateTime(started);
  const endedLabel = ended ? formatSessionDateTime(ended) : "進行中";

  // 同じ日かどうかをチェック
  const isSameDay =
    started && ended && started.toDateString() === ended.toDateString();

  const durationMinutes = calculateDurationMinutes(started, ended);

  return (
    <main className="mx-auto max-w-3xl px-4 py-8">
      {/* タイトル */}
      <div className="mb-8 text-center">
        <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">
          セッションが完了しました
        </h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
          おつかれさまでした。今回のセッションで {memoCount}{" "}
          件のメモを書き出しました。
        </p>
      </div>

      {/* セッション情報 */}
      <div className="mb-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-6">
        <dl className="space-y-4">
          <div>
            <dt className="text-sm font-medium text-slate-700 dark:text-slate-300">
              書いたメモ件数
            </dt>
            <dd className="mt-1 text-2xl font-bold text-slate-900 dark:text-slate-100">
              {memoCount} 件
            </dd>
          </div>

          <div>
            <dt className="text-sm font-medium text-slate-700 dark:text-slate-300">
              実施日時
            </dt>
            <dd className="mt-1 text-sm text-slate-600 dark:text-slate-300">
              {startedLabel}
              {ended && !isSameDay && ` 〜 ${endedLabel}`}
              {ended && isSameDay && ` 〜 ${ended.toLocaleTimeString("ja-JP", { hour: "2-digit", minute: "2-digit" })}`}
            </dd>
          </div>

          {durationMinutes !== null && (
            <div>
              <dt className="text-sm font-medium text-slate-700 dark:text-slate-300">
                所要時間
              </dt>
              <dd className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                約 {durationMinutes} 分
              </dd>
            </div>
          )}

          <div>
            <dt className="text-sm font-medium text-slate-700 dark:text-slate-300">
              テーマ数
            </dt>
            <dd className="mt-1 text-sm text-slate-600 dark:text-slate-300">
              {themeCount} 個
            </dd>
          </div>
        </dl>
      </div>

      {/* アクションボタン */}
      <section className="mt-8 flex flex-wrap gap-3">
        <Button href={`/history/${session.id}`} variant="primary">
          このセッションの詳細を見る
        </Button>
        <Button href="/history" variant="secondary">
          履歴一覧を見る
        </Button>
        <Button href="/session" variant="ghost" className={GHOST_ON_DARK_CLASS}>
          もう一度セッションを始める
        </Button>
      </section>
    </main>
  );
}

export default function SessionCompletePage() {
  return (
    <Suspense
      fallback={
        <PageLoading
          title="セッション情報を読み込んでいます…"
          description="お待ちください。"
        />
      }
    >
      <SessionCompleteContent />
    </Suspense>
  );
}
