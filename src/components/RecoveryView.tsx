import { AlertTriangle, CheckCircle2, Info, OctagonX, Stethoscope } from 'lucide-react';
import type { RecoveryMessage, RecoveryResult } from '../data/types';
import { STATUS_TONE } from '../engine/recovery';
import { Ring, TONE_TEXT, cx } from './ui';

const ICON = {
  good: CheckCircle2,
  info: Info,
  caution: AlertTriangle,
  stop: OctagonX,
};
const MSG_TONE: Record<RecoveryMessage['tone'], string> = {
  good: 'text-accent',
  info: 'text-blue',
  caution: 'text-orange',
  stop: 'text-red',
};

export function ReadinessRing({ result, size = 76 }: { result: RecoveryResult; size?: number }) {
  const tone = STATUS_TONE[result.status];
  return (
    <Ring value={result.blocked ? 0.04 : result.score / 100} size={size} stroke={size > 70 ? 8 : 6} tone={tone} label={`Readiness guide ${result.score} of 100`}>
      <span className={cx('tabular font-semibold', size > 70 ? 'text-[22px]' : 'text-[16px]', TONE_TEXT[tone])}>{result.blocked ? '—' : result.score}</span>
    </Ring>
  );
}

export function RecoveryMessages({ result, limit }: { result: RecoveryResult; limit?: number }) {
  const list = limit ? result.messages.slice(0, limit) : result.messages;
  return (
    <ul className="space-y-2.5">
      {list.map((m, i) => {
        const Icon = ICON[m.tone];
        return (
          <li key={i} className="flex gap-2.5 text-[15px] leading-snug">
            <Icon className={cx('mt-0.5 size-[18px] shrink-0', MSG_TONE[m.tone])} aria-hidden />
            <span>{m.text}</span>
          </li>
        );
      })}
    </ul>
  );
}

export function MedicalNote({ show }: { show: boolean }) {
  if (!show) return null;
  return (
    <div className="flex gap-2.5 rounded-[16px] bg-orange-soft p-3 text-[14px] leading-snug">
      <Stethoscope className="mt-0.5 size-[18px] shrink-0 text-orange" aria-hidden />
      <span>
        <strong className="font-semibold">Consider a medical assessment.</strong> A doctor or physiotherapist can tell you what is going on and when it is safe to
        train again. If symptoms are severe or sudden, seek urgent care.
      </span>
    </div>
  );
}

export const DISCLAIMER =
  'The readiness guide helps you choose today’s training intensity. It is not a medical diagnosis and does not replace advice from a health professional.';
