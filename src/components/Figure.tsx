import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import { GROUND, getPose, sample, type Pose, type Skeleton, type V } from '../data/poses';
import type { Equipment, PoseKey } from '../data/types';
import { useReducedMotion } from '../hooks/app';
import { cx } from './ui';

/* ------------------------------------------------------------------
 * Animated stick-figure demonstration, drawn in SVG from local pose data.
 * Animates with requestAnimationFrame and writes SVG attributes directly
 * (no React re-render per frame), pauses when off-screen, respects
 * "reduce motion", and falls back to a still pose if anything fails.
 * ------------------------------------------------------------------ */

const p = (v: V) => `${v[0].toFixed(1)} ${v[1].toFixed(1)}`;

function paths(s: Skeleton) {
  const armN = `M${p(s.shoulderN)}L${p(s.elbowN)}L${p(s.handN)}`;
  const armF = `M${p(s.shoulderF)}L${p(s.elbowF)}L${p(s.handF)}`;
  const legN = `M${p(s.hipN)}L${p(s.kneeN)}L${p(s.ankleN)}L${p(s.toeN)}`;
  const legF = `M${p(s.hipF)}L${p(s.kneeF)}L${p(s.ankleF)}L${p(s.toeF)}`;
  const torso =
    s.view === 'front'
      ? `M${p(s.hipN)}L${p(s.hipF)}M${p(s.hip)}L${p(s.neck)}M${p(s.shoulderN)}L${p(s.shoulderF)}`
      : `M${p(s.hip)}L${p(s.neck)}`;
  const rope =
    s.rope != null ? `M${p(s.handN)}Q${(((s.handN[0] + s.handF[0]) / 2)).toFixed(1)} ${s.rope.toFixed(1)} ${p(s.handF)}` : '';
  return { far: `${legF}${armF}`, near: `${legN}${armN}`, torso, rope };
}

function dumbbell(at: V, from: V) {
  // short bar perpendicular to the forearm
  const dx = at[0] - from[0];
  const dy = at[1] - from[1];
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  return `M${(at[0] + nx * 7).toFixed(1)} ${(at[1] + ny * 7).toFixed(1)}L${(at[0] - nx * 7).toFixed(1)} ${(at[1] - ny * 7).toFixed(1)}`;
}

interface Props {
  pose: PoseKey;
  equipment?: Equipment[];
  /** animate (true for detail / live views, false for thumbnails) */
  animate?: boolean;
  /** seconds for one rep — slows the loop to the real tempo */
  tempo?: number;
  className?: string;
  label?: string;
  showControl?: boolean;
}

function FigureImpl({ pose: key, equipment = [], animate = false, tempo, className, label, showControl }: Props) {
  const pose: Pose = getPose(key);
  const reduced = useReducedMotion();
  const [playing, setPlaying] = useState(true);
  const svgRef = useRef<SVGSVGElement>(null);
  const refs = {
    far: useRef<SVGPathElement>(null),
    near: useRef<SVGPathElement>(null),
    torso: useRef<SVGPathElement>(null),
    head: useRef<SVGCircleElement>(null),
    rope: useRef<SVGPathElement>(null),
    dbN: useRef<SVGPathElement>(null),
    dbF: useRef<SVGPathElement>(null),
    kb: useRef<SVGGElement>(null),
  };
  const hasDb = equipment.includes('dumbbells') && !['plank', 'pushup', 'glute-bridge', 'side-plank', 'wall-sit', 'step-up', 'lunge'].includes(key);
  const hasKb = equipment.includes('kettlebell');
  const hasBand = equipment.includes('resistance-band') && !hasDb;

  // still frame used for first paint, thumbnails and reduced motion
  const still = useMemo(() => {
    try {
      return sample(pose, pose.hold ? 0 : 0.5 / pose.frames.length);
    } catch {
      return null;
    }
  }, [pose]);

  const run = animate && playing && !reduced;

  useEffect(() => {
    if (!run || !svgRef.current) return;
    let raf = 0;
    let visible = true;
    let start = performance.now();
    let pausedAt = 0;
    const dur = Math.max(600, tempo ? Math.max(pose.dur, tempo * 1000) : pose.dur);

    const draw = (s: Skeleton) => {
      const d = paths(s);
      refs.far.current?.setAttribute('d', d.far);
      refs.near.current?.setAttribute('d', d.near);
      refs.torso.current?.setAttribute('d', d.torso);
      refs.head.current?.setAttribute('cx', s.head[0].toFixed(1));
      refs.head.current?.setAttribute('cy', s.head[1].toFixed(1));
      if (d.rope) refs.rope.current?.setAttribute('d', d.rope);
      refs.dbN.current?.setAttribute('d', dumbbell(s.handN, s.elbowN));
      refs.dbF.current?.setAttribute('d', dumbbell(s.handF, s.elbowF));
      if (refs.kb.current) {
        const mx = (s.handN[0] + s.handF[0]) / 2;
        const my = (s.handN[1] + s.handF[1]) / 2;
        refs.kb.current.setAttribute('transform', `translate(${mx.toFixed(1)} ${my.toFixed(1)})`);
      }
    };

    const tick = (now: number) => {
      if (visible) {
        try {
          draw(sample(pose, ((now - start) % dur) / dur));
        } catch {
          return; // keep the still pose if anything goes wrong
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    let io: IntersectionObserver | null = null;
    try {
      io = new IntersectionObserver(([entry]) => {
        const v = entry.isIntersecting;
        if (!v && visible) pausedAt = performance.now();
        if (v && !visible) start += performance.now() - pausedAt;
        visible = v;
      });
      io.observe(svgRef.current);
    } catch {
      /* old browsers: keep animating */
    }
    const onVis = () => {
      if (document.hidden) {
        pausedAt = performance.now();
        visible = false;
      } else {
        start += performance.now() - pausedAt;
        visible = true;
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      cancelAnimationFrame(raf);
      io?.disconnect();
      document.removeEventListener('visibilitychange', onVis);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run, pose, tempo]);

  if (!still) {
    return <div className={cx('grid place-items-center text-ink3', className)}>—</div>;
  }
  const d = paths(still);
  const strokeNear = 'var(--fig)';
  const strokeFar = pose.view === 'front' ? 'var(--fig)' : 'var(--fig-far)';

  return (
    <div className={cx('relative', className)}>
      <svg ref={svgRef} viewBox="0 0 200 200" className="size-full" role="img" aria-label={label ?? 'Exercise demonstration'}>
        {/* floor */}
        <line x1="14" x2="186" y1={GROUND} y2={GROUND} stroke="var(--line)" strokeWidth="2" strokeLinecap="round" />
        {pose.props?.map((pr, i) => {
          switch (pr.type) {
            case 'box':
              return <rect key={i} x={pr.x} y={pr.y} width={pr.w} height={pr.h} rx="5" fill="var(--card-3)" />;
            case 'chair':
              return (
                <g key={i} stroke="var(--card-3)" strokeWidth="5" strokeLinecap="round" fill="none">
                  <path d={`M${pr.x} ${pr.y}H${pr.x + pr.w}M${pr.x + 3} ${pr.y}V${GROUND - 2}M${pr.x + pr.w - 3} ${pr.y}V${GROUND - 2}M${pr.x} ${pr.y}V${pr.y - 46}`} />
                </g>
              );
            case 'wall':
              return <rect key={i} x={pr.x - 8} y="34" width="8" height={GROUND - 34} rx="2" fill="var(--card-3)" />;
            case 'bar':
              return <line key={i} x1={pr.x1} x2={pr.x2} y1={pr.y} y2={pr.y} stroke="var(--ink-3)" strokeWidth="5" strokeLinecap="round" />;
            case 'rope':
              return <path key={i} ref={refs.rope} d={d.rope} fill="none" stroke="var(--accent)" strokeWidth="2.5" strokeLinecap="round" />;
            default:
              return null;
          }
        })}
        <g fill="none" strokeLinecap="round" strokeLinejoin="round">
          <path ref={refs.far} d={d.far} stroke={strokeFar} strokeWidth="8" />
          <path ref={refs.torso} d={d.torso} stroke={strokeNear} strokeWidth="11" />
          <path ref={refs.near} d={d.near} stroke={strokeNear} strokeWidth="8.5" />
          {hasDb && (
            <>
              <path ref={refs.dbF} d={dumbbell(still.handF, still.elbowF)} stroke="var(--accent)" strokeWidth="6" opacity={pose.view === 'front' ? 1 : 0.55} />
              <path ref={refs.dbN} d={dumbbell(still.handN, still.elbowN)} stroke="var(--accent)" strokeWidth="6" />
            </>
          )}
          {hasBand && (
            <path ref={refs.dbN} d={dumbbell(still.handN, still.elbowN)} stroke="var(--orange)" strokeWidth="4" />
          )}
        </g>
        {hasKb && (
          <g ref={refs.kb} transform={`translate(${((still.handN[0] + still.handF[0]) / 2).toFixed(1)} ${((still.handN[1] + still.handF[1]) / 2).toFixed(1)})`}>
            <circle cx="0" cy="9" r="7.5" fill="var(--accent)" />
            <path d="M-4 3V-1H4V3" fill="none" stroke="var(--accent)" strokeWidth="2.5" />
          </g>
        )}
        <circle ref={refs.head} cx={still.head[0]} cy={still.head[1]} r="9.5" fill={strokeNear} />
      </svg>
      {showControl && animate && !reduced && (
        <button
          type="button"
          onClick={() => setPlaying((v) => !v)}
          className="press absolute bottom-2 right-2 grid size-9 place-items-center rounded-full bg-card2/90 text-ink2"
          aria-label={playing ? 'Pause demonstration' : 'Play demonstration'}
        >
          {playing ? <Pause className="size-4" /> : <Play className="size-4" />}
        </button>
      )}
    </div>
  );
}

export const Figure = memo(FigureImpl);
