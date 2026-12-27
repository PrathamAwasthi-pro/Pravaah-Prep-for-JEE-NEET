import type { Subject } from '../curriculum';

export interface ChapterNoteItem {
  label: string;
  value: string;
}

export interface ChapterNote {
  subject: Subject;
  topic: string;
  exam: 'JEE' | 'NEET' | 'UPSC' | 'Both';
  summary: string;
  keyPoints: string[];
  formulasOrFacts: ChapterNoteItem[];
  examTraps: string[];
  quickTip: string;
}
