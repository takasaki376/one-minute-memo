"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";

import {
  sessionFrameBox,
  type SessionFrameBoxInput,
} from "./sessionFrameBox";

const NARROW_QUERY = "(max-width: 767px)";

interface NarrowSessionFrameProps {
  children: ReactNode;
}

function clearFrameStyles(frame: HTMLElement) {
  frame.style.position = "";
  frame.style.top = "";
  frame.style.left = "";
  frame.style.width = "";
  frame.style.height = "";
  frame.style.zIndex = "";
  delete frame.dataset.narrowFrame;
  delete frame.dataset.headerVisible;
}

function readFrameInput(frame: HTMLElement): SessionFrameBoxInput {
  const viewport = window.visualViewport;
  const header = document.querySelector("header");
  const theme = frame.querySelector("[data-testid='session-sticky-chrome']");
  const controls = frame.querySelector("[data-testid='session-controls']");
  const themeHeight = theme instanceof HTMLElement ? theme.offsetHeight : 0;
  const controlsHeight =
    controls instanceof HTMLElement ? controls.offsetHeight : 0;
  return {
    visualOffsetTop: viewport?.offsetTop ?? 0,
    visualHeight: viewport?.height ?? window.innerHeight,
    visualOffsetLeft: viewport?.offsetLeft ?? 0,
    visualWidth: viewport?.width ?? window.innerWidth,
    headerHeight: header instanceof HTMLElement ? header.offsetHeight : 0,
    chromeHeight: themeHeight + controlsHeight,
  };
}

/**
 * スマホではセッションのテーマ・操作・入力欄を visual viewport に固定する。
 * テキスト欄へフォーカスしたときにページがスクロールしてテーマが見えなくなるのを防ぐ。
 */
export function NarrowSessionFrame({ children }: NarrowSessionFrameProps) {
  const frameRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const frame = frameRef.current;
    if (!frame || typeof window.matchMedia !== "function") {
      return;
    }
    const narrowQuery = window.matchMedia(NARROW_QUERY);
    const root = document.documentElement;
    const previousOverflow = root.style.overflow;

    const apply = () => {
      const theme = frame.querySelector("[data-testid='session-sticky-chrome']");
      if (!narrowQuery.matches || !(theme instanceof HTMLElement)) {
        clearFrameStyles(frame);
        root.style.overflow = previousOverflow;
        return;
      }
      const box = sessionFrameBox(readFrameInput(frame));
      frame.style.position = "fixed";
      frame.style.top = `${box.top}px`;
      frame.style.left = `${box.left}px`;
      frame.style.width = `${box.width}px`;
      frame.style.height = `${box.height}px`;
      frame.style.zIndex = box.showsHeader ? "30" : "50";
      frame.dataset.narrowFrame = "true";
      frame.dataset.headerVisible = box.showsHeader ? "true" : "false";
      root.style.overflow = "hidden";
    };

    apply();
    const resizeObserver =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(() => apply());
    const theme = frame.querySelector("[data-testid='session-sticky-chrome']");
    const controls = frame.querySelector("[data-testid='session-controls']");
    if (theme instanceof HTMLElement) {
      resizeObserver?.observe(theme);
    }
    if (controls instanceof HTMLElement) {
      resizeObserver?.observe(controls);
    }
    narrowQuery.addEventListener("change", apply);
    window.addEventListener("resize", apply);
    window.visualViewport?.addEventListener("resize", apply);
    window.visualViewport?.addEventListener("scroll", apply);
    return () => {
      resizeObserver?.disconnect();
      narrowQuery.removeEventListener("change", apply);
      window.removeEventListener("resize", apply);
      window.visualViewport?.removeEventListener("resize", apply);
      window.visualViewport?.removeEventListener("scroll", apply);
      clearFrameStyles(frame);
      root.style.overflow = previousOverflow;
    };
  }, []);

  return (
    <div
      ref={frameRef}
      data-testid="session-mobile-frame"
      className="flex min-h-0 flex-col gap-3 bg-slate-50 px-2 md:contents md:bg-transparent md:px-0"
    >
      {children}
    </div>
  );
}
