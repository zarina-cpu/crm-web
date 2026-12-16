"use client";

import { motion, useScroll, useTransform } from "motion/react";
import { useRef } from "react";

/** Шапка главной с параллаксом: фоновые «пятна» и текст движутся с разной скоростью. */
export function Hero({ title, subtitle, hint }: { title: string; subtitle: string; hint: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });
  const orbA = useTransform(scrollYProgress, [0, 1], [0, 160]);
  const orbB = useTransform(scrollYProgress, [0, 1], [0, -120]);
  const textY = useTransform(scrollYProgress, [0, 1], [0, 80]);
  const opacity = useTransform(scrollYProgress, [0, 0.8], [1, 0]);

  return (
    <div ref={ref} className="relative isolate overflow-hidden px-4 pt-14 pb-20 sm:px-6 sm:pt-20 sm:pb-28">
      <motion.div
        aria-hidden
        style={{ y: orbA }}
        className="bg-brand/30 absolute -top-24 left-[8%] -z-10 size-72 rounded-full blur-3xl"
      />
      <motion.div
        aria-hidden
        style={{ y: orbB }}
        className="bg-brand-2/30 absolute top-10 right-[6%] -z-10 size-80 rounded-full blur-3xl"
      />
      <motion.div style={{ y: textY, opacity }} className="mx-auto max-w-6xl">
        <motion.h1
          initial={{ opacity: 0, y: 24, filter: "blur(8px)" }}
          animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
          transition={{ duration: 0.7, ease: [0.2, 0.8, 0.2, 1] }}
          className="font-heading text-5xl font-extrabold tracking-tight sm:text-7xl"
        >
          <span className="text-gradient">{title}</span>
        </motion.h1>
        <motion.p
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.15, duration: 0.6 }}
          className="text-muted-foreground mt-4 max-w-xl text-lg"
        >
          {subtitle}
        </motion.p>
        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1, y: [0, 6, 0] }}
          transition={{ delay: 0.6, y: { repeat: Infinity, duration: 2 } }}
          className="text-muted-foreground mt-10 text-xs font-medium tracking-widest uppercase"
        >
          ↓ {hint}
        </motion.p>
      </motion.div>
    </div>
  );
}
