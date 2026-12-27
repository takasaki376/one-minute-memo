履歴一覧から対象のセッション詳細へ移動できるようにし、記録を確認しやすくする。

---

## 📝 タスク名

_履歴一覧からセッション詳細への遷移追加_

対象は {{/history}}、{{/history/[id]}}、{{src/components/history/SessionCard.tsx}} と関連テスト。

---

## 1. 現状の確認

1. {{src/app/history/page.tsx}} はメモがあるセッションを一覧表示し、カードにセッション情報とメモ内容を表示する。
2. {{src/components/history/SessionCard.tsx}} は {{detailHref}} が渡された場合にのみ「詳細を見る」リンクを表示するが、履歴一覧からは渡されていない。
3. 詳細ページ {{src/app/history/[id]/page.tsx}} は {{/history/[id]}} で既存のセッション情報とそのセッションのメモを表示し、一覧に戻るリンクも備えている。

---

## 2. 履歴一覧から詳細へのナビゲーション

1. {{src/app/history/page.tsx}} から各 {{SessionCard}} に対象セッションの詳細 URL {{`/history/${session.id}`}} を渡す。
2. 一覧上の各カードに、既存の {{SessionCard}} の「詳細を見る」リンクを表示する。可能ならリンクのアクセシブルな名前から対象セッションを判別できるようにする。
3. 日付・テーマの絞り込みや新しい順の並び替えは現状どおり維持し、表示中のカードから正しいセッションの詳細へ移動できるようにする。
4. 一覧カード内のメモ表示、既存の詳細画面、詳細画面から一覧へ戻る導線は変更しない。

---

## 3. テスト・動作確認

1. {{src/app/history/__tests__/HistoryPage.test.tsx}} を更新し、一覧の各セッションカードに正しい {{href}} の詳細リンクがあることを確認する。詳細リンクがないことを前提とした既存のテストも要件に合わせて修正する。
2. 絞り込み後も表示されているセッションのリンク先が正しいことを確認する。
3. {{e2e/history.spec.ts}} に、履歴一覧から詳細へ移動し、選択したセッションの詳細が表示されること、および一覧へ戻れることを確認するケースを追加する。
4. 関連する Vitest テストと {{e2e/history.spec.ts}} を実行し、実行したコマンドと結果を記録する。

---

## 4. 実施結果

1. {{src/app/history/page.tsx}} から各 {{SessionCard}} に {{`/history/${session.id}`}} を渡し、一覧カードに「詳細を見る」を表示した。リンクのアクセシブルな名前は {{詳細を見る（開始日時 開始）}} とし、対象セッションを判別できるようにした。
2. 日付・テーマの絞り込み、新しい順の並び、カード内メモ表示、詳細画面、詳細から一覧へ戻る導線は既存のまま維持した。
3. 実行したコマンドと結果:
   - `mise exec -- bun run test:vitest -- src/app/history/__tests__/HistoryPage.test.tsx src/components/history/__tests__/SessionCard.test.tsx src/app/history/[id]/__tests__/page.test.tsx` → 3 ファイル・22 件成功
   - `PLAYWRIGHT_BROWSERS_PATH="$HOME/Library/Caches/ms-playwright" mise exec -- bun run test:e2e -- e2e/history.spec.ts` → 5 件成功
   - `mise exec -- bun run lint` → エラー 0、既存警告 11
   - `mise exec -- bun run typecheck` → 成功
4. ブラウザで {{/history}} の「詳細を見る」から {{/history/[id]}} へ移動し、選択したセッションの開始日時とメモが表示されること、{{履歴一覧に戻る}} で一覧へ戻れること、テーマ絞り込み後も表示中カードのリンク先が一致することを確認した。

---

## ✅ 完了条件（DoD）

- 履歴一覧の各セッションカードから、そのセッションの {{/history/[id]}} を開ける。
- 絞り込み状態でもリンク先と表示内容が一致し、誤ったセッションの詳細に遷移しない。
- 詳細画面から履歴一覧へ戻る既存の動作が維持されている。
- 関連するユニットテストとE2Eテストで遷移が確認されている。
