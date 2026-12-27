import { useEffect, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  Loader2,
  Newspaper,
  RefreshCw,
  XCircle,
} from 'lucide-react';
import { toLocalDateKey, TOPICS_BY_SUBJECT, type Subject } from '../lib/curriculum';
import {
  loadCachedDigest,
  saveCachedDigest,
  type DailyDigestData,
} from '../lib/prepExtensionsStore';

interface CurrentAffairsDigestViewProps {
  onOpenNotes: (subject: Subject, topic: string) => void;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D'];

export function CurrentAffairsDigestView({ onOpenNotes }: CurrentAffairsDigestViewProps) {
  const todayKey = toLocalDateKey();
  const [digest, setDigest] = useState<DailyDigestData | null>(() => loadCachedDigest(todayKey));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [focus, setFocus] = useState('');
  const [readIds, setReadIds] = useState<Record<number, boolean>>({});
  const [quizAnswers, setQuizAnswers] = useState<Record<number, number>>({});

  const fetchDigest = async (forceRefresh = false) => {
    if (!forceRefresh) {
      const cached = loadCachedDigest(todayKey);
      if (cached) {
        setDigest(cached);
        return;
      }
    }
    setLoading(true);
    setError(null);
    setQuizAnswers({});
    setReadIds({});
    try {
      const res = await fetch('/api/current-affairs/digest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dateKey: todayKey, focus: focus.trim() || undefined }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not load daily digest.');
      setDigest(data as DailyDigestData);
      saveCachedDigest(data as DailyDigestData);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate digest.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!digest) {
      void fetchDigest(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const quizScore = digest
    ? digest.quiz.reduce((acc, q, idx) => (quizAnswers[idx] === q.correctIndex ? acc + 1 : acc), 0)
    : 0;
  const quizAnswered = Object.keys(quizAnswers).length;

  const findMatchingTopic = (subject: Subject, hintTopic: string): string => {
    const list = TOPICS_BY_SUBJECT[subject] || [];
    const lower = hintTopic.toLowerCase();
    const match = list.find(
      (t) =>
        t.toLowerCase().includes(lower) ||
        lower.split(/\s+/).some((w) => w.length > 4 && t.toLowerCase().includes(w)),
    );
    return match || list[0] || '';
  };

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="font-display text-lg font-semibold text-[#0F172A] flex items-center gap-2">
              <Newspaper className="h-5 w-5 text-[#1D4ED8]" />
              Daily Current Affairs & GS Digest
            </h2>
            <p className="text-sm text-[#64748B]">
              5 GS-mapped issue briefs linked straight to static chapters, plus a hard 5-question elimination-proof Prelims quiz.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={focus}
              onChange={(e) => setFocus(e.target.value)}
              placeholder="Optional theme (e.g. Economy, IR)"
              className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1.5 text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#1D4ED8] focus:outline-none"
            />
            <button
              type="button"
              disabled={loading}
              onClick={() => void fetchDigest(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D4ED8] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#1E40AF] disabled:opacity-50 cursor-pointer"
            >
              {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
              Refresh Digest
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-4 text-xs text-[#B91C1C]">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {loading && !digest ? (
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-14 text-center space-y-2">
          <Loader2 className="h-6 w-6 animate-spin text-[#1D4ED8] mx-auto" />
          <p className="text-sm text-[#475569]">Compiling today’s 5 GS-mapped briefs & Prelims quiz...</p>
        </div>
      ) : digest ? (
        <>
          <div className="grid grid-cols-1 gap-4">
            {digest.briefs.map((brief, idx) => {
              const isRead = !!readIds[idx];
              const mappedTopic = findMatchingTopic(brief.subject, brief.topic);
              return (
                <article
                  key={idx}
                  className={`rounded-xl border bg-white p-5 space-y-3 transition-colors ${
                    isRead ? 'border-[#BBF7D0]' : 'border-[#E2E8F0]'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs font-medium">
                        <span className="rounded bg-[#0F172A] px-2 py-0.5 font-mono text-white">
                          {brief.gsPaper}
                        </span>
                        <span className="rounded bg-[#EFF6FF] px-2 py-0.5 text-[#1D4ED8]">
                          {brief.subject}
                        </span>
                        <span className="text-[#64748B]">{brief.topic}</span>
                      </div>
                      <h3 className="font-display text-base font-semibold text-[#0F172A]">
                        {idx + 1}. {brief.title}
                      </h3>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {mappedTopic && (
                        <button
                          type="button"
                          onClick={() => onOpenNotes(brief.subject, mappedTopic)}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] px-2.5 py-1 text-xs font-medium text-[#334155] hover:border-[#1D4ED8] hover:text-[#1D4ED8] cursor-pointer"
                        >
                          <BookOpen className="h-3.5 w-3.5" /> Static Note
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setReadIds((prev) => ({ ...prev, [idx]: !prev[idx] }))}
                        className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium cursor-pointer ${
                          isRead
                            ? 'bg-[#F0FDF4] text-[#15803D]'
                            : 'bg-[#F1F5F9] text-[#475569] hover:bg-[#E2E8F0]'
                        }`}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {isRead ? 'Read' : 'Mark read'}
                      </button>
                    </div>
                  </div>

                  <p className="text-sm text-[#334155] leading-relaxed">{brief.summary}</p>

                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    <div className="rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] p-3">
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-[#475569] mb-1.5">
                        Prelims Key Facts
                      </p>
                      <ul className="space-y-1 text-xs text-[#1E293B]">
                        {brief.prelimsFacts.map((fact, fi) => (
                          <li key={fi}>• {fact}</li>
                        ))}
                      </ul>
                    </div>
                    <div className="rounded-lg bg-[#EFF6FF] border border-[#BFDBFE] p-3">
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-[#1E40AF] mb-1.5">
                        Mains Linkage
                      </p>
                      <p className="text-xs text-[#1E3A8A] leading-relaxed">{brief.mainsAngle}</p>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          {/* 5-Question Hard Digest Quiz */}
          <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3">
              <div>
                <h3 className="font-display text-base font-semibold text-[#0F172A]">
                  Digest Prelims Quiz (Hard · Elimination-Proof)
                </h3>
                <p className="text-xs text-[#64748B]">Test retention immediately on all 5 briefs above.</p>
              </div>
              <span className="font-mono text-sm font-semibold text-[#1D4ED8] tabular-nums">
                Score: {quizScore} / {digest.quiz.length}
                {quizAnswered > 0 ? ` (${quizAnswered} attempted)` : ''}
              </span>
            </div>

            <div className="space-y-5">
              {digest.quiz.map((q, idx) => {
                const picked = quizAnswers[idx];
                const answered = picked !== undefined;
                return (
                  <div key={idx} className="space-y-2.5 pb-4 border-b border-[#F1F5F9] last:border-b-0 last:pb-0">
                    <p className="text-sm font-medium text-[#0F172A] whitespace-pre-wrap leading-relaxed">
                      <span className="font-mono text-[#1D4ED8] mr-1.5">Q{idx + 1}.</span>
                      {q.question}
                    </p>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {q.options.map((opt, oi) => {
                        const isPicked = picked === oi;
                        const isCorrect = oi === q.correctIndex;
                        let style = 'border-[#E2E8F0] bg-white text-[#1E293B] hover:border-[#94A3B8]';
                        if (answered) {
                          if (isCorrect) style = 'border-[#22C55E] bg-[#F0FDF4] text-[#14532D]';
                          else if (isPicked && !isCorrect) style = 'border-[#EF4444] bg-[#FEF2F2] text-[#7F1D1D]';
                          else style = 'border-[#E2E8F0] bg-[#F8FAFC] text-[#94A3B8]';
                        }
                        return (
                          <button
                            key={oi}
                            type="button"
                            disabled={answered}
                            onClick={() => setQuizAnswers((prev) => ({ ...prev, [idx]: oi }))}
                            className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-left text-xs transition-colors cursor-pointer disabled:cursor-default ${style}`}
                          >
                            <span className="font-mono font-semibold shrink-0">{OPTION_LETTERS[oi]}.</span>
                            <span>{opt}</span>
                            {answered && isCorrect && (
                              <CheckCircle2 className="h-3.5 w-3.5 text-[#16A34A] ml-auto shrink-0 mt-0.5" />
                            )}
                            {answered && isPicked && !isCorrect && (
                              <XCircle className="h-3.5 w-3.5 text-[#DC2626] ml-auto shrink-0 mt-0.5" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                    {answered && (
                      <p className="rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] px-3 py-2 text-xs text-[#334155]">
                        <span className="font-semibold text-[#0F172A]">Explanation:</span> {q.explanation}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        </>
      ) : null}
    </div>
  );
}
