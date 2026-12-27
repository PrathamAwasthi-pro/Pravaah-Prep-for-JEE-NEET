import type { Subject } from '../curriculum';
import { PHYSICS_NOTES } from './physics';
import { CHEMISTRY_NOTES } from './chemistry';
import { MATHEMATICS_NOTES } from './mathematics';
import { BIOLOGY_NOTES } from './biology';
import { UPSC_POLITY_HISTORY_NOTES } from './upscPolityHistory';
import { UPSC_GEO_ECO_ENV_NOTES } from './upscGeoEcoEnv';
import { UPSC_SCI_ETHICS_CSAT_CA_NOTES } from './upscSciEthicsCsatCa';
import type { ChapterNote } from './types';

export type { ChapterNote, ChapterNoteItem } from './types';

export const ALL_CHAPTER_NOTES: ChapterNote[] = [
  ...PHYSICS_NOTES,
  ...CHEMISTRY_NOTES,
  ...MATHEMATICS_NOTES,
  ...BIOLOGY_NOTES,
  ...UPSC_POLITY_HISTORY_NOTES,
  ...UPSC_GEO_ECO_ENV_NOTES,
  ...UPSC_SCI_ETHICS_CSAT_CA_NOTES,
];

const NOTE_LOOKUP = new Map<string, ChapterNote>(
  ALL_CHAPTER_NOTES.map((note) => [`${note.subject}::${note.topic}`, note]),
);

export function getChapterNote(subject: Subject, topic: string): ChapterNote | undefined {
  return NOTE_LOOKUP.get(`${subject}::${topic}`);
}

export function getChapterNotesForSubject(subject: Subject): ChapterNote[] {
  return ALL_CHAPTER_NOTES.filter((note) => note.subject === subject);
}
