import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  FileCheck2,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import {
  loadMainsHistory,
  saveMainsHistory,
  type MainsSavedEvaluation,
} from '../lib/prepExtensionsStore';

interface MainsEvaluatorViewProps {
  uid: string;
}

type PaperType = 'GS-I' | 'GS-II' | 'GS-III' | 'GS-IV' | 'Essay';

interface EvaluationResult {
  totalScore: number;
  maxMarks: number;
  wordCount: number;
  rubric: {
    introduction: number;
    bodyAnalysis: number;
    factsAndArticles: number;
    structureAndDiagrams: number;
    wayForward: number;
  };
  strengths: string[];
  missingDimensions: string[];
  lineImprovements: string[];
  diagramSuggestion: string;
  modelOutline: {
    intro: string;
    bodyPoints: string[];
    conclusion: string;
  };
}

const DEFAULT_PROMPTS: Record<PaperType, string> = {
  'GS-I': 'Critically examine how the decline of traditional water-harvesting systems and rapid urbanization have altered India’s vulnerability to urban floods and droughts. (150 words)',
  'GS-II': '“Cooperative federalism in India requires institutional trust more than constitutional amendments.” Discuss in light of GST Council functioning and Centre-State financial relations. (150 words)',
  'GS-III': 'Evaluate the trade-offs between food security subsidies (MSP/PDS) and long-term fiscal sustainability and crop diversification in India. Suggest a balanced reform roadmap. (250 words)',
  'GS-IV': 'Distinguish between neutrality, impartiality, and non-partisanship in civil services. Illustrate with two administrative situations where strict neutrality could conflict with constitutional compassion. (150 words)',
  Essay: 'Resilient institutions outlive charismatic leadership — examine this statement with reference to constitutional governance, economic development, and global diplomacy.',
};

export function MainsEvaluatorView({ uid }: MainsEvaluatorViewProps) {
  const [paper, setPaper] = useState<PaperType>('GS-II');
  const [wordLimit, setWordLimit] = useState<150 | 250>(150);
  const [question, setQuestion] = useState(DEFAULT_PROMPTS['GS-II']);
  const [hints, setHints] = useState<string[]>([]);
  const [answer, setAnswer] = useState('');
  const [secondsLeft, setSecondsLeft] = useState(7 * 60);
  const [timerRunning, setTimerRunning] = useState(false);
  const timerRef = useRef<number | null>(null);

  const [promptLoading, setPromptLoading] = useState(false);
  const [evaluating, setEvaluating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<EvaluationResult | null>(null);
  const [history, setHistory] = useState<MainsSavedEvaluation[]>(() => loadMainsHistory(uid));

  useEffect(() => {
    setHistory(loadMainsHistory(uid));
  }, [uid]);

  useEffect(() => {
    if (!timerRunning) {
      if (timerRef.current) window.clearInterval(timerRef.current);
      return;
    }
    timerRef.current = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setTimerRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
    };
  }, [timerRunning]);

  const wordCount = useMemo(
    () => answer.trim().split(/\s+/).filter(Boolean).length,
    [answer],
  );
  const maxMarks = wordLimit === 150 ? 10 : 15;
  const targetSeconds = wordLimit === 150 ? 7 * 60 : 11 * 60;

  const formatTimer = (sec: number) =>
    `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;

  const handlePaperChange = (next: PaperType) => {
    setPaper(next);
    setQuestion(DEFAULT_PROMPTS[next]);
    setHints([]);
    setResult(null);
  };

  const handleWordLimitChange = (next: 150 | 250) => {
    setWordLimit(next);
    setTimerRunning(false);
    setSecondsLeft(next === 150 ? 7 * 60 : 11 * 60);
  };

  const handleGeneratePrompt = async () => {
    setPromptLoading(true);
    setError(null);
    setResult(null);
    try {
      const res = await fetch('/api/mains/prompt', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ paper, wordLimit }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not generate Mains question.');
      setQuestion(String(data.question || ''));
      setHints(Array.isArray(data.hints) ? data.hints : []);
      setAnswer('');
      setTimerRunning(false);
      setSecondsLeft(targetSeconds);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate question.');
    } finally {
      setPromptLoading(false);
    }
  };

  const handleEvaluate = async () => {
    if (answer.trim().length < 20) {
      setError('Write at least a short draft before submitting for evaluation.');
      return;
    }
    setTimerRunning(false);
    setEvaluating(true);
    setError(null);
    try {
      const res = await fetch('/api/mains/evaluate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ paper, wordLimit, question, answer }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not evaluate answer.');
      setResult(data as EvaluationResult);

      const entry: MainsSavedEvaluation = {
        id: `${Date.now()}`,
        createdAt: new Date().toISOString().slice(0, 10),
        paper,
        wordLimit,
        question: question.slice(0, 180),
        wordCount: data.wordCount ?? wordCount,
        totalScore: data.totalScore,
        maxMarks: data.maxMarks ?? maxMarks,
      };
      const updated = [entry, ...history].slice(0, 20);
      setHistory(updated);
      saveMainsHistory(uid, updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Evaluation failed.');
    } finally {
      setEvaluating(false);
    }
  };

  const wordStatusColor =
    wordCount === 0
      ? 'text-[#64748B]'
      : wordCount > wordLimit * 1.12
      ? 'text-[#DC2626]'
      : wordCount >= wordLimit * 0.85
      ? 'text-[#15803D]'
      : 'text-[#B45309]';

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="font-display text-lg font-semibold text-[#0F172A]">
              UPSC Mains Answer Writing & Evaluator
            </h2>
            <p className="text-sm text-[#64748B]">
              Timed 150 / 250-word practice with realistic rubric scoring, missing dimensions, diagram suggestions, and model outlines.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {(['GS-I', 'GS-II', 'GS-III', 'GS-IV', 'Essay'] as PaperType[]).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => handlePaperChange(p)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                  paper === p
                    ? 'bg-[#0F172A] text-white'
                    : 'bg-[#F1F5F9] text-[#475569] hover:bg-[#E2E8F0]'
                }`}
              >
                {p}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Writing Editor */}
        <section className="lg:col-span-7 rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              {([150, 250] as const).map((limit) => (
                <button
                  key={limit}
                  type="button"
                  onClick={() => handleWordLimitChange(limit)}
                  className={`rounded-md border px-2.5 py-1 text-xs font-medium cursor-pointer ${
                    wordLimit === limit
                      ? 'border-[#1D4ED8] bg-[#EFF6FF] text-[#1D4ED8]'
                      : 'border-[#E2E8F0] bg-white text-[#475569]'
                  }`}
                >
                  {limit}w ({limit === 150 ? '10M · 7m' : '15M · 11m'})
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <span
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-mono text-xs font-semibold tabular-nums ${
                  secondsLeft < 60 ? 'bg-[#FEF2F2] text-[#DC2626]' : 'bg-[#F1F5F9] text-[#0F172A]'
                }`}
              >
                <Clock className="h-3.5 w-3.5" />
                {formatTimer(secondsLeft)}
              </span>
              <button
                type="button"
                onClick={() => setTimerRunning((v) => !v)}
                className="rounded-md border border-[#E2E8F0] p-1.5 text-[#334155] hover:bg-[#F8FAFC] cursor-pointer"
                aria-label={timerRunning ? 'Pause timer' : 'Start timer'}
              >
                {timerRunning ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              </button>
              <button
                type="button"
                onClick={() => {
                  setTimerRunning(false);
                  setSecondsLeft(targetSeconds);
                }}
                className="rounded-md border border-[#E2E8F0] p-1.5 text-[#334155] hover:bg-[#F8FAFC] cursor-pointer"
                aria-label="Reset timer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-2">
            <div className="flex items-start justify-between gap-3">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#1D4ED8]">
                {paper} Question · {maxMarks} Marks
              </span>
              <button
                type="button"
                disabled={promptLoading}
                onClick={() => void handleGeneratePrompt()}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#1D4ED8] hover:underline cursor-pointer shrink-0 disabled:opacity-60"
              >
                {promptLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                New question
              </button>
            </div>
            <textarea
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              rows={3}
              className="w-full rounded border border-transparent bg-transparent text-sm font-medium text-[#0F172A] leading-relaxed focus:border-[#CBD5E1] focus:bg-white focus:p-2 focus:outline-none resize-none"
            />
            {hints.length > 0 && (
              <div className="pt-1 border-t border-[#E2E8F0] text-xs text-[#64748B]">
                <span className="font-semibold text-[#475569]">Key angles:</span> {hints.join(' · ')}
              </div>
            )}
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-[#475569]">Your answer</span>
              <span className={`font-mono font-semibold tabular-nums ${wordStatusColor}`}>
                {wordCount} / {wordLimit} words
              </span>
            </div>
            <textarea
              value={answer}
              onChange={(e) => {
                setAnswer(e.target.value);
                if (!timerRunning && e.target.value.length > 5 && secondsLeft === targetSeconds) {
                  setTimerRunning(true);
                }
              }}
              rows={11}
              placeholder="Write Introduction (2-3 lines with context/data/Article) → Structured Body subheadings with examples → Way Forward / Constitutional conclusion..."
              className="w-full rounded-lg border border-[#CBD5E1] bg-white p-3.5 text-sm leading-relaxed text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#1D4ED8] focus:outline-none resize-y"
            />
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-lg border border-[#FECACA] bg-[#FEF2F2] p-3 text-xs text-[#B91C1C]">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="button"
            disabled={evaluating || answer.trim().length < 20}
            onClick={() => void handleEvaluate()}
            className="w-full h-10 inline-flex items-center justify-center gap-2 rounded-lg bg-[#1D4ED8] text-sm font-semibold text-white hover:bg-[#1E40AF] disabled:opacity-50 cursor-pointer transition-colors"
          >
            {evaluating ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" /> Evaluating strictly...
              </>
            ) : (
              <>
                <FileCheck2 className="h-4 w-4" /> Evaluate Answer (/{maxMarks})
              </>
            )}
          </button>
        </section>

        {/* Evaluation Output + History */}
        <section className="lg:col-span-5 space-y-4">
          {!result ? (
            <div className="rounded-xl border border-[#E2E8F0] bg-white p-6 text-center space-y-2">
              <FileCheck2 className="h-8 w-8 text-[#CBD5E1] mx-auto" />
              <h3 className="text-sm font-semibold text-[#0F172A]">Examiner Scorecard</h3>
              <p className="text-xs text-[#64748B]">
                Submit your draft to get realistic UPSC rubric marks, missing Articles/data, diagram advice, and a model answer skeleton.
              </p>
            </div>
          ) : (
            <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
                <div>
                  <p className="text-xs text-[#64748B]">Estimated Score</p>
                  <p className="font-mono text-2xl font-bold text-[#1D4ED8] tabular-nums">
                    {result.totalScore} <span className="text-sm font-medium text-[#64748B]">/ {result.maxMarks}</span>
                  </p>
                </div>
                <span className="rounded-lg bg-[#F1F5F9] px-2.5 py-1 font-mono text-xs text-[#334155]">
                  {result.wordCount} words
                </span>
              </div>

              <div className="space-y-2">
                {(
                  [
                    ['Introduction', result.rubric.introduction],
                    ['Body & Analysis', result.rubric.bodyAnalysis],
                    ['Facts / Articles / Examples', result.rubric.factsAndArticles],
                    ['Structure & Diagrams', result.rubric.structureAndDiagrams],
                    ['Way Forward & Conclusion', result.rubric.wayForward],
                  ] as const
                ).map(([label, score]) => (
                  <div key={label} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[#475569]">{label}</span>
                      <span className="font-mono font-semibold text-[#0F172A]">{score}/10</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-[#F1F5F9] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#1D4ED8]"
                        style={{ width: `${Math.min(100, Math.max(5, score * 10))}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>

              <div className="space-y-1.5 pt-2 border-t border-[#F1F5F9]">
                <h4 className="text-xs font-semibold text-[#15803D] flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5" /> Strengths
                </h4>
                <ul className="space-y-1 text-xs text-[#334155]">
                  {result.strengths.map((s, i) => (
                    <li key={i}>• {s}</li>
                  ))}
                </ul>
              </div>

              <div className="space-y-1.5">
                <h4 className="text-xs font-semibold text-[#B45309]">Missing Dimensions</h4>
                <ul className="space-y-1 text-xs text-[#334155]">
                  {result.missingDimensions.map((s, i) => (
                    <li key={i}>• {s}</li>
                  ))}
                </ul>
              </div>

              {result.diagramSuggestion && (
                <div className="rounded-lg bg-[#EFF6FF] border border-[#BFDBFE] p-3 text-xs text-[#1E3A8A]">
                  <span className="font-semibold">Visual / Diagram Idea:</span> {result.diagramSuggestion}
                </div>
              )}

              <div className="rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] p-3.5 space-y-2">
                <h4 className="text-xs font-semibold uppercase tracking-wide text-[#334155]">
                  Model Answer Outline
                </h4>
                <p className="text-xs text-[#0F172A]">
                  <span className="font-semibold">Intro:</span> {result.modelOutline.intro}
                </p>
                <ul className="space-y-1 text-xs text-[#334155]">
                  {result.modelOutline.bodyPoints.map((pt, i) => (
                    <li key={i}>• {pt}</li>
                  ))}
                </ul>
                <p className="text-xs text-[#0F172A]">
                  <span className="font-semibold">Way Forward:</span> {result.modelOutline.conclusion}
                </p>
              </div>
            </div>
          )}

          {history.length > 0 && (
            <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 space-y-2.5">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
                Recent Evaluated Drafts
              </h4>
              <div className="divide-y divide-[#F1F5F9] max-h-56 overflow-y-auto">
                {history.slice(0, 6).map((item) => (
                  <div key={item.id} className="py-2 flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-[#0F172A] truncate">{item.question}</p>
                      <p className="text-[11px] text-[#64748B]">
                        {item.paper} · {item.wordCount}w · {item.createdAt}
                      </p>
                    </div>
                    <span className="font-mono text-xs font-semibold text-[#1D4ED8] shrink-0">
                      {item.totalScore}/{item.maxMarks}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
