import React from "react";
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";

import { ThemeHeader } from "../ThemeHeader";

describe("ThemeHeader", () => {
  it("スマホでは残り秒をテーマタイトルの横に置く", () => {
    render(
      <ThemeHeader
        currentIndex={1}
        total={10}
        title="体に感謝していますか？"
        secondsLeft={42}
      />,
    );

    const heading = screen.getByRole("heading", {
      name: "体に感謝していますか？",
    });
    const seconds = screen.getByTestId("session-theme-seconds");
    expect(heading.parentElement).toContainElement(seconds);
    expect(seconds).toHaveTextContent("42");
    expect(seconds).toHaveTextContent("秒");
  });
});
