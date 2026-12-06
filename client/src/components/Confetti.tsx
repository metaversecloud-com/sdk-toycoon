import { useState } from "react";

// From Lina (Topia). Drop <Confetti /> into any box with position: relative and it falls once when it appears.
const CONFETTI_COLORS = ["#f94144", "#f3722c", "#f8961e", "#f9c74f", "#90be6d", "#43aa8b", "#577590", "#a855f7"];

// 24 pieces, each with its own random spot, delay, speed, spin, size and drift, picked once when it appears
export const Confetti = () => {
  const [pieces] = useState(() =>
    Array.from({ length: 24 }, (_, i) => ({
      id: i,
      left: Math.random() * 100,
      delay: Math.random() * 0.6,
      duration: 1.2 + Math.random(),
      color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
      rotation: Math.random() * 360,
      size: 6 + Math.random() * 6,
      drift: (Math.random() - 0.5) * 60,
    })),
  );

  // Players who asked their device to reduce motion don't get falling confetti (.ai/accessibility.md, Motion)
  const [prefersReducedMotion] = useState(() => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
  if (prefersReducedMotion) return null;

  return (
    <>
      <style>{`
        @keyframes confetti-fall {
          0% { transform: translateY(-20px) translateX(0) rotate(0deg); opacity: 1; }
          100% { transform: translateY(200px) translateX(var(--drift)) rotate(720deg); opacity: 0; }
        }
      `}</style>
      <div className="absolute inset-0 pointer-events-none overflow-hidden" aria-hidden="true">
        {pieces.map((p) => (
          <div
            key={p.id}
            style={{
              position: "absolute",
              left: `${p.left}%`,
              top: 0,
              width: p.size,
              height: p.size * 0.6,
              backgroundColor: p.color,
              borderRadius: 1,
              transform: `rotate(${p.rotation}deg)`,
              animation: `confetti-fall ${p.duration}s ease-out ${p.delay}s forwards`,
              ["--drift" as string]: `${p.drift}px`,
            }}
          />
        ))}
      </div>
    </>
  );
};

export default Confetti;
