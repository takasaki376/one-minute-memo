import React from "react";
import { describe, expect, it, vi, afterEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";

import { TextEditor } from "../TextEditor";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("TextEditor", () => {
  it("value を表示し、onChange で呼び出し側に値を返す", () => {
    const handleChange = vi.fn();

    render(
      <TextEditor
        value="初期テキスト"
        onChange={handleChange}
        ariaLabel="テキストメモ入力"
      />,
    );

    const textarea = screen.getByLabelText(
      "テキストメモ入力",
    ) as HTMLTextAreaElement;
    expect(textarea.value).toBe("初期テキスト");

    fireEvent.change(textarea, { target: { value: "変更後のテキスト" } });

    expect(handleChange).toHaveBeenCalledTimes(1);
    expect(handleChange).toHaveBeenCalledWith("変更後のテキスト");
  });

  it("disabled のときに textarea が disabled 属性を持つ", () => {
    const handleChange = vi.fn();

    render(
      <TextEditor
        value=""
        onChange={handleChange}
        ariaLabel="テキストメモ入力"
        disabled
      />,
    );

    const textarea = screen.getByLabelText(
      "テキストメモ入力",
    ) as HTMLTextAreaElement;
    expect(textarea).toBeDisabled();
  });

  it("placeholder が表示される", () => {
    const handleChange = vi.fn();

    render(
      <TextEditor
        value=""
        onChange={handleChange}
        ariaLabel="テキストメモ入力"
        placeholder="プレースホルダテキスト"
      />,
    );

    const textarea = screen.getByPlaceholderText("プレースホルダテキスト");
    expect(textarea).toBeInTheDocument();
  });

  it("デフォルトの placeholder が設定されている", () => {
    const handleChange = vi.fn();

    render(<TextEditor value="" onChange={handleChange} />);

    const textarea = screen.getByPlaceholderText(
      "思いつくことを自由に書き出してみましょう",
    );
    expect(textarea).toBeInTheDocument();
  });

  it("maxLength が設定されている場合、textarea に反映される", () => {
    const handleChange = vi.fn();

    render(
      <TextEditor
        value=""
        onChange={handleChange}
        ariaLabel="テキストメモ入力"
        maxLength={100}
      />,
    );

    const textarea = screen.getByLabelText(
      "テキストメモ入力",
    ) as HTMLTextAreaElement;
    expect(textarea).toHaveAttribute("maxLength", "100");
  });

  it("className が適用される", () => {
    const handleChange = vi.fn();

    const { container } = render(
      <TextEditor value="" onChange={handleChange} className="custom-class" />,
    );

    expect(container.firstChild).toHaveClass("custom-class");
  });

  it("スクロール干渉を抑えるクラスが適用される", () => {
    const handleChange = vi.fn();

    render(<TextEditor value="" onChange={handleChange} />);

    const textarea = screen.getByLabelText(
      "テキストメモ入力",
    ) as HTMLTextAreaElement;
    expect(textarea).toHaveClass("overflow-y-auto");
    expect(textarea).toHaveClass("overscroll-contain");
    expect(textarea).toHaveClass("resize-none");
  });

  it("狭い画面では本文の高さまで伸びる", () => {
    vi.stubGlobal(
      "matchMedia",
      vi.fn(() => ({
        matches: true,
        media: "(max-width: 767px)",
        addEventListener: () => {},
        removeEventListener: () => {},
        dispatchEvent: () => false,
      })),
    );
    vi.spyOn(
      HTMLTextAreaElement.prototype,
      "scrollHeight",
      "get",
    ).mockReturnValue(640);

    render(
      <TextEditor growOnNarrow value={"行\n".repeat(20)} onChange={vi.fn()} />,
    );

    const textarea = screen.getByRole("textbox") as HTMLTextAreaElement;
    expect(textarea.style.height).toBe("640px");
    expect(textarea.style.overflowY).toBe("hidden");
  });

  it("広い画面では入力欄の高さを本文に合わせない", () => {
    vi.stubGlobal(
      "matchMedia",
      vi.fn(() => ({
        matches: false,
        media: "(max-width: 767px)",
        addEventListener: () => {},
        removeEventListener: () => {},
        dispatchEvent: () => false,
      })),
    );

    render(
      <TextEditor growOnNarrow value={"行\n".repeat(20)} onChange={vi.fn()} />,
    );

    const textarea = screen.getByRole("textbox") as HTMLTextAreaElement;
    expect(textarea.style.height).toBe("");
    expect(textarea.style.overflowY).toBe("");
  });
});
