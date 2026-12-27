import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Bookmark,
  BookmarkCheck,
  CheckCircle2,
  Lightbulb,
  Loader2,
  Play,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import {
  getSubjectsForTrack,
  type ExamTrack,
  type ExamType,
  type Subject,
} from '../lib/curriculum';
import {
  addDaysToDateKey,
  loadNoteRevisions,
  REVISION_INTERVALS_DAYS,
  saveNoteRevisions,
  type NoteRevisionMap,
  type RevisionStage,
} from '../lib/prepExtensionsStore';
import { toLocalDateKey } from '../lib/curriculum';
import { makeChapterId } from '../lib/workspaceExtensions';
import { ALL_CHAPTER_NOTES, type ChapterNote } from '../lib/chapterNotes';
import type { FormulaSheet } from '../lib/types';

interface ChapterNotesViewProps {
  uid: string;
  examTrack: ExamTrack;
  initialTarget?: { subject: Subject; topic: string } | null;
  onConsumeTarget?: () => void;
  bookmarkedIds: string[];
  onToggleBookmark: (id: string, next: boolean) => Promise<void>;
  onPracticeTopic: (exam: ExamType, subject: Subject, topic: string) => void;
  onScheduleRevisionPlan?: (exam: ExamType, subject: Subject, topic: string) => Promise<void>;
}

type ExamFilter = 'All' | 'JEE' | 'NEET' | 'UPSC';

function makeNoteBookmarkId(subject: Subject, topic: string): string {
  return `note_${makeChapterId(subject, topic).slice(0, 110)}`;
}

function resolvePracticeExam(note: ChapterNote, examTrack: ExamTrack): ExamType {
  if (note.exam === 'JEE' || note.exam === 'NEET' || note.exam === 'UPSC') {
    return note.exam;
  }
  if (examTrack === 'NEET') return 'NEET';
  return 'JEE';
}

export function ChapterNotesView({
  uid,
  examTrack,
  initialTarget,
  onConsumeTarget,
  bookmarkedIds,
  onToggleBookmark,
  onPracticeTopic,
  onScheduleRevisionPlan,
}: ChapterNotesViewProps) {
  const [examFilter, setExamFilter] = useState<ExamFilter>(() =>
    examTrack === 'JEE' || examTrack === 'NEET' || examTrack === 'UPSC' ? examTrack : 'All',
  );
  const [subjectFilter, setSubjectFilter] = useState<'All' | Subject>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [bookmarkedOnly, setBookmarkedOnly] = useState(false);
  const [dueOnly, setDueOnly] = useState(false);
  const [revisions, setRevisions] = useState<NoteRevisionMap>(() => loadNoteRevisions(uid));
  const [schedulingPlan, setSchedulingPlan] = useState(false);
  const todayKey = toLocalDateKey();

  useEffect(() => {
    setRevisions(loadNoteRevisions(uid));
  }, [uid]);

  const [selectedKey, setSelectedKey] = useState<string>(() => {
    const firstForTrack =
      examTrack === 'Both'
        ? ALL_CHAPTER_NOTES[0]
        : ALL_CHAPTER_NOTES.find((n) => n.exam === examTrack || n.exam === 'Both') ?? ALL_CHAPTER_NOTES[0];
    return `${firstForTrack.subject}::${firstForTrack.topic}`;
  });

  const [mobileReaderOpen, setMobileReaderOpen] = useState(false);
  const [aiSheets, setAiSheets] = useState<Record<string, FormulaSheet>>({});
  const [aiLoadingKey, setAiLoadingKey] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);

  useEffect(() => {
    if (!initialTarget) return;
    const key = `${initialTarget.subject}::${initialTarget.topic}`;
    const found = ALL_CHAPTER_NOTES.find(
      (n) => n.subject === initialTarget.subject && n.topic === initialTarget.topic,
    );
    if (found) {
      setExamFilter('All');
      setSubjectFilter('All');
      setBookmarkedOnly(false);
      setSearchQuery('');
      setSelectedKey(key);
      setMobileReaderOpen(true);
    }
    onConsumeTarget?.();
  }, [initialTarget, onConsumeTarget]);

  const availableSubjects = useMemo<Subject[]>(() => {
    if (examFilter === 'All') {
      return Array.from(new Set(ALL_CHAPTER_NOTES.map((n) => n.subject)));
    }
    return getSubjectsForTrack(examFilter);
  }, [examFilter]);

  useEffect(() => {
    if (subjectFilter !== 'All' && !availableSubjects.includes(subjectFilter)) {
      setSubjectFilter('All');
    }
  }, [availableSubjects, subjectFilter]);

  const bookmarkSet = useMemo(() => new Set(bookmarkedIds), [bookmarkedIds]);

  const filteredNotes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return ALL_CHAPTER_NOTES.filter((note) => {
      if (examFilter !== 'All' && note.exam !== examFilter && note.exam !== 'Both') {
        return false;
      }
      if (subjectFilter !== 'All' && note.subject !== subjectFilter) {
        return false;
      }
      if (bookmarkedOnly && !bookmarkSet.has(makeNoteBookmarkId(note.subject, note.topic))) {
        return false;
      }
      if (dueOnly) {
        const rev = revisions[`${note.subject}::${note.topic}`];
        if (!rev || rev.nextReviewAt > todayKey) return false;
      }
      if (!q) return true;
      return (
        note.topic.toLowerCase().includes(q) ||
        note.subject.toLowerCase().includes(q) ||
        note.summary.toLowerCase().includes(q) ||
        note.keyPoints.some((p) => p.toLowerCase().includes(q)) ||
        note.formulasOrFacts.some(
          (item) => item.label.toLowerCase().includes(q) || item.value.toLowerCase().includes(q),
        )
      );
    });
  }, [examFilter, subjectFilter, searchQuery, bookmarkedOnly, dueOnly, revisions, todayKey, bookmarkSet]);

  const totalDueNotes = useMemo(
    () =>
      Object.values(revisions).filter((rev) => rev.nextReviewAt <= todayKey).length,
    [revisions, todayKey],
  );

  const handleMarkRevised = (note: ChapterNote) => {
    const key = `${note.subject}::${note.topic}`;
    const current = revisions[key];
    const nextStage = Math.min(4, (current ? current.stage + 1 : 0)) as RevisionStage;
    const interval = REVISION_INTERVALS_DAYS[nextStage];
    const updated: NoteRevisionMap = {
      ...revisions,
      [key]: {
        stage: nextStage,
        lastRevisedAt: todayKey,
        nextReviewAt: addDaysToDateKey(todayKey, interval),
      },
    };
    setRevisions(updated);
    saveNoteRevisions(uid, updated);
  };

  const groupedNotes = useMemo(() => {
    const map = new Map<Subject, ChapterNote[]>();
    for (const note of filteredNotes) {
      const existing = map.get(note.subject);
      if (existing) {
        existing.push(note);
      } else {
        map.set(note.subject, [note]);
      }
    }
    return Array.from(map.entries());
  }, [filteredNotes]);

  const selectedNote = useMemo(() => {
    const direct = filteredNotes.find((n) => `${n.subject}::${n.topic}` === selectedKey);
    if (direct) return direct;
    return filteredNotes[0] ?? null;
  }, [filteredNotes, selectedKey]);

  const selectedBookmarkId = selectedNote
    ? makeNoteBookmarkId(selectedNote.subject, selectedNote.topic)
    : null;
  const isSelectedBookmarked = selectedBookmarkId ? bookmarkSet.has(selectedBookmarkId) : false;

  const totalBookmarkedNotes = useMemo(
    () =>
      ALL_CHAPTER_NOTES.filter((n) => bookmarkSet.has(makeNoteBookmarkId(n.subject, n.topic)))
        .length,
    [bookmarkSet],
  );

  const handleSelectNote = (note: ChapterNote) => {
    setSelectedKey(`${note.subject}::${note.topic}`);
    setAiError(null);
    setMobileReaderOpen(true);
  };

  const handleDeepenWithAi = async (note: ChapterNote) => {
    const key = `${note.subject}::${note.topic}`;
    if (aiSheets[key] || aiLoadingKey === key) return;
    setAiLoadingKey(key);
    setAiError(null);
    try {
      const res = await fetch('/api/formulas/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          exam: resolvePracticeExam(note, examTrack),
          subject: note.subject,
          topic: note.topic,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not expand chapter notes.');
      if (data && Array.isArray(data.entries)) {
        setAiSheets((prev) => ({ ...prev, [key]: data as FormulaSheet }));
      }
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Unable to generate extra study sheet.');
    } finally {
      setAiLoadingKey(null);
    }
  };

  const currentAiSheet = selectedNote ? aiSheets[`${selectedNote.subject}::${selectedNote.topic}`] : null;

  return (
    <div className="space-y-4">
      {/* Header & Controls */}
      <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 sm:p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="font-display text-lg font-semibold text-[#0F172A]">
              All Chapter Notes
            </h2>
            <p className="text-sm text-[#64748B]">
              Concise revision notes, formulas, core facts, and common traps for every JEE, NEET, and UPSC chapter.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs font-medium">
            <span className="rounded-lg bg-[#EFF6FF] px-2.5 py-1.5 font-mono text-[#1D4ED8]">
              {ALL_CHAPTER_NOTES.length} chapters
            </span>
            <span className="rounded-lg bg-[#F1F5F9] px-2.5 py-1.5 font-mono text-[#334155]">
              {availableSubjects.length} subjects
            </span>
            <button
              type="button"
              onClick={() => setDueOnly((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 transition-colors cursor-pointer ${
                dueOnly
                  ? 'border-[#D97706] bg-[#FFFBEB] text-[#B45309]'
                  : 'border-[#E2E8F0] bg-white text-[#475569] hover:bg-[#F8FAFC]'
              }`}
            >
              Due ({totalDueNotes})
            </button>
            <button
              type="button"
              onClick={() => setBookmarkedOnly((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 transition-colors cursor-pointer ${
                bookmarkedOnly
                  ? 'border-[#1D4ED8] bg-[#EFF6FF] text-[#1D4ED8]'
                  : 'border-[#E2E8F0] bg-white text-[#475569] hover:bg-[#F8FAFC]'
              }`}
            >
              <Bookmark className="h-3.5 w-3.5" />
              Saved ({totalBookmarkedNotes})
            </button>
          </div>
        </div>

        <div className="mt-4 flex flex-col gap-3 md:flex-row md:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search chapter, formula, article, law, or concept..."
              className="w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] py-2 pl-9 pr-9 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#94A3B8] hover:text-[#475569] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(['All', 'JEE', 'NEET', 'UPSC'] as ExamFilter[]).map((ex) => (
              <button
                key={ex}
                type="button"
                onClick={() => setExamFilter(ex)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  examFilter === ex
                    ? 'bg-[#0F172A] text-white'
                    : 'bg-[#F1F5F9] text-[#475569] hover:bg-[#E2E8F0]'
                }`}
              >
                {ex}
              </button>
            ))}
          </div>

          <select
            value={subjectFilter}
            onChange={(e) => setSubjectFilter(e.target.value as 'All' | Subject)}
            aria-label="Filter by subject"
            className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs font-medium text-[#0F172A] focus:border-[#1D4ED8] focus:outline-none"
          >
            <option value="All">All subjects ({availableSubjects.length})</option>
            {availableSubjects.map((sub) => (
              <option key={sub} value={sub}>
                {sub}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Master-Detail Layout */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Chapter List */}
        <aside
          className={`lg:col-span-4 rounded-xl border border-[#E2E8F0] bg-white overflow-hidden flex flex-col max-h-[calc(100vh-14rem)] ${
            mobileReaderOpen ? 'hidden lg:flex' : 'flex'
          }`}
        >
          <div className="border-b border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2.5 flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-[#475569]">
              Chapters
            </span>
            <span className="font-mono text-xs text-[#64748B]">{filteredNotes.length} shown</span>
          </div>

          <div className="overflow-y-auto flex-1 divide-y divide-[#F1F5F9]">
            {groupedNotes.length === 0 ? (
              <div className="p-6 text-center text-sm text-[#64748B]">
                No chapters match your current filter.
              </div>
            ) : (
              groupedNotes.map(([subject, notes]) => (
                <div key={subject}>
                  <div className="sticky top-0 z-10 flex items-center justify-between bg-[#F8FAFC] px-4 py-1.5 border-y border-[#E2E8F0]">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-[#475569]">
                      {subject}
                    </span>
                    <span className="font-mono text-[11px] text-[#94A3B8]">{notes.length}</span>
                  </div>
                  <ul>
                    {notes.map((note) => {
                      const key = `${note.subject}::${note.topic}`;
                      const isActive =
                        selectedNote?.subject === note.subject &&
                        selectedNote?.topic === note.topic;
                      const isSaved = bookmarkSet.has(makeNoteBookmarkId(note.subject, note.topic));
                      return (
                        <li key={key}>
                          <button
                            type="button"
                            onClick={() => handleSelectNote(note)}
                            className={`w-full px-4 py-3 text-left transition-colors cursor-pointer flex items-start justify-between gap-2 border-l-2 ${
                              isActive
                                ? 'border-l-[#1D4ED8] bg-[#EFF6FF]/70'
                                : 'border-l-transparent hover:bg-[#F8FAFC]'
                            }`}
                          >
                            <div className="min-w-0">
                              <p
                                className={`text-sm leading-snug ${
                                  isActive
                                    ? 'font-semibold text-[#1D4ED8]'
                                    : 'font-medium text-[#0F172A]'
                                }`}
                              >
                                {note.topic}
                              </p>
                              <p className="mt-0.5 text-[11px] text-[#64748B]">
                                {note.exam === 'Both' ? 'JEE & NEET' : note.exam}
                              </p>
                            </div>
                            {isSaved && (
                              <BookmarkCheck className="h-4 w-4 shrink-0 text-[#1D4ED8] mt-0.5" />
                            )}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))
            )}
          </div>
        </aside>

        {/* Note Reader */}
        <section
          className={`lg:col-span-8 rounded-xl border border-[#E2E8F0] bg-white p-5 sm:p-6 ${
            mobileReaderOpen ? 'block' : 'hidden lg:block'
          }`}
        >
          {!selectedNote ? (
            <div className="flex flex-col items-center justify-center py-20 text-center text-[#64748B]">
              <BookOpen className="h-10 w-10 text-[#CBD5E1] mb-3" />
              <p className="text-sm font-medium text-[#334155]">Select a chapter to read its notes</p>
            </div>
          ) : (
            <div className="space-y-6">
              <button
                type="button"
                onClick={() => setMobileReaderOpen(false)}
                className="lg:hidden inline-flex items-center gap-1.5 text-xs font-medium text-[#1D4ED8] cursor-pointer"
              >
                ← Back to chapter list
              </button>

              {/* Title + Actions */}
              <div className="border-b border-[#E2E8F0] pb-4 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2 text-xs font-medium">
                    <span className="rounded bg-[#EFF6FF] px-2 py-0.5 text-[#1D4ED8]">
                      {selectedNote.subject}
                    </span>
                    <span className="rounded bg-[#F1F5F9] px-2 py-0.5 font-mono text-[#475569]">
                      {selectedNote.exam === 'Both' ? 'JEE / NEET' : selectedNote.exam}
                    </span>
                  </div>
                  <h3 className="font-display text-xl font-bold text-[#0F172A] leading-tight">
                    {selectedNote.topic}
                  </h3>
                  <p className="text-sm text-[#475569] leading-relaxed">{selectedNote.summary}</p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      if (!selectedBookmarkId) return;
                      void onToggleBookmark(selectedBookmarkId, !isSelectedBookmarked);
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors cursor-pointer ${
                      isSelectedBookmarked
                        ? 'border-[#1D4ED8] bg-[#EFF6FF] text-[#1D4ED8]'
                        : 'border-[#E2E8F0] bg-white text-[#334155] hover:bg-[#F8FAFC]'
                    }`}
                  >
                    {isSelectedBookmarked ? (
                      <>
                        <BookmarkCheck className="h-3.5 w-3.5" /> Saved
                      </>
                    ) : (
                      <>
                        <Bookmark className="h-3.5 w-3.5" /> Save
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => handleMarkRevised(selectedNote)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#BBF7D0] bg-[#F0FDF4] px-3 py-2 text-xs font-medium text-[#15803D] hover:bg-[#DCFCE7] cursor-pointer"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {revisions[`${selectedNote.subject}::${selectedNote.topic}`]
                      ? `Revised · Next ${revisions[`${selectedNote.subject}::${selectedNote.topic}`].nextReviewAt.slice(5)}`
                      : 'Mark Revised (1d)'}
                  </button>

                  {onScheduleRevisionPlan && (
                    <button
                      type="button"
                      disabled={schedulingPlan}
                      onClick={async () => {
                        setSchedulingPlan(true);
                        try {
                          await onScheduleRevisionPlan(
                            resolvePracticeExam(selectedNote, examTrack),
                            selectedNote.subject,
                            selectedNote.topic,
                          );
                          handleMarkRevised(selectedNote);
                        } finally {
                          setSchedulingPlan(false);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-medium text-[#334155] hover:bg-[#F8FAFC] cursor-pointer disabled:opacity-50"
                    >
                      1-3-7-21 Plan
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() =>
                      onPracticeTopic(
                        resolvePracticeExam(selectedNote, examTrack),
                        selectedNote.subject,
                        selectedNote.topic,
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D4ED8] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#1E40AF] transition-colors cursor-pointer"
                  >
                    <Play className="h-3.5 w-3.5" />
                    Practice Quiz
                  </button>
                </div>
              </div>

              {/* Core Key Concepts */}
              <div>
                <h4 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#334155] mb-3">
                  <CheckCircle2 className="h-4 w-4 text-[#1D4ED8]" />
                  Core Concepts & High-Yield Points
                </h4>
                <ul className="space-y-2.5">
                  {selectedNote.keyPoints.map((point, idx) => (
                    <li
                      key={idx}
                      className="flex items-start gap-2.5 text-sm leading-relaxed text-[#1E293B]"
                    >
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#1D4ED8]" />
                      <span>{point}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Formulas / Key Facts Grid */}
              <div>
                <h4 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#334155] mb-3">
                  <BookOpen className="h-4 w-4 text-[#0F766E]" />
                  {selectedNote.exam === 'UPSC'
                    ? 'Key Facts, Articles & Comparisons'
                    : 'Must-Know Formulas & Facts'}
                </h4>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {selectedNote.formulasOrFacts.map((item, idx) => (
                    <div
                      key={idx}
                      className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3"
                    >
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
                        {item.label}
                      </p>
                      <p className="mt-1 font-mono text-xs sm:text-[13px] font-medium text-[#0F172A] leading-relaxed break-words">
                        {item.value}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Exam Traps */}
              <div className="rounded-lg border border-[#FDE68A] bg-[#FFFBEB] p-4">
                <h4 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#92400E] mb-2">
                  <AlertTriangle className="h-4 w-4 text-[#D97706]" />
                  Common Exam Traps
                </h4>
                <ul className="space-y-1.5">
                  {selectedNote.examTraps.map((trap, idx) => (
                    <li key={idx} className="text-sm text-[#78350F] leading-relaxed">
                      • {trap}
                    </li>
                  ))}
                </ul>
              </div>

              {/* Quick Tip */}
              <div className="rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] p-4 flex items-start gap-2.5">
                <Lightbulb className="h-4 w-4 shrink-0 text-[#1D4ED8] mt-0.5" />
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#1E40AF]">
                    Quick Revision Tip
                  </p>
                  <p className="mt-0.5 text-sm text-[#1E3A8A] leading-relaxed">
                    {selectedNote.quickTip}
                  </p>
                </div>
              </div>

              {/* Optional Deeper Sheet via existing /api/formulas/generate */}
              <div className="border-t border-[#E2E8F0] pt-4">
                {!currentAiSheet ? (
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <p className="text-xs text-[#64748B]">
                      Need deeper derivations, extra facts, or worked edge cases for this chapter?
                    </p>
                    <button
                      type="button"
                      disabled={aiLoadingKey === `${selectedNote.subject}::${selectedNote.topic}`}
                      onClick={() => void handleDeepenWithAi(selectedNote)}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-medium text-[#0F172A] hover:bg-[#F8FAFC] disabled:opacity-60 cursor-pointer shrink-0"
                    >
                      {aiLoadingKey === `${selectedNote.subject}::${selectedNote.topic}` ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" /> Expanding...
                        </>
                      ) : (
                        <>
                          <Sparkles className="h-3.5 w-3.5 text-[#1D4ED8]" /> Deepen Chapter Sheet
                        </>
                      )}
                    </button>
                  </div>
                ) : (
                  <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-3">
                    <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#1D4ED8]">
                      <Sparkles className="h-3.5 w-3.5" />
                      Extended Revision Sheet
                    </div>
                    <p className="text-xs text-[#475569]">{currentAiSheet.summary}</p>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {currentAiSheet.entries.map((entry, i) => (
                        <div key={i} className="rounded border border-[#E2E8F0] bg-white p-2.5">
                          <p className="text-[11px] font-semibold text-[#475569]">{entry.label}</p>
                          <p className="mt-0.5 font-mono text-xs text-[#0F172A]">{entry.formula}</p>
                          {entry.note && (
                            <p className="mt-1 text-[11px] text-[#64748B]">{entry.note}</p>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                {aiError && <p className="mt-2 text-xs text-[#DC2626]">{aiError}</p>}
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
