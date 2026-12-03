import { useEffect, useRef } from 'react';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  h: number;
  a: number;
  g?: boolean;
  rot?: number;
  vr?: number;
  life?: number;
}

export function CosmicBackground({ championSeed }: { championSeed: number | null }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const particlesRef = useRef<Particle[]>([]);
  const prevChampionRef = useRef<number | null | undefined>(undefined);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    let reducedMotion = mediaQuery.matches;
    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    const onResize = () => {
      if (!canvas) return;
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    };
    window.addEventListener('resize', onResize);

    const hues = [205, 265, 320, 45];
    if (!reducedMotion && particlesRef.current.length === 0) {
      for (let i = 0; i < 28; i++) {
        particlesRef.current.push({
          x: Math.random() * width,
          y: Math.random() * height,
          vx: (Math.random() - 0.5) * 0.3,
          vy: -(0.25 + Math.random() * 0.7),
          r: 1 + Math.random() * 2,
          h: hues[Math.floor(Math.random() * 4)],
          a: 0.2 + Math.random() * 0.6,
        });
      }
    }

    let rafId = 0;
    let lastDraw = 0;
    const tick = (now: number) => {
      if (reducedMotion || document.hidden) {
        rafId = 0;
        return;
      }
      rafId = requestAnimationFrame(tick);
      if (now - lastDraw < 48) return;
      lastDraw = now;

      ctx.clearRect(0, 0, width, height);
      particlesRef.current = particlesRef.current.filter((p) => {
        p.x += p.vx;
        p.y += p.vy;
        if (p.g) {
          p.vy += 0.16;
          p.rot = (p.rot || 0) + (p.vr || 0);
          p.life = (p.life || 0) - 1;
          if (p.life <= 0) return false;
          ctx.globalAlpha = Math.min(p.life / 40, 1);
        } else {
          if (p.y < -10) {
            p.y = height + 10;
            p.x = Math.random() * width;
          }
          ctx.globalAlpha = p.a * (0.6 + 0.4 * Math.sin(p.y / 30));
        }
        ctx.fillStyle = `hsl(${p.h} 90% 65%)`;
        if (p.g) {
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot || 0);
          ctx.fillRect(-4, -2, 8, 4);
          ctx.restore();
        } else {
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.fill();
        }
        return true;
      });
    };

    const syncLoop = () => {
      if (reducedMotion || document.hidden) {
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
        if (reducedMotion) {
          ctx.clearRect(0, 0, width, height);
        }
      } else if (!rafId) {
        rafId = requestAnimationFrame(tick);
      }
    };

    const onMotionChange = (e: MediaQueryListEvent) => {
      reducedMotion = e.matches;
      syncLoop();
    };
    const onVisibilityChange = () => syncLoop();

    mediaQuery.addEventListener('change', onMotionChange);
    document.addEventListener('visibilitychange', onVisibilityChange);
    syncLoop();

    return () => {
      window.removeEventListener('resize', onResize);
      mediaQuery.removeEventListener('change', onMotionChange);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, []);

  useEffect(() => {
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prevChampionRef.current === undefined) {
      prevChampionRef.current = championSeed;
      return;
    }
    if (!reducedMotion && championSeed && championSeed !== prevChampionRef.current) {
      const width = window.innerWidth;
      const height = window.innerHeight;
      for (let i = 0; i < 140; i++) {
        const angle = Math.random() * Math.PI * 2;
        const velocity = 3 + Math.random() * 7;
        particlesRef.current.push({
          g: true,
          x: width / 2,
          y: height * 0.4,
          vx: Math.cos(angle) * velocity,
          vy: Math.sin(angle) * velocity - 4,
          r: 2,
          rot: 0,
          vr: (Math.random() - 0.5) * 0.4,
          life: 90 + Math.random() * 60,
          h: Math.random() * 360,
          a: 1,
        });
      }
    }
    prevChampionRef.current = championSeed;
  }, [championSeed]);

  return (
    <>
      <div className="cosmic-bg" aria-hidden="true">
        <i className="cosmic-orb cosmic-orb-1" />
        <i className="cosmic-orb cosmic-orb-2" />
        <i className="cosmic-orb cosmic-orb-3" />
      </div>
      <canvas
        ref={canvasRef}
        data-testid="fx-canvas"
        aria-hidden="true"
        className="fixed inset-0 pointer-events-none"
      />
    </>
  );
}
