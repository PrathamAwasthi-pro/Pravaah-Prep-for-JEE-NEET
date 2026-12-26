import { useMemo, useState } from 'react';
import { AlertCircle, Bookmark, BookmarkCheck, Loader2, Sparkles } from 'lucide-react';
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
import type { FormulaSheet } from '../lib/types';

interface FormulaLibraryViewProps {
  examTrack: ExamTrack;
  bookmarkedIds: string[];
  onToggleBookmark: (sheetId: string, nextBookmarked: boolean) => Promise<void>;
}

export function FormulaLibraryView({
  examTrack,
  bookmarkedIds,
  onToggleBookmark,
}: FormulaLibraryViewProps) {
  const [subjectFilter, setSubjectFilter] = useState<'All' | Subject>('All');
  const [bookmarkedOnly, setBookmarkedOnly] = useState(false);
  const [generatedSheets, setGeneratedSheets] = useState<FormulaSheet[]>([]);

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

  const filtered = useMemo(() => {
    return allSheets.filter((s) => {
      if (subjectFilter !== 'All' && s.subject !== subjectFilter) return false;
      if (bookmarkedOnly && !bookmarkedIds.includes(s.id)) return false;
      return true;
    });
  }, [allSheets, subjectFilter, bookmarkedOnly, bookmarkedIds]);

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
    <div className="space-y-6">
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
        <div className="flex items-center gap-3">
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

        <span className="font-mono text-xs text-[#64748B] tabular-nums">{filtered.length} sheets</span>
      </div>

      {filtered.length === 0 ? (
        <div className="border border-[#E2E8F0] bg-white rounded-lg px-6 py-10 text-center text-sm text-[#64748B]">
          No formula sheets match your current filter.
        </div>
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          {filtered.map((sheet) => {
            const isBookmarked = bookmarkedIds.includes(sheet.id);
            return (
              <article key={sheet.id} className="border border-[#E2E8F0] bg-white rounded-lg p-5 flex flex-col gap-4">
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
                  >
                    {isBookmarked ? <BookmarkCheck className="h-4 w-4" /> : <Bookmark className="h-4 w-4" />}
                  </button>
                </div>

                <div className="divide-y divide-[#E2E8F0] border-t border-[#E2E8F0]">
                  {sheet.entries.map((entry, idx) => (
                    <div key={idx} className="py-2.5 space-y-1">
                      <p className="text-xs font-medium text-[#334155]">{entry.label}</p>
                      <p className="font-mono text-sm font-semibold text-[#0F172A] break-words">
                        {entry.formula}
                      </p>
                      <p className="text-xs text-[#64748B]">{entry.note}</p>
                    </div>
                  ))}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
