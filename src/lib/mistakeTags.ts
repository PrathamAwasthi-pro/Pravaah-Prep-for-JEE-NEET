import type { ErrorTag } from './types';

export const ERROR_TAGS: ErrorTag[] = [
  'Conceptual gap',
  'Silly calculation',
  'Misread question',
  'Time pressure',
  'Guess',
];

export const ERROR_TAG_COLORS: Record<ErrorTag, string> = {
  'Conceptual gap': '#B91C1C',
  'Silly calculation': '#B45309',
  'Misread question': '#7C3AED',
  'Time pressure': '#1D4ED8',
  Guess: '#64748B',
};

const STORAGE_PREFIX = 'pravaah_mistake_tags_';

export function loadMistakeTags(uid: string): Record<string, ErrorTag> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(`${STORAGE_PREFIX}${uid}`);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, string>;
    const clean: Record<string, ErrorTag> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (ERROR_TAGS.includes(v as ErrorTag)) {
        clean[k] = v as ErrorTag;
      }
    }
    return clean;
  } catch {
    return {};
  }
}

export function saveMistakeTags(uid: string, map: Record<string, ErrorTag>): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(`${STORAGE_PREFIX}${uid}`, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}
