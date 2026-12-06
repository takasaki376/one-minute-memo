import { describe, expect, it } from "vitest";

import { sessionFrameBox } from "../sessionFrameBox";

describe("sessionFrameBox", () => {
  it("高さに余裕があるときは共通ヘッダーの下から入力欄を画面下まで取る", () => {
    const box = sessionFrameBox({
      visualOffsetTop: 0,
      visualHeight: 874,
      visualOffsetLeft: 0,
      visualWidth: 402,
      headerHeight: 69,
      chromeHeight: 140,
    });

    expect(box.showsHeader).toBe(true);
    expect(box.top).toBe(69);
    expect(box.height).toBe(805);
    expect(box.width).toBe(402);
  });

  it("キーボードで高さが足りないときはテーマを見える上端に固定する", () => {
    const box = sessionFrameBox({
      visualOffsetTop: 120,
      visualHeight: 360,
      visualOffsetLeft: 0,
      visualWidth: 402,
      headerHeight: 69,
      chromeHeight: 140,
    });

    expect(box.showsHeader).toBe(false);
    expect(box.top).toBe(120);
    expect(box.height).toBe(360);
  });
});
