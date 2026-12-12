import { useEffect, useRef, useState } from "react";

interface AnimatedCounterProps {
  value: number;
  decimals?: number;
  prefix?: string;
  suffix?: string;
  durationMs?: number;
  className?: string;
}

/**
 * Smoothly animates a numeric KPI value when it enters the viewport.
 * Falls back immediately to the exact target value under prefers-reduced-motion.
 */
export function AnimatedCounter({
  value,
  decimals = 0,
  prefix = "",
  suffix = "",
  durationMs = 900,
  className
}: AnimatedCounterProps) {
  const [display, setDisplay] = useState<number>(value);
  const elRef = useRef<HTMLSpanElement | null>(null);
  const hasAnimatedRef = useRef(false);

  useEffect(() => {
    if (!Number.isFinite(value)) return;
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    if (prefersReduced || typeof IntersectionObserver === "undefined") {
      setDisplay(value);
      return;
    }

    const node = elRef.current;
    if (!node) {
      setDisplay(value);
      return;
    }

    let rafId = 0;

    const runAnimation = () => {
      if (hasAnimatedRef.current) {
        setDisplay(value);
        return;
      }
      hasAnimatedRef.current = true;
      const start = performance.now();
      const from = 0;

      const tick = (now: number) => {
        const progress = Math.min(1, (now - start) / durationMs);
        // Ease-out cubic
        const eased = 1 - Math.pow(1 - progress, 3);
        setDisplay(from + (value - from) * eased);
        if (progress < 1) {
          rafId = requestAnimationFrame(tick);
        } else {
          setDisplay(value);
        }
      };

      rafId = requestAnimationFrame(tick);
    };

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          runAnimation();
          observer.disconnect();
        }
      },
      { threshold: 0.15 }
    );

    observer.observe(node);

    return () => {
      observer.disconnect();
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [value, durationMs]);

  const formatted =
    decimals > 0
      ? display.toLocaleString(undefined, {
          minimumFractionDigits: decimals,
          maximumFractionDigits: decimals
        })
      : Math.round(display).toLocaleString();

  return (
    <span ref={elRef} className={className}>
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
}
