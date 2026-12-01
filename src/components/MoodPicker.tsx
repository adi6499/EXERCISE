import { Annoyed, Frown, Laugh, Meh, Smile } from 'lucide-react';
import { MOODS } from '../data/mind';
import type { MoodValue } from '../data/types';
import { TONE_VAR, cx } from './ui';

const ICONS = { 1: Frown, 2: Annoyed, 3: Meh, 4: Smile, 5: Laugh } as const;

/** Five-point "how do you feel" picker: very unpleasant → very pleasant. */
export function MoodPicker({ value, onChange, size = 'md', label = 'How do you feel?' }: { value?: MoodValue; onChange: (v: MoodValue) => void; size?: 'sm' | 'md'; label?: string }) {
  const big = size === 'md';
  return (
    <div>
      <div role="radiogroup" aria-label={label} className="flex justify-between gap-1.5">
        {MOODS.map((m) => {
          const Icon = ICONS[m.value];
          const on = value === m.value;
          return (
            <button
              key={m.value}
              type="button"
              role="radio"
              aria-checked={on}
              aria-label={m.label}
              title={m.label}
              onClick={() => onChange(m.value)}
              className={cx('press grid flex-1 place-items-center rounded-full transition-[background-color,transform] duration-300', big ? 'aspect-square max-w-[60px]' : 'aspect-square max-w-[44px]')}
              style={{
                background: on ? TONE_VAR[m.tone] : `color-mix(in srgb, ${TONE_VAR[m.tone]} 16%, transparent)`,
                color: on ? '#fff' : TONE_VAR[m.tone],
                transform: on ? 'scale(1.08)' : undefined,
              }}
            >
              <Icon className={big ? 'size-7' : 'size-5'} strokeWidth={2.2} />
            </button>
          );
        })}
      </div>
      <p className="t-foot mt-2 h-[18px] text-center font-medium text-ink2" aria-live="polite">
        {value ? MOODS.find((m) => m.value === value)?.label : ''}
      </p>
    </div>
  );
}

export function moodLabel(v?: MoodValue): string {
  return MOODS.find((m) => m.value === v)?.label ?? '';
}
