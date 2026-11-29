import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

import {
  SessionPinnedChrome,
  themeChromeFixedTop,
} from "../SessionPinnedChrome";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("themeChromeFixedTop", () => {
  it("画面内にある間はスペーサーの位置を返し、上に出たら 0 で止める", () => {
    expect(themeChromeFixedTop(128)).toBe(128);
    expect(themeChromeFixedTop(0)).toBe(0);
    expect(themeChromeFixedTop(-40)).toBe(0);
  });
});

describe("SessionPinnedChrome", () => {
  it("狭い画面でスペーサーが上に出たら fixed で上端に残す", () => {
    vi.stubGlobal(
      "matchMedia",
      vi.fn(() => ({
        matches: true,
        media: "(max-width: 767px)",
        addEventListener: () => {},
        removeEventListener: () => {},
      })),
    );
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(72);
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({
      top: -30,
      left: 16,
      width: 358,
      height: 72,
      right: 374,
      bottom: 42,
      x: 16,
      y: -30,
      toJSON: () => ({}),
    });

    render(
      <SessionPinnedChrome>
        <p>テーマ</p>
      </SessionPinnedChrome>,
    );

    const bar = screen.getByTestId("session-sticky-chrome");
    expect(bar.style.position).toBe("fixed");
    expect(bar.style.top).toBe("0px");
    expect(bar.style.left).toBe("16px");
    expect(bar.style.width).toBe("358px");
    expect(bar.dataset.pinned).toBe("true");
  });
});
