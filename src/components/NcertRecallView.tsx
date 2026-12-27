import { useState } from 'react';
import { AlertCircle, BookmarkPlus, Check, CheckCircle2, Loader2, Sparkles, XCircle } from 'lucide-react';
import { TOPICS_BY_SUBJECT, type ExamTrack, type ExamType, type Subject } from '../lib/curriculum';
import type { NcertRecallItem } from '../lib/types';

interface NcertRecallViewProps {
  examTrack: ExamTrack;
  onSaveAsFlashcard: (input: {
    exam: ExamType;
    subject: Subject;
    topic: string;
    front: string;
    back: string;
  }) => Promise<void>;
}

export function NcertRecallView({ examTrack, onSaveAsFlashcard }: NcertRecallViewProps) {
  const initialExam: ExamType =
    examTrack === 'NEET' ? 'NEET' : examTrack === 'UPSC' ? 'UPSC' : 'JEE';
  const initialSubject: Subject =
    initialExam === 'NEET' ? 'Biology' : initialExam === 'UPSC' ? 'Polity' : 'Chemistry';
  const [exam, setExam] = useState<ExamType>(initialExam);
  const [subject, setSubject] = useState<Subject>(initialSubject);
  const [topic, setTopic] = useState<string>(TOPICS_BY_SUBJECT[initialSubject][0]);

  const subjectChoices: Subject[] =
    exam === 'UPSC'
      ? ['Polity', 'History', 'Geography', 'Economy', 'Environment', 'Science & Tech']
      : exam === 'JEE'
      ? ['Physics', 'Chemistry', 'Mathematics']
      : ['Biology', 'Chemistry', 'Physics'];

  const [items, setItems] = useState<NcertRecallItem[]>([]);
  const [responses, setResponses] = useState<Record<string, string>>({});
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [savedCards, setSavedCards] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleGenerate = async () => {
    setLoading(true);
    setError(null);
    setResponses({});
    setChecked({});
    setSavedCards({});
    try {
      const res = await fetch('/api/ncert/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ exam, subject, topic }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not generate NCERT recall deck.');
      setItems(Array.isArray(data.items) ? data.items : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate NCERT drill.');
    } finally {
      setLoading(false);
    }
  };

  const evaluateItem = (item: NcertRecallItem): boolean => {
    const userVal = (responses[item.id] || '').trim().toLowerCase();
    const expected = item.answer.trim().toLowerCase();
    if (!userVal) return false;
    return userVal === expected || (item.kind === 'fill-blank' && expected.includes(userVal) && userVal.length >= 3);
  };

  const handleCheck = (itemId: string) => {
    setChecked((prev) => ({ ...prev, [itemId]: true }));
  };

  const handleSaveCard = async (item: NcertRecallItem) => {
    await onSaveAsFlashcard({
      exam,
      subject,
      topic,
      front: item.statement,
      back: `Answer: ${item.answer}\n\n${item.explanation}\nTrap: ${item.trapNote}`,
    });
    setSavedCards((prev) => ({ ...prev, [item.id]: true }));
  };

  const scoreCount = items.filter((item) => checked[item.id] && evaluateItem(item)).length;
  const checkedCount = Object.keys(checked).length;

  return (
    <div className="space-y-6">
      <div className="border border-[#E2E8F0] bg-white rounded-xl p-5 space-y-4">
        <div>
          <h2 className="font-display text-base font-semibold text-[#0F172A]">NCERT Active-Recall Drill</h2>
          <p className="text-xs text-[#64748B] mt-0.5">
            Tough, trap-rich True/False and Fill-in-the-Blank drills targeting subtle exceptions, conditional clauses, reversals, and rank-decider NCERT lines.
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-[110px_150px_1fr_auto]">
          <select
            value={exam}
            onChange={(e) => {
              const next = e.target.value as ExamType;
              setExam(next);
              const nextChoices: Subject[] =
                next === 'UPSC'
                  ? ['Polity', 'History', 'Geography', 'Economy', 'Environment', 'Science & Tech']
                  : next === 'JEE'
                  ? ['Physics', 'Chemistry', 'Mathematics']
                  : ['Biology', 'Chemistry', 'Physics'];
              if (!nextChoices.includes(subject)) {
                setSubject(nextChoices[0]);
                setTopic(TOPICS_BY_SUBJECT[nextChoices[0]][0]);
              }
            }}
            className="rounded-md border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#0F172A]"
          >
            <option value="NEET">NEET</option>
            <option value="JEE">JEE</option>
            <option value="UPSC">UPSC</option>
          </select>
          <select
            value={subject}
            onChange={(e) => {
              const s = e.target.value as Subject;
              setSubject(s);
              setTopic(TOPICS_BY_SUBJECT[s][0]);
            }}
            className="rounded-md border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#0F172A]"
          >
            {subjectChoices.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <select
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            className="rounded-md border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#0F172A]"
          >
            {TOPICS_BY_SUBJECT[subject].map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={loading}
            onClick={handleGenerate}
            className="inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 rounded-md bg-[#1D4ED8] px-4 py-2 text-sm font-medium text-white hover:bg-[#1E40AF] disabled:opacity-60"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            {loading ? 'Generating...' : 'Generate 6 items'}
          </button>
        </div>

        {error && (
          <div className="flex items-start gap-2 rounded-md border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs text-[#991B1B]">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}
      </div>

      {items.length > 0 && (
        <div className="flex items-center justify-between text-xs text-[#475569] px-1 tabular-nums">
          <span>
            {subject} · {topic}
          </span>
          <span className="font-mono font-semibold text-[#0F172A]">
            Checked {checkedCount}/{items.length} · Score {scoreCount}/{checkedCount || items.length}
          </span>
        </div>
      )}

      {items.length === 0 && !loading ? (
        <div className="border border-[#E2E8F0] bg-white rounded-xl px-6 py-12 text-center space-y-1">
          <p className="font-display text-base font-semibold text-[#0F172A]">Ready for rapid NCERT recall</p>
          <p className="text-sm text-[#64748B]">
            Choose a {exam === 'UPSC' ? 'Polity, History, Geography, Economy, Environment, or S&T' : 'Biology, Chemistry, or Physics'} chapter above to generate 6 targeted True/False and Fill-in-the-Blank NCERT traps.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {items.map((item, idx) => {
            const isChecked = !!checked[item.id];
            const isCorrect = isChecked && evaluateItem(item);
            return (
              <article key={item.id} className="border border-[#E2E8F0] bg-white rounded-xl p-5 space-y-3">
                <div className="flex items-center justify-between text-xs text-[#64748B]">
                  <span className="font-mono font-semibold">
                    #{idx + 1} · {item.kind === 'true-false' ? 'True / False' : 'Fill in the blank'}
                  </span>
                  {isChecked && (
                    <span
                      className={`inline-flex items-center gap-1 font-semibold ${
                        isCorrect ? 'text-[#15803D]' : 'text-[#B91C1C]'
                      }`}
                    >
                      {isCorrect ? <CheckCircle2 className="h-3.5 w-3.5" /> : <XCircle className="h-3.5 w-3.5" />}
                      {isCorrect ? 'Exact match' : `Answer: ${item.answer}`}
                    </span>
                  )}
                </div>

                <p className="text-sm font-medium text-[#0F172A] leading-relaxed">{item.statement}</p>

                {item.kind === 'true-false' ? (
                  <div className="flex items-center gap-2.5">
                    {(['True', 'False'] as const).map((opt) => {
                      const selected = responses[item.id] === opt;
                      return (
                        <button
                          key={opt}
                          type="button"
                          disabled={isChecked}
                          onClick={() => {
                            setResponses((prev) => ({ ...prev, [item.id]: opt }));
                            setChecked((prev) => ({ ...prev, [item.id]: true }));
                          }}
                          className={`px-4 py-1.5 rounded-md border text-xs font-semibold transition-colors ${
                            selected
                              ? 'border-[#1D4ED8] bg-[#EFF6FF] text-[#1D4ED8]'
                              : 'border-[#E2E8F0] text-[#334155] hover:bg-[#F8FAFC]'
                          }`}
                        >
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      disabled={isChecked}
                      value={responses[item.id] || ''}
                      onChange={(e) => setResponses((prev) => ({ ...prev, [item.id]: e.target.value }))}
                      placeholder="Type exact NCERT term or value..."
                      className="flex-1 min-w-[200px] rounded-md border border-[#CBD5E1] px-3 py-1.5 text-sm text-[#0F172A] focus:border-[#1D4ED8] focus:outline-none"
                    />
                    {!isChecked && (
                      <button
                        type="button"
                        onClick={() => handleCheck(item.id)}
                        className="rounded-md bg-[#0F172A] px-4 py-1.5 text-xs font-medium text-white hover:bg-[#1E293B]"
                      >
                        Check
                      </button>
                    )}
                  </div>
                )}

                {isChecked && (
                  <div className="border-t border-[#E2E8F0] pt-3 space-y-2">
                    <p className="text-xs text-[#334155] leading-relaxed">{item.explanation}</p>
                    <p className="text-xs text-[#B45309]">
                      <span className="font-semibold">NCERT trap: </span>
                      {item.trapNote}
                    </p>
                    <button
                      type="button"
                      disabled={!!savedCards[item.id]}
                      onClick={() => handleSaveCard(item)}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1D4ED8] hover:underline disabled:text-[#15803D]"
                    >
                      {savedCards[item.id] ? (
                        <>
                          <Check className="h-3.5 w-3.5" /> Saved to Flashcards
                        </>
                      ) : (
                        <>
                          <BookmarkPlus className="h-3.5 w-3.5" /> Save as flashcard
                        </>
                      )}
                    </button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
