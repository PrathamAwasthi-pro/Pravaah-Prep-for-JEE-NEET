import { useState } from 'react';
import { CheckCircle2, Loader2, Sparkles } from 'lucide-react';

interface EvalResult {
  score: number;
  maxScore: number;
  verdict: string;
  rubric: Array<{ criterion: string; score: number; max: number; note: string }>;
  strengths: string[];
  missingDimensions: string[];
  upgrades: string[];
  modelOutline: string[];
}

const ESSAY_PROMPTS = [
  'Thinking is like a game, it does not begin unless there is an opposite team.',
  'Economic growth without ecological humility is borrowed prosperity from unborn generations.',
  'Technology empowers the voice of the citizen, yet algorithms quietly narrow the freedom to think.',
  'True public leadership begins where statutory obligation ends and constitutional morality starts.',
];

const CASE_STUDIES = [
  'You are the District Collector overseeing a flagship flood-relief tender. Two days before disbursement, you find that a senior politician’s relative holds a hidden stake in the lowest bidder, yet re-tendering will delay relief to 40,000 displaced citizens during peak monsoon. How will you respond?',
  'As an ethical AI governance officer in a state welfare department, you discover an automated beneficiary filter reduces leakage by 18% but wrongly excludes elderly tribal families lacking biometric matches. Pressure mounts to launch before a national summit. Outline your course of action.',
  'A whistle-blower inside a public hospital shares unverified records of expired supplies being relabeled. Releasing it early may trigger public panic; burying it risks patient lives. Evaluate stakeholders, dilemmas, and your step-by-step plan.',
];

export function EssayStudioView() {
  const [mode, setMode] = useState<'essay' | 'case-study'>('essay');
  const [prompt, setPrompt] = useState(ESSAY_PROMPTS[0]);
  const [outline, setOutline] = useState('');
  const [stakeholders, setStakeholders] = useState('');
  const [answer, setAnswer] = useState('');
  const [evaluating, setEvaluating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<EvalResult | null>(null);

  const wordCount = answer.trim() ? answer.trim().split(/\s+/).length : 0;

  const switchMode = (next: 'essay' | 'case-study') => {
    setMode(next);
    setPrompt(next === 'essay' ? ESSAY_PROMPTS[0] : CASE_STUDIES[0]);
    setResult(null);
    setError(null);
  };

  const handleEvaluate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (answer.trim().length < 30) {
      setError('Write at least a short draft (30+ characters) before evaluating.');
      return;
    }
    setEvaluating(true);
    setError(null);
    try {
      const res = await fetch('/api/essay/evaluate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode,
          prompt,
          answer,
          outline: mode === 'essay' ? outline : undefined,
          stakeholders: mode === 'case-study' ? stakeholders : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not evaluate submission.');
      setResult(data as EvalResult);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Evaluation failed.');
    } finally {
      setEvaluating(false);
    }
  };

  const bank = mode === 'essay' ? ESSAY_PROMPTS : CASE_STUDIES;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-[#F1F5F9] rounded-lg">
          <button
            type="button"
            onClick={() => switchMode('essay')}
            className={`px-4 py-1.5 text-xs font-semibold rounded-md transition-colors ${
              mode === 'essay' ? 'bg-white text-[#0F172A] shadow-xs' : 'text-[#475569]'
            }`}
          >
            Essay Studio (125m)
          </button>
          <button
            type="button"
            onClick={() => switchMode('case-study')}
            className={`px-4 py-1.5 text-xs font-semibold rounded-md transition-colors ${
              mode === 'case-study' ? 'bg-white text-[#0F172A] shadow-xs' : 'text-[#475569]'
            }`}
          >
            GS-IV Case Study (20m)
          </button>
        </div>
        <span className="font-mono text-xs text-[#64748B] tabular-nums">
          {wordCount} words {mode === 'essay' ? '· Target 1000–1200w' : '· Target 250–300w'}
        </span>
      </div>

      <form onSubmit={handleEvaluate} className="bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-4">
        <div className="space-y-2">
          <label className="block text-xs font-semibold text-[#0F172A]">
            {mode === 'essay' ? 'Essay Prompt' : 'Ethical Dilemma Case Study'}
          </label>
          <textarea
            rows={2}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm text-[#0F172A]"
          />
          <div className="flex flex-wrap gap-1.5">
            {bank.map((item, i) => (
              <button
                key={i}
                type="button"
                onClick={() => setPrompt(item)}
                className="px-2.5 py-1 text-[11px] font-medium text-[#475569] bg-[#F8FAFC] hover:bg-[#F1F5F9] border border-[#E2E8F0] rounded-md"
              >
                Sample {i + 1}
              </button>
            ))}
          </div>
        </div>

        {mode === 'essay' ? (
          <label className="block space-y-1">
            <span className="text-xs font-medium text-[#475569]">
              Brainstorming Outline — PESTLE / Historical / Ethical / Quotes (optional)
            </span>
            <textarea
              rows={3}
              value={outline}
              onChange={(e) => setOutline(e.target.value)}
              placeholder="Intro hook → Thesis → Political / Economic / Social / Technological / Ethical / Global dimensions → Way forward"
              className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-xs text-[#0F172A]"
            />
          </label>
        ) : (
          <label className="block space-y-1">
            <span className="text-xs font-medium text-[#475569]">
              Stakeholder Matrix & Key Nolan Values (optional)
            </span>
            <textarea
              rows={2}
              value={stakeholders}
              onChange={(e) => setStakeholders(e.target.value)}
              placeholder="Citizens, District Admin, Elected Rep, Vendors — Values: Objectivity, Integrity, Compassion"
              className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-xs text-[#0F172A]"
            />
          </label>
        )}

        <label className="block space-y-1">
          <span className="text-xs font-medium text-[#475569]">Your Draft Response</span>
          <textarea
            rows={10}
            value={answer}
            onChange={(e) => setAnswer(e.target.value)}
            placeholder={
              mode === 'essay'
                ? 'Write your introduction, thesis, multi-dimensional body paragraphs, anecdotes, and balanced conclusion...'
                : 'Identify ethical dilemmas, map stakeholders, compare options (merits/demerits), and state your justified course of action...'
            }
            className="w-full rounded-lg border border-[#CBD5E1] px-3.5 py-2.5 text-sm leading-relaxed text-[#0F172A]"
          />
        </label>

        {error && (
          <p className="text-xs text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3 py-2">
            {error}
          </p>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={evaluating}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-60 rounded-lg"
          >
            {evaluating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            {evaluating ? 'Evaluating draft...' : 'Evaluate with rubric'}
          </button>
        </div>
      </form>

      {result && (
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F1F5F9] pb-4">
            <div>
              <p className="text-xs text-[#64748B] font-medium">Examiner Verdict</p>
              <p className="text-sm text-[#0F172A] mt-0.5">{result.verdict}</p>
            </div>
            <p className="font-mono text-3xl font-bold text-[#1D4ED8] tabular-nums">
              {result.score} / {result.maxScore}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {result.rubric.map((r, i) => (
              <div key={i} className="border border-[#E2E8F0] rounded-lg p-3 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#0F172A]">{r.criterion}</span>
                  <span className="font-mono text-xs font-semibold text-[#1D4ED8] tabular-nums">
                    {r.score}/{r.max}
                  </span>
                </div>
                <p className="text-xs text-[#475569]">{r.note}</p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="space-y-1.5">
              <h3 className="font-semibold text-[#15803D]">Strengths</h3>
              <ul className="space-y-1 text-[#334155] list-disc list-inside">
                {result.strengths.map((s, i) => <li key={i}>{s}</li>)}
              </ul>
            </div>
            <div className="space-y-1.5">
              <h3 className="font-semibold text-[#B91C1C]">Missing Dimensions</h3>
              <ul className="space-y-1 text-[#334155] list-disc list-inside">
                {result.missingDimensions.map((s, i) => <li key={i}>{s}</li>)}
              </ul>
            </div>
          </div>

          <div className="space-y-1.5 text-xs">
            <h3 className="font-semibold text-[#0F172A]">Quotes, Thinkers & Upgrades</h3>
            <ul className="space-y-1 text-[#334155]">
              {result.upgrades.map((u, i) => (
                <li key={i} className="flex items-start gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#1D4ED8] shrink-0 mt-0.5" />
                  <span>{u}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg p-4 space-y-2 text-xs">
            <h3 className="font-semibold text-[#0F172A]">Model High-Scoring Outline</h3>
            <ol className="space-y-1 text-[#334155] list-decimal list-inside">
              {result.modelOutline.map((o, i) => <li key={i}>{o}</li>)}
            </ol>
          </div>
        </div>
      )}
    </div>
  );
}
