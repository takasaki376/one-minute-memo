"use client";

import {
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";

const NARROW_QUERY = "(max-width: 767px)";

/**
 * スペーサーが見えている間はその位置に合わせ、上へ出たら 0 で止める。
 * iOS Safari の sticky は flex 内で追従しないため、fixed の top に使う。
 */
export function themeChromeFixedTop(anchorVisualTop: number): number {
  return Math.max(0, anchorVisualTop);
}

interface SessionPinnedChromeProps {
  children: ReactNode;
}

function clearPinStyles(anchor: HTMLElement, bar: HTMLElement) {
  anchor.style.height = "";
  bar.style.position = "";
  bar.style.top = "";
  bar.style.left = "";
  bar.style.width = "";
  bar.style.right = "";
  bar.style.marginLeft = "";
  bar.style.marginRight = "";
  bar.style.paddingLeft = "";
  bar.style.paddingRight = "";
  delete bar.dataset.pinned;
}

/**
 * スマホではテーマ表示を body へ出して position:fixed で上端に残す。
 * CSS sticky は iPhone Safari で共通ヘッダーごと流れてしまう。
 */
export function SessionPinnedChrome({ children }: SessionPinnedChromeProps) {
  const anchorRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const [pinToBody, setPinToBody] = useState(false);

  useLayoutEffect(() => {
    if (typeof window.matchMedia !== "function") {
      return;
    }
    const mq = window.matchMedia(NARROW_QUERY);
    const sync = () => setPinToBody(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  useLayoutEffect(() => {
    const anchor = anchorRef.current;
    const bar = barRef.current;
    if (!anchor || !bar) {
      return;
    }
    if (!pinToBody) {
      clearPinStyles(anchor, bar);
      return;
    }

    const update = () => {
      const rect = anchor.getBoundingClientRect();
      const top = themeChromeFixedTop(rect.top);
      bar.style.position = "fixed";
      bar.style.top = `${top}px`;
      bar.style.left = `${rect.left}px`;
      bar.style.width = `${rect.width}px`;
      bar.style.right = "auto";
      bar.style.marginLeft = "0px";
      bar.style.marginRight = "0px";
      bar.style.paddingLeft = "0px";
      bar.style.paddingRight = "0px";
      const height = bar.offsetHeight;
      if (height > 0) {
        anchor.style.height = `${height}px`;
      }
      bar.dataset.pinned = rect.top <= 0 ? "true" : "false";
    };

    update();
    const resizeObserver =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(() => update());
    resizeObserver?.observe(bar);
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    window.visualViewport?.addEventListener("scroll", update);
    window.visualViewport?.addEventListener("resize", update);
    return () => {
      resizeObserver?.disconnect();
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
      window.visualViewport?.removeEventListener("scroll", update);
      window.visualViewport?.removeEventListener("resize", update);
      clearPinStyles(anchor, bar);
    };
  }, [pinToBody]);

  const bar = (
    <div
      ref={barRef}
      data-testid="session-sticky-chrome"
      className="sticky top-0 z-30 -mx-2 bg-slate-50 px-2 pt-0 md:static md:z-auto md:mx-0 md:bg-transparent md:px-0"
    >
      {children}
    </div>
  );

  return (
    <div ref={anchorRef} className="md:contents">
      {pinToBody ? createPortal(bar, document.body) : bar}
    </div>
  );
}
