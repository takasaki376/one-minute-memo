/** テーマと操作を残したうえで、入力欄に確保する最小の高さ */
export const MIN_SESSION_EDITOR_HEIGHT = 180;

export interface SessionFrameBoxInput {
  visualOffsetTop: number;
  visualHeight: number;
  visualOffsetLeft: number;
  visualWidth: number;
  headerHeight: number;
  /** テーマと操作ボタンなど、入力欄以外の高さ */
  chromeHeight: number;
  minEditorHeight?: number;
}

export interface SessionFrameBox {
  top: number;
  left: number;
  width: number;
  height: number;
  /** 共通ヘッダーを画面内に残せるか。足りないときはテーマを上端に出す */
  showsHeader: boolean;
}

/**
 * スマホのセッション枠を visual viewport に合わせる。
 * キーボードで高さが足りないときは共通ヘッダーを隠し、テーマを見える上端に置く。
 */
export function sessionFrameBox(input: SessionFrameBoxInput): SessionFrameBox {
  const minEditorHeight = input.minEditorHeight ?? MIN_SESSION_EDITOR_HEIGHT;
  const showsHeader =
    input.headerHeight + input.chromeHeight + minEditorHeight <=
    input.visualHeight;
  const headerInset = showsHeader ? input.headerHeight : 0;
  return {
    top: input.visualOffsetTop + headerInset,
    left: input.visualOffsetLeft,
    width: input.visualWidth,
    height: Math.max(0, input.visualHeight - headerInset),
    showsHeader,
  };
}
