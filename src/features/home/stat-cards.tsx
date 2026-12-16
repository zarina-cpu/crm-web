"use client";

import { animate, motion, useInView, useMotionValue, useTransform } from "motion/react";
import { useEffect, useRef } from "react";
import { StatusDot } from "@/components/status-badge";
import type { Status } from "@/lib/attendance";

function CountUp({ value }: { value: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true });
  const count = useMotionValue(0);
  const rounded = useTransform(count, (v) => Math.round(v));

  useEffect(() => {
    if (!inView) return;
    const controls = animate(count, value, { duration: 1, ease: "easeOut" });
    return () => controls.stop();
  }, [count, inView, value]);

  return <motion.span ref={ref}>{rounded}</motion.span>;
}

export function StatCards({ items }: { items: { status: Status; label: string; value: number }[] }) {
  return (
    <div className="grid gap-4 sm:grid-cols-3">
      {items.map((item, i) => (
        <motion.div
          key={item.status}
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          whileHover={{ y: -4 }}
          viewport={{ once: true }}
          transition={{ delay: i * 0.08, type: "spring", stiffness: 260, damping: 24 }}
          className="glass rounded-2xl p-5 shadow-lg shadow-black/5"
        >
          <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
            <StatusDot status={item.status} className="size-2.5" />
            {item.label}
          </div>
          <div className="mt-2 font-heading text-5xl font-extrabold tabular-nums">
            <CountUp value={item.value} />
          </div>
        </motion.div>
      ))}
    </div>
  );
}
