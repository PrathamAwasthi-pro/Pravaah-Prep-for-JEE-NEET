import { useEffect, useState } from 'react';
import { Check, Copy, Link2, Loader2, Play, Trophy, Users } from 'lucide-react';
import { getDefaultExamForTrack, SUBJECTS_BY_EXAM, type ExamTrack, type ExamType, type Subject } from '../lib/curriculum';
import type { GeneratedQuestion } from '../lib/types';

interface ChallengePayload {
  title: string;
  exam: ExamType;
  subject: Subject;
  creatorName: string;
  targetScore: number;
  maxScore: number;
  questions: Array<{
    question: string;
    options: string[];
    correctIndex: number;
    explanation: string;
  }>;
}

function encodeChallenge(data: ChallengePayload): string {
  const json = JSON.stringify(data);
  const bytes = new TextEncoder().encode(json);
  let binary = '';
  bytes.forEach((b) => { binary += String.fromCharCode(b); });
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function decodeChallenge(token: string): ChallengePayload | null {
  try {
    const padded = token.replace(/-/g, '+').replace(/_/g, '/');
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    const parsed = JSON.parse(new TextDecoder().decode(bytes)) as ChallengePayload;
    if (!parsed || !Array.isArray(parsed.questions) || parsed.questions.length === 0) return null;
    return parsed;
  } catch {
    return null;
  }
}

interface ChallengeRoomsViewProps {
  examTrack: ExamTrack;
  displayName: string;
}

export function ChallengeRoomsView({ examTrack, displayName }: ChallengeRoomsViewProps) {
  const defaultExam = getDefaultExamForTrack(examTrack);
  const [exam, setExam] = useState<ExamType>(defaultExam);
  const [subject, setSubject] = useState<Subject>(SUBJECTS_BY_EXAM[defaultExam][0]);
  const [count, setCount] = useState<5 | 10>(5);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shareCode, setShareCode] = useState('');
  const [copied, setCopied] = useState(false);
  const [joinInput, setJoinInput] = useState('');
  const [active, setActive] = useState<ChallengePayload | null>(null);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [submitted, setSubmitted] = useState(false);

  // Auto-load challenge if launched from ?challenge=<token>
  useEffect(() => {
    const token = new URLSearchParams(window.location.search).get('challenge');
    if (token) {
      const decoded = decodeChallenge(token);
      if (decoded) {
        setActive(decoded);
        setAnswers({});
        setSubmitted(false);
      }
    }
  }, []);

  const handleCreateChallenge = async () => {
    setCreating(true);
    setError(null);
    setShareCode('');
    try {
      const res = await fetch('/api/mock/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          exam,
          subjectScope: subject,
          count,
          difficulty: 'Exam Level',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not generate challenge room.');
      const questions = ((data.questions || []) as GeneratedQuestion[]).slice(0, count).map((q) => ({
        question: q.question,
        options: q.options.slice(0, 4),
        correctIndex: q.correctIndex,
        explanation: q.explanation,
      }));
      if (questions.length === 0) throw new Error('No questions generated.');
      const markPos = exam === 'UPSC' ? 2 : 4;
      const payload: ChallengePayload = {
        title: `${exam} ${subject} Sprint (${questions.length} Qs)`,
        exam,
        subject,
        creatorName: displayName || 'Friend',
        targetScore: Math.round(questions.length * markPos * 0.65),
        maxScore: questions.length * markPos,
        questions,
      };
      const code = encodeChallenge(payload);
      setShareCode(code);
      setActive(payload);
      setAnswers({});
      setSubmitted(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create challenge.');
    } finally {
      setCreating(false);
    }
  };

  const handleJoin = () => {
    const raw = joinInput.trim();
    const token = raw.includes('challenge=') ? raw.split('challenge=')[1].split('&')[0] : raw;
    const decoded = decodeChallenge(token);
    if (!decoded) {
      setError('Invalid challenge code or link.');
      return;
    }
    setError(null);
    setActive(decoded);
    setAnswers({});
    setSubmitted(false);
  };

  const copyLink = async () => {
    if (!shareCode) return;
    const url = `${window.location.origin}/?view=challenge-rooms&challenge=${encodeURIComponent(shareCode)}`;
    await navigator.clipboard.writeText(url);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  const scoreSummary = (() => {
    if (!active) return null;
    const pos = active.exam === 'UPSC' ? 2 : 4;
    const neg = active.exam === 'UPSC' ? 0.66 : 1;
    let correct = 0;
    let wrong = 0;
    active.questions.forEach((q, i) => {
      if (answers[i] === undefined) return;
      if (answers[i] === q.correctIndex) correct++;
      else wrong++;
    });
    const score = Number((correct * pos - wrong * neg).toFixed(2));
    return { correct, wrong, score, pos, neg };
  })();

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-[#1D4ED8]" />
            <h2 className="font-display text-base font-semibold text-[#0F172A]">Create Shared Challenge Link</h2>
          </div>
          <p className="text-xs text-[#64748B]">
            Generate a tough question sprint and share a single link so your study group competes on the exact same set.
          </p>
          <div className="grid grid-cols-3 gap-2.5">
            <select
              value={exam}
              onChange={(e) => {
                const next = e.target.value as ExamType;
                setExam(next);
                setSubject(SUBJECTS_BY_EXAM[next][0]);
              }}
              className="h-9 rounded-lg border border-[#CBD5E1] px-2.5 text-xs bg-white text-[#0F172A]"
            >
              <option value="JEE">JEE</option>
              <option value="NEET">NEET</option>
              <option value="UPSC">UPSC</option>
            </select>
            <select
              value={subject}
              onChange={(e) => setSubject(e.target.value as Subject)}
              className="h-9 rounded-lg border border-[#CBD5E1] px-2.5 text-xs bg-white text-[#0F172A]"
            >
              {SUBJECTS_BY_EXAM[exam].map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
            <select
              value={count}
              onChange={(e) => setCount(Number(e.target.value) as 5 | 10)}
              className="h-9 rounded-lg border border-[#CBD5E1] px-2.5 text-xs bg-white text-[#0F172A]"
            >
              <option value={5}>5 Qs</option>
              <option value={10}>10 Qs</option>
            </select>
          </div>
          <button
            type="button"
            disabled={creating}
            onClick={() => void handleCreateChallenge()}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-60 rounded-lg"
          >
            {creating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
            {creating ? 'Building challenge set...' : 'Create challenge room'}
          </button>

          {shareCode && (
            <div className="flex items-center justify-between gap-2 rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] px-3 py-2 text-xs">
              <span className="truncate font-mono text-[#1E3A8A]">Share link ready ({active?.questions.length} Qs)</span>
              <button
                type="button"
                onClick={() => void copyLink()}
                className="inline-flex items-center gap-1 px-2.5 py-1 font-semibold text-[#1D4ED8] bg-white border border-[#BFDBFE] rounded-md shrink-0"
              >
                {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                {copied ? 'Copied' : 'Copy link'}
              </button>
            </div>
          )}
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Link2 className="w-4 h-4 text-[#0F766E]" />
            <h2 className="font-display text-base font-semibold text-[#0F172A]">Join by Link or Code</h2>
          </div>
          <p className="text-xs text-[#64748B]">
            Paste a friend’s Pravaah Prep challenge link to take the exact same questions and beat their score target.
          </p>
          <textarea
            rows={3}
            value={joinInput}
            onChange={(e) => setJoinInput(e.target.value)}
            placeholder="Paste challenge URL (?challenge=...) or raw code"
            className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-xs font-mono text-[#0F172A]"
          />
          <button
            type="button"
            onClick={handleJoin}
            className="w-full py-2.5 text-xs font-semibold text-[#0F172A] border border-[#CBD5E1] hover:bg-[#F8FAFC] rounded-lg"
          >
            Load challenge sprint
          </button>
        </div>
      </div>

      {error && (
        <p className="text-xs text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] px-3 py-2 rounded-lg">
          {error}
        </p>
      )}

      {active && (
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F1F5F9] pb-4">
            <div>
              <h3 className="font-display text-base font-semibold text-[#0F172A]">{active.title}</h3>
              <p className="text-xs text-[#64748B]">
                Hosted by {active.creatorName} · Target to beat: <span className="font-mono font-semibold text-[#0F172A]">{active.targetScore} / {active.maxScore}</span>
              </p>
            </div>
            {submitted && scoreSummary && (
              <div className="inline-flex items-center gap-2 font-mono text-sm font-bold text-[#1D4ED8] tabular-nums">
                <Trophy className="w-4 h-4" />
                {scoreSummary.score} / {active.maxScore}
              </div>
            )}
          </div>

          <div className="space-y-5">
            {active.questions.map((q, qIdx) => (
              <div key={qIdx} className="space-y-2.5 pb-4 border-b border-[#F1F5F9] last:border-b-0">
                <p className="text-sm font-medium text-[#0F172A]">
                  <span className="font-mono text-xs text-[#64748B] mr-2">Q{qIdx + 1}.</span>
                  {q.question}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {q.options.map((opt, oIdx) => {
                    const chosen = answers[qIdx] === oIdx;
                    let cls = 'border-[#E2E8F0] hover:border-[#94A3B8] text-[#334155]';
                    if (submitted) {
                      if (oIdx === q.correctIndex) cls = 'border-[#15803D] bg-[#F0FDF4] text-[#14532D] font-medium';
                      else if (chosen) cls = 'border-[#B91C1C] bg-[#FEF2F2] text-[#7F1D1D]';
                    } else if (chosen) {
                      cls = 'border-[#1D4ED8] bg-[#EFF6FF] text-[#1D4ED8] font-medium';
                    }
                    return (
                      <button
                        key={oIdx}
                        type="button"
                        disabled={submitted}
                        onClick={() => setAnswers((prev) => ({ ...prev, [qIdx]: oIdx }))}
                        className={`text-left px-3 py-2 text-xs rounded-lg border transition-colors ${cls}`}
                      >
                        <span className="font-mono mr-1.5">{String.fromCharCode(65 + oIdx)}.</span>
                        {opt}
                      </button>
                    );
                  })}
                </div>
                {submitted && (
                  <p className="text-xs text-[#475569] bg-[#F8FAFC] rounded-md px-3 py-2">
                    {q.explanation}
                  </p>
                )}
              </div>
            ))}
          </div>

          {!submitted && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setSubmitted(true)}
                className="px-5 py-2 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg"
              >
                Submit challenge
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
