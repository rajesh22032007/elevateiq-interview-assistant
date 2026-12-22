import { motion } from 'framer-motion';

export function WaveformVisualizer({ active }: { active: boolean }) {
  const bars = [0.35, 0.7, 0.95, 0.55, 0.85, 0.45, 0.9, 0.6, 0.4];

  return (
    <div
      aria-hidden="true"
      className="flex h-6 items-center gap-1 px-1"
    >
      {bars.map((peak, i) => (
        <motion.span
          key={i}
          className={`w-1 rounded-full ${active ? 'bg-rose-500' : 'bg-slate-300'}`}
          animate={
            active
              ? {
                  height: [`${Math.round(peak * 40)}%`, `${Math.round(peak * 100)}%`, '25%'],
                }
              : { height: '24%' }
          }
          transition={
            active
              ? {
                  duration: 0.75 + (i % 3) * 0.14,
                  repeat: Infinity,
                  repeatType: 'mirror',
                  ease: 'easeInOut',
                  delay: i * 0.05,
                }
              : { duration: 0.2 }
          }
        />
      ))}
    </div>
  );
}
