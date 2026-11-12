"use client";

import { useEffect, useRef, useState } from "react";

type StatProps = {
  value: number;
  label: string;
};

export function LandingStats({ items }: { items: StatProps[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const [counts, setCounts] = useState<number[]>(() => items.map(() => 0));
  const [done, setDone] = useState(false);

  useEffect(() => {
    const node = ref.current;
    if (!node || !("IntersectionObserver" in window)) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        observer.disconnect();

        if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
          setDone(true);
          return;
        }

        const duration = 1600;
        const start = performance.now();
        const tick = (now: number) => {
          const progress = Math.min((now - start) / duration, 1);
          const eased = 1 - Math.pow(1 - progress, 3);
          setCounts(items.map((item) => Math.round(item.value * eased)));
          if (progress < 1) {
            requestAnimationFrame(tick);
          } else {
            setDone(true);
          }
        };
        requestAnimationFrame(tick);
      },
      { threshold: 0.4 },
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [items]);

  return (
    <div className="ph-hero-stats" ref={ref}>
      {items.map((item, index) => (
        <div className="ph-stat-item" key={item.label}>
          <span className="ph-stat-number">{done ? item.value : counts[index]}</span>
          <span className="ph-stat-label">{item.label}</span>
        </div>
      ))}
    </div>
  );
}
