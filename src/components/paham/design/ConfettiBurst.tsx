import { AnimatePresence, motion, useReducedMotion } from 'motion/react';

interface ConfettiBurstProps {
  active: boolean;
}

const PARTICLES = [
  { id: 1, x: -72, y: -58, rot: -120, color: '#FFC84A', shape: 'rounded-full w-2.5 h-2.5' },
  { id: 2, x: -46, y: -82, rot: 90, color: '#BFE6DC', shape: 'rounded-xs w-3 h-1.5' },
  { id: 3, x: -16, y: -92, rot: 140, color: '#9FD3F5', shape: 'rounded-full w-2 h-2' },
  { id: 4, x: 18, y: -88, rot: -85, color: '#B9B3F5', shape: 'rounded-xs w-2.5 h-2.5' },
  { id: 5, x: 52, y: -76, rot: 160, color: '#FFD3C2', shape: 'rounded-full w-2.5 h-2.5' },
  { id: 6, x: 76, y: -50, rot: -140, color: '#FFC84A', shape: 'rounded-xs w-3 h-1.5' },
  { id: 7, x: -62, y: -22, rot: 65, color: '#9FD3F5', shape: 'rounded-xs w-2 h-2' },
  { id: 8, x: 64, y: -18, rot: -95, color: '#BFE6DC', shape: 'rounded-full w-2.5 h-2.5' },
  { id: 9, x: -30, y: -64, rot: 180, color: '#FFD3C2', shape: 'rounded-xs w-2 h-2' },
  { id: 10, x: 34, y: -62, rot: -160, color: '#B9B3F5', shape: 'rounded-full w-2 h-2' },
];

/**
 * Confetti ringan (<= 1.4 detik) saat streak naik atau jawaban kuis benar.
 * Hanya menganimasikan transform & opacity, otomatis mati pada prefers-reduced-motion.
 */
export function ConfettiBurst({ active }: ConfettiBurstProps) {
  const prefersReduced = useReducedMotion();
  if (prefersReduced) return null;

  return (
    <AnimatePresence>
      {active && (
        <div
          className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-visible z-30"
          aria-hidden="true"
        >
          {PARTICLES.map((p, idx) => (
            <motion.span
              key={p.id}
              initial={{ opacity: 0, x: 0, y: 0, scale: 0.4, rotate: 0 }}
              animate={{
                opacity: [0, 1, 1, 0],
                x: [0, p.x * 0.85, p.x],
                y: [0, p.y, p.y + 38],
                scale: [0.5, 1.15, 0.9],
                rotate: p.rot,
              }}
              transition={{
                duration: 1.25,
                delay: idx * 0.02,
                ease: [0.22, 1, 0.36, 1],
              }}
              style={{ backgroundColor: p.color }}
              className={`absolute ${p.shape}`}
            />
          ))}
        </div>
      )}
    </AnimatePresence>
  );
}
