import type { ExamTrack, Subject } from './curriculum';

export type RevisionStage = 0 | 1 | 2 | 3 | 4;
// Stages represent next interval in days: 1 -> 3 -> 7 -> 21 -> Mastered (21d cycle)
export const REVISION_INTERVALS_DAYS = [1, 3, 7, 21, 21] as const;

export interface NoteRevisionState {
  stage: RevisionStage;
  lastRevisedAt: string; // YYYY-MM-DD
  nextReviewAt: string; // YYYY-MM-DD
}

export type NoteRevisionMap = Record<string, NoteRevisionState>;

export function addDaysToDateKey(dateKey: string, days: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, (d || 1) + days);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

export function loadNoteRevisions(uid: string): NoteRevisionMap {
  try {
    const raw = localStorage.getItem(`pravaah_note_revisions_${uid}`);
    return raw ? (JSON.parse(raw) as NoteRevisionMap) : {};
  } catch {
    return {};
  }
}

export function saveNoteRevisions(uid: string, map: NoteRevisionMap): void {
  try {
    localStorage.setItem(`pravaah_note_revisions_${uid}`, JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
}

export function getDueNoteRevisions(
  uid: string,
  todayKey: string
): Array<{ noteId: string; stage: RevisionStage; nextReviewAt: string }> {
  const map = loadNoteRevisions(uid);
  return Object.entries(map)
    .filter(([, state]) => state && state.nextReviewAt && state.nextReviewAt <= todayKey)
    .map(([noteId, state]) => ({
      noteId,
      stage: state.stage,
      nextReviewAt: state.nextReviewAt,
    }));
}

export function markNoteRevised(uid: string, noteId: string, todayKey: string): NoteRevisionState {
  const map = loadNoteRevisions(uid);
  const current = map[noteId];
  const nextStage = (current ? Math.min(4, current.stage + 1) : 1) as RevisionStage;
  const interval = REVISION_INTERVALS_DAYS[nextStage];
  const nextState: NoteRevisionState = {
    stage: nextStage,
    lastRevisedAt: todayKey,
    nextReviewAt: addDaysToDateKey(todayKey, interval),
  };
  map[noteId] = nextState;
  saveNoteRevisions(uid, map);
  return nextState;
}

export interface MainsSavedEvaluation {
  id: string;
  createdAt: string;
  paper: 'GS-I' | 'GS-II' | 'GS-III' | 'GS-IV' | 'Essay';
  wordLimit: 150 | 250;
  question: string;
  wordCount: number;
  totalScore: number;
  maxMarks: number;
}

export function loadMainsHistory(uid: string): MainsSavedEvaluation[] {
  try {
    const raw = localStorage.getItem(`pravaah_mains_history_${uid}`);
    return raw ? (JSON.parse(raw) as MainsSavedEvaluation[]) : [];
  } catch {
    return [];
  }
}

export function saveMainsHistory(uid: string, list: MainsSavedEvaluation[]): void {
  try {
    localStorage.setItem(`pravaah_mains_history_${uid}`, JSON.stringify(list.slice(0, 20)));
  } catch {
    // ignore
  }
}

export interface DailyDigestData {
  dateKey: string;
  headline: string;
  briefs: Array<{
    title: string;
    gsPaper: 'GS-I' | 'GS-II' | 'GS-III' | 'GS-IV';
    subject: Subject;
    topic: string;
    summary: string;
    prelimsFacts: string[];
    mainsAngle: string;
  }>;
  quiz: Array<{
    question: string;
    options: string[];
    correctIndex: number;
    explanation: string;
  }>;
}

export function loadCachedDigest(dateKey: string): DailyDigestData | null {
  try {
    const raw = localStorage.getItem(`pravaah_ca_digest_${dateKey}`);
    return raw ? (JSON.parse(raw) as DailyDigestData) : null;
  } catch {
    return null;
  }
}

export function saveCachedDigest(data: DailyDigestData): void {
  try {
    localStorage.setItem(`pravaah_ca_digest_${data.dateKey}`, JSON.stringify(data));
  } catch {
    // ignore
  }
}

export function loadCustomExamDate(uid: string): string {
  try {
    return localStorage.getItem(`pravaah_exam_date_${uid}`) || '';
  } catch {
    return '';
  }
}

export function saveCustomExamDate(uid: string, dateKey: string): void {
  try {
    if (!dateKey) localStorage.removeItem(`pravaah_exam_date_${uid}`);
    else localStorage.setItem(`pravaah_exam_date_${uid}`, dateKey);
  } catch {
    // ignore
  }
}

export interface PinnedEquation {
  id: string;
  sheetId: string;
  subject: Subject;
  topic: string;
  exam: ExamTrack;
  label: string;
  formula: string;
  note: string;
  pinnedAt: number;
}

export function makePinnedEquationId(sheetId: string, label: string, formula: string): string {
  return `${sheetId}::${label.trim().toLowerCase()}::${formula.trim().slice(0, 48)}`;
}

export function loadPinnedEquations(uid: string): PinnedEquation[] {
  try {
    const raw = localStorage.getItem(`pravaah_pinned_equations_${uid}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as PinnedEquation[]) : [];
  } catch {
    return [];
  }
}

export function savePinnedEquations(uid: string, items: PinnedEquation[]): void {
  try {
    localStorage.setItem(`pravaah_pinned_equations_${uid}`, JSON.stringify(items.slice(0, 120)));
  } catch {
    // ignore storage quota errors
  }
}

