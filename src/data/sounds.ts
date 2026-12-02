import type { Tone } from '../components/ui';

export type SoundId = 'drift' | 'ocean' | 'rain' | 'brown' | 'theta';

export interface CalmSound {
  id: SoundId;
  name: string;
  tagline: string;
  about: string;
  tone: Tone;
  headphones?: boolean;
  /** suggested timer, minutes (0 = until you stop it) */
  defaultMinutes: number;
}

export const SOUNDS: CalmSound[] = [
  {
    id: 'drift',
    name: 'Slow Drift',
    tagline: 'For a racing, overthinking mind',
    about:
      'An original piece made live on your device, built on the recipe from the "Weightless" anxiety study: a soft pulse that starts at 60 beats a minute and gradually slows to 50, long warm chords, a low hum, gentle whooshes and chimes that never form a repeating tune — so there is nothing for your mind to follow or predict.',
    tone: 'purple',
    defaultMinutes: 10,
  },
  {
    id: 'ocean',
    name: 'Ocean Waves',
    tagline: 'Slow waves to breathe with',
    about: 'Waves that roll in and out every 6 to 12 seconds — about the pace of slow, calm breathing. Let your breath ride them.',
    tone: 'blue',
    defaultMinutes: 20,
  },
  {
    id: 'rain',
    name: 'Soft Rain',
    tagline: 'A gentle blanket of sound',
    about: 'Steady rain with a faint, distant rumble. It covers distracting noises and gives a busy mind something neutral to rest on.',
    tone: 'teal',
    defaultMinutes: 30,
  },
  {
    id: 'brown',
    name: 'Brown Noise',
    tagline: 'Deep, steady — quiets mental chatter',
    about: 'A deep, even rumble, like a distant waterfall. Many people with busy or racing thoughts find it easier to settle and focus with it in the background.',
    tone: 'orange',
    defaultMinutes: 30,
  },
  {
    id: 'theta',
    name: 'Deep Rest',
    tagline: 'Binaural tones · use headphones',
    about:
      'Each ear hears a slightly different tone (196 Hz and 202 Hz). Your brain perceives a slow 6-per-second "beat" between them — in the theta range linked with deep relaxation — over a soft drone. Works only with headphones.',
    tone: 'pink',
    headphones: true,
    defaultMinutes: 15,
  },
];

export function getSound(id: string | undefined): CalmSound | undefined {
  return SOUNDS.find((s) => s.id === id);
}

/** Plain-language background shown in the "The science" sheet. */
export const SCIENCE: { title: string; text: string }[] = [
  {
    title: 'The "Weightless" study',
    text: 'In 2011 a UK research company, Mindlab International, gave people difficult puzzles to make them stressed while they listened to different pieces of music, and measured their heart rate, breathing and other stress signs. One track, "Weightless", written for the test with sound therapists, was linked with the biggest drop — they reported up to 65% less anxiety.',
  },
  {
    title: 'Why it seemed to work',
    text: 'Its recipe: a rhythm that starts near 60 beats per minute and slowly falls to about 50, so heart rate and breathing tend to slow down with it; long, sustained notes; no repeating melody, so the brain stops trying to predict what comes next; and low humming bass with soft "whoosh" sounds. Slow Drift uses the same ideas, created freshly on your phone every time.',
  },
  {
    title: 'Honest note',
    text: 'That study was small and was not published in a scientific journal, and no sound works for everyone. Research on calming music, nature sounds and binaural beats shows modest effects that vary from person to person. Sound works best together with slow breathing — follow the circle on the screen.',
  },
  {
    title: 'Listen safely',
    text: 'Keep the volume low and comfortable. Do not use these sounds while driving or doing anything that needs your full attention. If you have epilepsy, check with your doctor before using binaural tones.',
  },
];
