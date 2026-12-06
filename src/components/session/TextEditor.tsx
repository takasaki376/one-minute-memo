"use client";

import type React from "react";
import { useEffect, useRef } from "react";
import cc from "classcat";

export interface TextEditorProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  autoFocus?: boolean;
  maxLength?: number;
  className?: string;
  ariaLabel?: string;
  /** スマホ幅では本文に合わせて高さを伸ばし、ページスクロールに任せる */
  growOnNarrow?: boolean;
}

export function TextEditor({
  value,
  onChange,
  placeholder = "思いつくことを自由に書き出してみましょう",
  disabled = false,
  autoFocus = false,
  maxLength,
  className,
  ariaLabel = "テキストメモ入力",
  growOnNarrow = false,
}: TextEditorProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (autoFocus && textareaRef.current && !disabled) {
      textareaRef.current.focus();
    }
  }, [autoFocus, disabled]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el || !growOnNarrow || typeof window.matchMedia !== "function") {
      return;
    }

    const narrowQuery = window.matchMedia("(max-width: 767px)");

    const syncHeight = () => {
      if (!narrowQuery.matches) {
        el.style.height = "";
        el.style.overflowY = "";
        return;
      }
      el.style.height = "auto";
      el.style.height = `${el.scrollHeight}px`;
      el.style.overflowY = "hidden";
    };

    syncHeight();
    narrowQuery.addEventListener("change", syncHeight);
    return () => {
      narrowQuery.removeEventListener("change", syncHeight);
      el.style.height = "";
      el.style.overflowY = "";
    };
  }, [growOnNarrow, value]);

  const containerClass = cc(["w-full", className]);

  const textareaClass = cc([
    "w-full",
    "h-full",
    "min-h-40",
    "rounded-md",
    "border",
    "border-slate-300",
    "bg-white",
    "px-3",
    "py-2",
    "text-sm",
    "leading-relaxed",
    "text-slate-900",
    "shadow-sm",
    "placeholder:text-slate-400",
    "focus-visible:outline-none",
    "focus-visible:ring-2",
    "focus-visible:ring-blue-500",
    "focus-visible:ring-offset-1",
    "overflow-y-auto",
    "overscroll-contain",
    "resize-none",
    disabled && "bg-slate-100 text-slate-400 cursor-not-allowed",
  ]);

  const handleChange: React.ChangeEventHandler<HTMLTextAreaElement> = (
    event
  ) => {
    onChange(event.target.value);
  };

  return (
    <div className={containerClass}>
      <textarea
        ref={textareaRef}
        value={value}
        onChange={handleChange}
        placeholder={placeholder}
        disabled={disabled}
        maxLength={maxLength}
        aria-label={ariaLabel}
        className={textareaClass}
      />
    </div>
  );
}
