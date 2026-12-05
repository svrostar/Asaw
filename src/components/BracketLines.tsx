import { useCallback, useEffect, useState, type RefObject } from 'react';
import {
  getMatchWinner,
  PREV_STAGE,
  STAGE_PAIRINGS,
  type BracketData,
  type StageKey,
} from '../utils/bracketRules';

interface BracketLinesProps {
  bracketRef: RefObject<HTMLDivElement | null>;
  data: BracketData;
  zoom: number;
  liveSignature?: string;
}

interface PathsState {
  width: number;
  height: number;
  dim: string;
  active: string;
}

export function BracketLines({ bracketRef, data, zoom, liveSignature = '' }: BracketLinesProps) {
  const [paths, setPaths] = useState<PathsState>({
    width: 0,
    height: 0,
    dim: '',
    active: '',
  });

  const computeLines = useCallback(() => {
    const br = bracketRef.current;
    if (!br) return;

    const R = br.getBoundingClientRect();
    if (R.width <= 0 || R.height <= 0) return;

    let dim = '';
    let active = '';

    const pt = (el: Element | null, rightSide: boolean): [number, number] | null => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return [
        (rightSide ? r.right : r.left) - R.left,
        r.top + r.height / 2 - R.top,
      ];
    };

    const add = (a: Element | null, b: Element | null, isActive: boolean) => {
      const p1 = pt(a, true);
      const p2 = pt(b, false);
      if (!p1 || !p2) return;
      const [x1, y1] = p1;
      const [x2, y2] = p2;
      const mid = (x1 + x2) / 2;
      const d = `M${x1} ${y1}H${mid}V${y2}H${x2}`;
      if (isActive) active += d;
      else dim += d;
    };

    (['r6', 'sf', 'final'] as StageKey[]).forEach((k) => {
      const prevStage = PREV_STAGE[k];
      if (!prevStage) return;
      STAGE_PAIRINGS[k].forEach((pair, i) => {
        pair.forEach((j) => {
          const isLl = k === 'sf' && j === 3;
          if (isLl) return;
          const fromEl = br.querySelector(`#c-${prevStage}-${j}`);
          const targetCard = br.querySelector(`#c-${k}-${i}`);
          const toEl =
            k === 'sf' && targetCard
              ? targetCard.querySelectorAll('.team-row')[pair.indexOf(j)] ?? null
              : targetCard;
          const isActive = Boolean(getMatchWinner(data, prevStage, j));
          add(fromEl, toEl, isActive);
        });
      });
    });

    add(
      br.querySelector('#c-final-0'),
      br.querySelector('[data-testid="champion-card"]'),
      Boolean(data.champion)
    );

    const ll0 = br.querySelector('#c-ll-0');
    const ll1 = br.querySelector('#c-ll-1');
    const sf1 = br.querySelector('#c-sf-1');

    if (ll0 && ll1) {
      const ll1Row0 = ll1.querySelectorAll('.team-row')[0] ?? ll1;
      add(ll0, ll1Row0, Boolean(data.llWinners[0]));
    }

    if (ll1 && sf1) {
      const row2 = sf1.querySelectorAll('.team-row')[1];
      if (row2) {
        const r = ll1.getBoundingClientRect();
        const q = sf1.getBoundingClientRect();
        const rr = row2.getBoundingClientRect();
        const x1 = r.left - R.left + Math.min(34, r.width * 0.25);
        const y1 = r.top - R.top;
        const ymTop = y1 - 18;
        const x2 = q.right - R.left;
        const y2 = rr.top + rr.height / 2 - R.top;
        const xm = x2 + 20;
        const d = `M${x1} ${y1}V${ymTop}H${xm}V${y2}H${x2}`;
        if (data.llWinners[1]) active += d;
        else dim += d;
      }
    }

    setPaths({ width: R.width, height: R.height, dim, active });
  }, [bracketRef, data]);

  useEffect(() => {
    const raf = requestAnimationFrame(computeLines);
    const br = bracketRef.current;
    if (!br) return () => cancelAnimationFrame(raf);

    const observer = new ResizeObserver(() => {
      requestAnimationFrame(computeLines);
    });
    observer.observe(br);
    window.addEventListener('resize', computeLines);

    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
      window.removeEventListener('resize', computeLines);
    };
  }, [bracketRef, computeLines, zoom, liveSignature]);

  if (paths.width <= 0 || paths.height <= 0) return null;

  return (
    <svg
      className="bracket-lines"
      viewBox={`0 0 ${paths.width} ${paths.height}`}
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <path className="line-dim" d={paths.dim} />
      <path className="line-glow" d={paths.active} />
      <path className="line-active" d={paths.active} />
    </svg>
  );
}
