import { useEffect, useState } from 'react';
import { CheckCircle2, Flame, Loader2, Play, RotateCcw, Timer, XCircle, Zap } from 'lucide-react';
import { getDefaultExamForTrack, type DifficultyLevel, type ExamTrack, type ExamType, type Subject } from '../lib/curriculum';

type DrillMode = 'assertion-reason' | 'quant-speed' | 'organic-reagents' | 'polity-chronology';

interface SpeedQuestion {
  exam: ExamType;
  subject: Subject;
  topic: string;
  difficulty: DifficultyLevel;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  shortcut: string;
}

interface SpeedDrillsViewProps {
  examTrack: ExamTrack;
  onRecordAttempt: (attempt: {
    exam: ExamType;
    subject: Subject;
    topic: string;
    difficulty: DifficultyLevel;
    question: string;
    options: string[];
    selectedIndex: number;
    correctIndex: number;
    explanation: string;
    timeSeconds: number;
  }) => Promise<void>;
}

const DRILL_MODES: Array<{ id: DrillMode; label: string; desc: string }> = [
  { id: 'assertion-reason', label: 'Assertion–Reason', desc: 'Strict logic & causal traps' },
  { id: 'quant-speed', label: 'Quant / CSAT Speed', desc: '30-sec shortcut math' },
  { id: 'organic-reagents', label: 'Organic Reagents', desc: 'Selectivity & mechanism swaps' },
  { id: 'polity-chronology', label: 'Polity & Acts', desc: 'Articles, writs & timelines' },
];

const TOTAL_SECONDS = 180; // 3-minute round

export function SpeedDrillsView({ examTrack, onRecordAttempt }: SpeedDrillsViewProps) {
  const [exam, setExam] = useState<ExamType>(getDefaultExamForTrack(examTrack));
  const [mode, setMode] = useState<DrillMode>(examTrack === 'UPSC' ? 'polity-chronology' : 'assertion-reason');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [phase, setPhase] = useState<'setup' | 'running' | 'done'>('setup');
  const [questions, setQuestions] = useState<SpeedQuestion[]>([]);
  const [idx, setIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [timeLeft, setTimeLeft] = useState(TOTAL_SECONDS);
  const [qStartedAt, setQStartedAt] = useState<number>(Date.now());
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);

  useEffect(() => {
    if (phase !== 'running') return;
    const id = window.setInterval(() => {
      setTimeLeft((t) => {
        if (t <= 1) {
          setPhase('done');
          return 0;
        }
        return t - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [phase]);

  const startDrill = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/speed-drill/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ exam, mode }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not generate speed drill.');
      const items = (data.questions || []) as SpeedQuestion[];
      if (items.length === 0) throw new Error('No questions returned. Try again.');
      setQuestions(items);
      setIdx(0);
      setAnswers({});
      setStreak(0);
      setBestStreak(0);
      setTimeLeft(TOTAL_SECONDS);
      setQStartedAt(Date.now());
      setPhase('running');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start speed drill.');
    } finally {
      setLoading(false);
    }
  };

  const handleSelect = (optIdx: number) => {
    const q = questions[idx];
    if (!q || answers[idx] !== undefined) return;
    const isCorrect = optIdx === q.correctIndex;
    const elapsed = Math.max(1, Math.round((Date.now() - qStartedAt) / 1000));
    setAnswers((prev) => ({ ...prev, [idx]: optIdx }));
    setStreak((s) => {
      const next = isCorrect ? s + 1 : 0;
      setBestStreak((b) => Math.max(b, next));
      return next;
    });
    void onRecordAttempt({
      exam: q.exam,
      subject: q.subject,
      topic: q.topic,
      difficulty: q.difficulty,
      question: q.question,
      options: q.options,
      selectedIndex: optIdx,
      correctIndex: q.correctIndex,
      explanation: `${q.explanation} Shortcut: ${q.shortcut}`,
      timeSeconds: elapsed,
    });
  };

  const currentQ = questions[idx];
  const answeredCount = Object.keys(answers).length;
  const correctCount = questions.filter((q, i) => answers[i] === q.correctIndex).length;
  const mm = String(Math.floor(timeLeft / 60)).padStart(2, '0');
  const ss = String(timeLeft % 60).padStart(2, '0');

  return (
    <div className="space-y-6">
      {phase === 'setup' && (
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-semibold text-[#0F172A] flex items-center gap-2">
                <Zap className="w-5 h-5 text-[#1D4ED8]" />
                3-Minute Speed-Drill Arena
              </h2>
              <p className="text-xs text-[#64748B] mt-0.5">
                6 sharp, high-trap micro-questions in 180 seconds. Every answer logs directly to your topic analytics.
              </p>
            </div>
            <select
              value={exam}
              onChange={(e) => setExam(e.target.value as ExamType)}
              className="h-9 rounded-lg border border-[#CBD5E1] bg-white px-3 text-xs font-medium text-[#0F172A]"
            >
              <option value="JEE">JEE</option>
              <option value="NEET">NEET</option>
              <option value="UPSC">UPSC</option>
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {DRILL_MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setMode(m.id)}
                className={`p-4 rounded-xl border text-left transition-colors ${
                  mode === m.id
                    ? 'border-[#1D4ED8] bg-[#EFF6FF]'
                    : 'border-[#E2E8F0] bg-[#F8FAFC] hover:border-[#CBD5E1]'
                }`}
              >
                <p className={`text-sm font-semibold ${mode === m.id ? 'text-[#1D4ED8]' : 'text-[#0F172A]'}`}>
                  {m.label}
                </p>
                <p className="text-xs text-[#64748B] mt-1">{m.desc}</p>
              </button>
            ))}
          </div>

          {error && (
            <p className="text-xs text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] px-3 py-2 rounded-lg">
              {error}
            </p>
          )}

          <button
            type="button"
            disabled={loading}
            onClick={() => void startDrill()}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-60 rounded-lg"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
            {loading ? 'Generating 6 rapid traps...' : 'Start 3-minute drill'}
          </button>
        </div>
      )}

      {phase === 'running' && currentQ && (
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 text-xs font-mono tabular-nums">
              <span className="font-semibold text-[#0F172A]">
                Q{idx + 1} / {questions.length}
              </span>
              <span className="inline-flex items-center gap-1 text-[#B45309] font-semibold">
                <Flame className="w-3.5 h-3.5" />
                {streak} streak
              </span>
            </div>
            <div className="inline-flex items-center gap-1.5 font-mono text-sm font-semibold text-[#1D4ED8] tabular-nums">
              <Timer className="w-4 h-4" />
              {mm}:{ss}
            </div>
          </div>

          <div className="w-full h-1.5 bg-[#F1F5F9] rounded-full overflow-hidden">
            <div
              className={`h-full transition-all duration-700 ${timeLeft < 30 ? 'bg-[#B91C1C]' : 'bg-[#1D4ED8]'}`}
              style={{ width: `${(timeLeft / TOTAL_SECONDS) * 100}%` }}
            />
          </div>

          <p className="text-sm sm:text-base font-medium text-[#0F172A] leading-relaxed whitespace-pre-wrap">
            {currentQ.question}
          </p>

          <div className="space-y-2.5">
            {currentQ.options.map((opt, optIdx) => {
              const selected = answers[idx];
              const revealed = selected !== undefined;
              const isCorrect = optIdx === currentQ.correctIndex;
              let cls = 'border-[#E2E8F0] hover:border-[#94A3B8] text-[#0F172A] bg-white';
              if (revealed) {
                if (isCorrect) cls = 'border-[#15803D] bg-[#F0FDF4] text-[#14532D]';
                else if (selected === optIdx) cls = 'border-[#B91C1C] bg-[#FEF2F2] text-[#7F1D1D]';
                else cls = 'border-[#E2E8F0] text-[#94A3B8] bg-[#F8FAFC]';
              }
              return (
                <button
                  key={optIdx}
                  type="button"
                  disabled={revealed}
                  onClick={() => handleSelect(optIdx)}
                  className={`w-full text-left px-4 py-3 rounded-lg border text-sm transition-colors flex items-start gap-2.5 ${cls}`}
                >
                  <span className="font-mono text-xs font-semibold mt-0.5">{String.fromCharCode(65 + optIdx)}.</span>
                  <span className="flex-1">{opt}</span>
                  {revealed && isCorrect && <CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0 mt-0.5" />}
                  {revealed && selected === optIdx && !isCorrect && <XCircle className="w-4 h-4 text-[#B91C1C] shrink-0 mt-0.5" />}
                </button>
              );
            })}
          </div>

          {answers[idx] !== undefined && (
            <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-2 text-xs">
              <p className="text-[#334155]"><strong className="text-[#0F172A]">Trap check:</strong> {currentQ.explanation}</p>
              <p className="text-[#1D4ED8]"><strong>Fast shortcut:</strong> {currentQ.shortcut}</p>
              <div className="flex justify-end pt-1">
                <button
                  type="button"
                  onClick={() => {
                    if (idx + 1 >= questions.length) {
                      setPhase('done');
                    } else {
                      setIdx(idx + 1);
                      setQStartedAt(Date.now());
                    }
                  }}
                  className="px-4 py-1.5 text-xs font-semibold text-white bg-[#0F172A] hover:bg-[#1E293B] rounded-lg"
                >
                  {idx + 1 >= questions.length ? 'Finish round' : 'Next question'}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {phase === 'done' && (
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-semibold text-[#0F172A]">Speed Drill Complete</h2>
              <p className="text-xs text-[#64748B] mt-0.5 tabular-nums">
                {correctCount}/{questions.length} correct · {answeredCount} answered · Best streak {bestStreak} · {TOTAL_SECONDS - timeLeft}s used
              </p>
            </div>
            <button
              type="button"
              onClick={() => setPhase('setup')}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#0F172A] border border-[#CBD5E1] hover:bg-[#F8FAFC] rounded-lg"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              New round
            </button>
          </div>
          <div className="grid grid-cols-3 gap-3 border-t border-[#F1F5F9] pt-4 text-center">
            <div>
              <p className="text-xs text-[#64748B]">Accuracy</p>
              <p className="font-mono text-2xl font-semibold text-[#1D4ED8] mt-1 tabular-nums">
                {questions.length > 0 ? Math.round((correctCount / questions.length) * 100) : 0}%
              </p>
            </div>
            <div>
              <p className="text-xs text-[#64748B]">Best streak</p>
              <p className="font-mono text-2xl font-semibold text-[#15803D] mt-1 tabular-nums">{bestStreak}</p>
            </div>
            <div>
              <p className="text-xs text-[#64748B]">Avg sec / Q</p>
              <p className="font-mono text-2xl font-semibold text-[#0F172A] mt-1 tabular-nums">
                {answeredCount > 0 ? Math.round((TOTAL_SECONDS - timeLeft) / answeredCount) : 0}s
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
