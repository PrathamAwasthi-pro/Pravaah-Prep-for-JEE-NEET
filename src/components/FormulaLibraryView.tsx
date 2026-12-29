import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Bookmark,
  BookmarkCheck,
  Loader2,
  Pin,
  Sparkles,
} from 'lucide-react';
import {
  ALL_SUBJECTS,
  getDefaultExamForTrack,
  SUBJECTS_BY_EXAM,
  SUBJECT_COLORS,
  TOPICS_BY_SUBJECT,
  type ExamTrack,
  type ExamType,
  type Subject,
} from '../lib/curriculum';
import { CURATED_FORMULA_SHEETS } from '../lib/formulaLibrary';
import {
  loadPinnedEquations,
  makePinnedEquationId,
  savePinnedEquations,
  type PinnedEquation,
} from '../lib/prepExtensionsStore';
import type { FormulaSheet } from '../lib/types';
import { FormulaBookmarkDrawer } from './FormulaBookmarkDrawer';

interface FormulaLibraryViewProps {
  uid?: string;
  examTrack: ExamTrack;
  bookmarkedIds: string[];
  onToggleBookmark: (sheetId: string, nextBookmarked: boolean) => Promise<void>;
}

export function FormulaLibraryView({
  uid = 'local',
  examTrack,
  bookmarkedIds,
  onToggleBookmark,
}: FormulaLibraryViewProps) {
  const [subjectFilter, setSubjectFilter] = useState<'All' | Subject>('All');
  const [bookmarkedOnly, setBookmarkedOnly] = useState(false);
  const [generatedSheets, setGeneratedSheets] = useState<FormulaSheet[]>([]);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [highlightedSheetId, setHighlightedSheetId] = useState<string | null>(null);
  const [pinnedEquations, setPinnedEquations] = useState<PinnedEquation[]>(() =>
    loadPinnedEquations(uid)
  );
  const sheetRefs = useRef<Record<string, HTMLElement | null>>({});

  useEffect(() => {
    setPinnedEquations(loadPinnedEquations(uid));
  }, [uid]);

  const pinnedIdSet = useMemo(
    () => new Set(pinnedEquations.map((eq) => eq.id)),
    [pinnedEquations]
  );

  const defaultExam = getDefaultExamForTrack(examTrack);
  const [genExam, setGenExam] = useState<ExamType>(defaultExam);
  const genSubjectOptions = useMemo(() => SUBJECTS_BY_EXAM[genExam], [genExam]);
  const [genSubject, setGenSubject] = useState<Subject>(SUBJECTS_BY_EXAM[defaultExam][0]);
  const [genTopic, setGenTopic] = useState<string>(TOPICS_BY_SUBJECT[SUBJECTS_BY_EXAM[defaultExam][0]][0]);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const allSheets = useMemo(
    () => [...generatedSheets, ...CURATED_FORMULA_SHEETS],
    [generatedSheets]
  );

  const bookmarkedSheets = useMemo(
    () => allSheets.filter((s) => bookmarkedIds.includes(s.id)),
    [allSheets, bookmarkedIds]
  );

  const filtered = useMemo(() => {
    return allSheets.filter((s) => {
      if (subjectFilter !== 'All' && s.subject !== subjectFilter) return false;
      if (bookmarkedOnly && !bookmarkedIds.includes(s.id)) return false;
      return true;
    });
  }, [allSheets, subjectFilter, bookmarkedOnly, bookmarkedIds]);

  const updatePinned = (next: PinnedEquation[]) => {
    setPinnedEquations(next);
    savePinnedEquations(uid, next);
  };

  const handleTogglePinEquation = (
    sheet: FormulaSheet,
    entry: { label: string; formula: string; note: string }
  ) => {
    const id = makePinnedEquationId(sheet.id, entry.label, entry.formula);
    if (pinnedIdSet.has(id)) {
      updatePinned(pinnedEquations.filter((item) => item.id !== id));
    } else {
      const nextItem: PinnedEquation = {
        id,
        sheetId: sheet.id,
        subject: sheet.subject,
        topic: sheet.topic,
        exam: sheet.exam,
        label: entry.label,
        formula: entry.formula,
        note: entry.note,
        pinnedAt: Date.now(),
      };
      updatePinned([nextItem, ...pinnedEquations]);
    }
  };

  const handleUnpinEquation = (id: string) => {
    updatePinned(pinnedEquations.filter((item) => item.id !== id));
  };

  const handleClearAllEquations = () => {
    updatePinned([]);
  };

  const handleJumpToSheet = (sheetId: string) => {
    setDrawerOpen(false);
    setSubjectFilter('All');
    setBookmarkedOnly(false);
    setHighlightedSheetId(sheetId);
    window.setTimeout(() => {
      const el = sheetRefs.current[sheetId];
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 60);
    window.setTimeout(() => {
      setHighlightedSheetId((prev) => (prev === sheetId ? null : prev));
    }, 2200);
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setGenerating(true);
    setError(null);
    try {
      const res = await fetch('/api/formulas/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ exam: genExam, subject: genSubject, topic: genTopic }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not generate formula sheet.');
      }
      const sheet = data as FormulaSheet;
      setGeneratedSheets((prev) => [sheet, ...prev.filter((item) => item.id !== sheet.id)]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate revision sheet.');
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="space-y-6 pb-16">
      <form
        onSubmit={handleGenerate}
        className="border border-[#E2E8F0] bg-white rounded-lg p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-semibold text-[#0F172A]">
              Generate rapid-revision sheet
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              Pull concise formulas, Articles, timelines, and exam exceptions for any JEE, NEET, or UPSC chapter.
            </p>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-[120px_170px_1fr_auto]">
          <select
            value={genExam}
            onChange={(e) => {
              const nextExam = e.target.value as ExamType;
              setGenExam(nextExam);
              const allowed = SUBJECTS_BY_EXAM[nextExam];
              if (!allowed.includes(genSubject)) {
                setGenSubject(allowed[0]);
                setGenTopic(TOPICS_BY_SUBJECT[allowed[0]][0]);
              }
            }}
            className="rounded-md border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#0F172A]"
          >
            <option value="JEE">JEE</option>
            <option value="NEET">NEET</option>
            <option value="UPSC">UPSC</option>
          </select>
          <select
            value={genSubject}
            onChange={(e) => {
              const s = e.target.value as Subject;
              setGenSubject(s);
              setGenTopic(TOPICS_BY_SUBJECT[s][0]);
            }}
            className="rounded-md border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#0F172A]"
          >
            {genSubjectOptions.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <select
            value={genTopic}
            onChange={(e) => setGenTopic(e.target.value)}
            className="rounded-md border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#0F172A]"
          >
            {TOPICS_BY_SUBJECT[genSubject].map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
          <button
            type="submit"
            disabled={generating}
            className="inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 rounded-md bg-[#1D4ED8] px-4 py-2 text-sm font-medium text-white hover:bg-[#1E40AF] disabled:opacity-60"
          >
            {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            {generating ? 'Building...' : 'Generate sheet'}
          </button>
        </div>

        {error && (
          <div className="flex items-start gap-2 rounded-md border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs text-[#991B1B]">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}
      </form>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <select
            value={subjectFilter}
            onChange={(e) => setSubjectFilter(e.target.value as 'All' | Subject)}
            className="rounded-md border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-medium text-[#0F172A]"
          >
            <option value="All">All subjects</option>
            {ALL_SUBJECTS.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>

          <label className="inline-flex items-center gap-2 text-xs font-medium text-[#334155] cursor-pointer">
            <input
              type="checkbox"
              checked={bookmarkedOnly}
              onChange={(e) => setBookmarkedOnly(e.target.checked)}
              className="rounded border-[#CBD5E1] text-[#1D4ED8]"
            />
            Bookmarked only ({bookmarkedIds.length})
          </label>
        </div>

        <div className="flex items-center gap-3">
          <span className="font-mono text-xs text-[#64748B] tabular-nums">
            {filtered.length} sheets
          </span>
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#BFDBFE] bg-[#EFF6FF] px-3 py-1.5 text-xs font-semibold text-[#1D4ED8] hover:bg-[#DBEAFE] transition-colors"
          >
            <Pin className="h-3.5 w-3.5" />
            Pinned drawer
            <span className="ml-0.5 rounded bg-white px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[#1D4ED8] tabular-nums">
              {pinnedEquations.length}
            </span>
          </button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="border border-[#E2E8F0] bg-white rounded-lg px-6 py-10 text-center text-sm text-[#64748B]">
          No formula sheets match your current filter.
        </div>
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          {filtered.map((sheet) => {
            const isBookmarked = bookmarkedIds.includes(sheet.id);
            const isHighlighted = highlightedSheetId === sheet.id;
            return (
              <article
                key={sheet.id}
                ref={(el) => {
                  sheetRefs.current[sheet.id] = el;
                }}
                className={`border bg-white rounded-lg p-5 flex flex-col gap-4 transition-all ${
                  isHighlighted
                    ? 'border-[#1D4ED8] ring-2 ring-[#BFDBFE]'
                    : 'border-[#E2E8F0]'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="inline-flex items-center gap-1.5 text-xs font-medium text-[#64748B]">
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: SUBJECT_COLORS[sheet.subject] }}
                      />
                      {sheet.subject} · {sheet.exam}
                    </p>
                    <h3 className="font-display text-base font-semibold text-[#0F172A] mt-0.5">
                      {sheet.topic}
                    </h3>
                    <p className="text-xs text-[#64748B] mt-1">{sheet.summary}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onToggleBookmark(sheet.id, !isBookmarked)}
                    className={`shrink-0 rounded-md p-1.5 transition-colors ${
                      isBookmarked
                        ? 'text-[#1D4ED8] bg-[#EFF6FF]'
                        : 'text-[#64748B] hover:bg-[#F8FAFC]'
                    }`}
                    title={isBookmarked ? 'Remove bookmark' : 'Bookmark sheet'}
                    aria-label={isBookmarked ? 'Remove sheet bookmark' : 'Bookmark sheet'}
                  >
                    {isBookmarked ? <BookmarkCheck className="h-4 w-4" /> : <Bookmark className="h-4 w-4" />}
                  </button>
                </div>

                <div className="divide-y divide-[#E2E8F0] border-t border-[#E2E8F0]">
                  {sheet.entries.map((entry, idx) => {
                    const eqId = makePinnedEquationId(sheet.id, entry.label, entry.formula);
                    const isPinned = pinnedIdSet.has(eqId);
                    return (
                      <div key={idx} className="group py-2.5 flex items-start justify-between gap-3">
                        <div className="min-w-0 space-y-1">
                          <p className="text-xs font-medium text-[#334155]">{entry.label}</p>
                          <p className="font-mono text-sm font-semibold text-[#0F172A] break-words">
                            {entry.formula}
                          </p>
                          <p className="text-xs text-[#64748B]">{entry.note}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleTogglePinEquation(sheet, entry)}
                          className={`mt-0.5 shrink-0 rounded-md p-1.5 transition-colors ${
                            isPinned
                              ? 'bg-[#EFF6FF] text-[#1D4ED8]'
                              : 'text-[#94A3B8] hover:bg-[#F1F5F9] hover:text-[#1D4ED8]'
                          }`}
                          title={isPinned ? 'Unpin equation' : 'Pin equation for quick revision'}
                          aria-label={isPinned ? 'Unpin equation' : 'Pin equation'}
                          aria-pressed={isPinned}
                        >
                          <Pin className={`h-3.5 w-3.5 ${isPinned ? 'fill-current' : ''}`} />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Floating quick-access button while scrolling */}
      {!drawerOpen && (
        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 rounded-lg border border-[#1D4ED8] bg-[#1D4ED8] px-3.5 py-2.5 text-xs font-semibold text-white shadow-lg hover:bg-[#1E40AF] transition-colors"
          aria-label="Open pinned formulas drawer"
        >
          <Pin className="h-4 w-4" />
          <span>Pinned</span>
          <span className="rounded bg-white/20 px-1.5 py-0.5 font-mono text-[11px] tabular-nums">
            {pinnedEquations.length}
          </span>
        </button>
      )}

      <FormulaBookmarkDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        pinnedEquations={pinnedEquations}
        bookmarkedSheets={bookmarkedSheets}
        onUnpinEquation={handleUnpinEquation}
        onClearAllEquations={handleClearAllEquations}
        onToggleSheetBookmark={onToggleBookmark}
        onJumpToSheet={handleJumpToSheet}
      />
    </div>
  );
}

