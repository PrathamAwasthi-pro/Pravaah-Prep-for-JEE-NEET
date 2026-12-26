import { useMemo, useState } from 'react';
import {
  ArrowRight,
  BookmarkPlus,
  Check,
  Plus,
  RotateCw,
  Trash2,
} from 'lucide-react';
import {
  getSubjectsForTrack,
  SUBJECT_COLORS,
  toLocalDateKey,
  TOPICS_BY_SUBJECT,
  type ExamTrack,
  type ExamType,
  type Subject,
} from '../lib/curriculum';
import type { Flashcard, QuizAttempt } from '../lib/types';

interface MistakeNotebookViewProps {
  examTrack: ExamTrack;
  attempts: QuizAttempt[];
  flashcards: Flashcard[];
  onCreateFlashcard: (input: {
    exam: ExamType;
    subject: Subject;
    topic: string;
    front: string;
    back: string;
  }) => Promise<void>;
  onReviewFlashcard: (card: Flashcard, days: 1 | 3 | 7 | 14) => Promise<void>;
  onDeleteFlashcard: (cardId: string) => Promise<void>;
  onPracticeTopic: (exam: ExamType, subject: Subject, topic: string) => void;
}

export function MistakeNotebookView({
  examTrack,
  attempts,
  flashcards,
  onCreateFlashcard,
  onReviewFlashcard,
  onDeleteFlashcard,
  onPracticeTopic,
}: MistakeNotebookViewProps) {
  const [tab, setTab] = useState<'mistakes' | 'flashcards'>('mistakes');
  const [subjectFilter, setSubjectFilter] = useState<string>('All');
  const [savedKeys, setSavedKeys] = useState<Record<string, boolean>>({});
  const [creatingFromId, setCreatingFromId] = useState<string | null>(null);

  // Flashcard study state
  const today = toLocalDateKey();
  const [activeCardIdx, setActiveCardIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [showNewForm, setShowNewForm] = useState(false);

  const defaultExam: ExamType = examTrack === 'NEET' ? 'NEET' : 'JEE';
  const subjectOptions = useMemo(() => getSubjectsForTrack(examTrack), [examTrack]);
  const [newExam, setNewExam] = useState<ExamType>(defaultExam);
  const [newSubject, setNewSubject] = useState<Subject>(subjectOptions[0] || 'Physics');
  const [newTopic, setNewTopic] = useState<string>(TOPICS_BY_SUBJECT[subjectOptions[0] || 'Physics'][0]);
  const [newFront, setNewFront] = useState('');
  const [newBack, setNewBack] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const mistakes = useMemo(() => {
    return attempts.filter(
      (a) => !a.isCorrect && (subjectFilter === 'All' || a.subject === subjectFilter)
    );
  }, [attempts, subjectFilter]);

  const dueCards = useMemo(() => {
    return flashcards.filter((c) => c.nextReviewDate <= today);
  }, [flashcards, today]);

  const currentDueCard = dueCards[activeCardIdx % Math.max(1, dueCards.length)];

  const handleTurnIntoFlashcard = async (attempt: QuizAttempt) => {
    setCreatingFromId(attempt.id);
    try {
      const correctOption = attempt.options[attempt.correctIndex] || '';
      await onCreateFlashcard({
        exam: attempt.exam,
        subject: attempt.subject,
        topic: attempt.topic,
        front: attempt.question.slice(0, 780),
        back: `Answer: ${correctOption}\n\n${attempt.explanation}`.slice(0, 1380),
      });
      setSavedKeys((prev) => ({ ...prev, [attempt.id]: true }));
    } finally {
      setCreatingFromId(null);
    }
  };

  const handleCreateCustom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFront.trim() || !newBack.trim()) return;
    setSubmitting(true);
    try {
      await onCreateFlashcard({
        exam: newExam,
        subject: newSubject,
        topic: newTopic,
        front: newFront.trim(),
        back: newBack.trim(),
      });
      setNewFront('');
      setNewBack('');
      setShowNewForm(false);
    } finally {
      setSubmitting(false);
    }
  };

  const handleRate = async (days: 1 | 3 | 7 | 14) => {
    if (!currentDueCard) return;
    setFlipped(false);
    await onReviewFlashcard(currentDueCard, days);
    setActiveCardIdx(0);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E2E8F0]">
        <div className="flex items-center gap-6">
          <button
            type="button"
            onClick={() => setTab('mistakes')}
            className={`whitespace-nowrap shrink-0 pb-3 text-sm font-medium border-b-2 transition-colors ${
              tab === 'mistakes'
                ? 'border-[#1D4ED8] text-[#1D4ED8]'
                : 'border-transparent text-[#64748B] hover:text-[#0F172A]'
            }`}
          >
            Mistake notebook ({attempts.filter((a) => !a.isCorrect).length})
          </button>
          <button
            type="button"
            onClick={() => setTab('flashcards')}
            className={`whitespace-nowrap shrink-0 pb-3 text-sm font-medium border-b-2 transition-colors ${
              tab === 'flashcards'
                ? 'border-[#1D4ED8] text-[#1D4ED8]'
                : 'border-transparent text-[#64748B] hover:text-[#0F172A]'
            }`}
          >
            Flashcards ({dueCards.length} due)
          </button>
        </div>

        {tab === 'mistakes' ? (
          <select
            value={subjectFilter}
            onChange={(e) => setSubjectFilter(e.target.value)}
            className="mb-2 rounded-md border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-medium text-[#0F172A]"
          >
            <option value="All">All subjects</option>
            {subjectOptions.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        ) : (
          <button
            type="button"
            onClick={() => setShowNewForm((v) => !v)}
            className="mb-2 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md bg-[#1D4ED8] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#1E40AF]"
          >
            <Plus className="h-3.5 w-3.5" />
            New flashcard
          </button>
        )}
      </div>

      {tab === 'mistakes' ? (
        mistakes.length === 0 ? (
          <div className="border border-[#E2E8F0] bg-white rounded-lg px-6 py-12 text-center space-y-1">
            <p className="font-display text-base font-semibold text-[#0F172A]">No recorded mistakes</p>
            <p className="text-sm text-[#64748B]">
              Incorrect answers from the Quiz Chatbot and Mock Tests appear here automatically for revision.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {mistakes.map((m) => {
              const chosen = m.options[m.selectedIndex] ?? '—';
              const right = m.options[m.correctIndex] ?? '—';
              const alreadySaved = savedKeys[m.id];

              return (
                <article key={m.id} className="border border-[#E2E8F0] bg-white rounded-lg p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-2 font-medium text-[#64748B]">
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: SUBJECT_COLORS[m.subject] }}
                      />
                      {m.exam} · {m.subject} · {m.topic}
                    </span>
                    <span className="font-mono text-[#64748B]">{m.difficulty}</span>
                  </div>

                  <p className="text-sm font-medium text-[#0F172A] leading-relaxed">{m.question}</p>

                  <div className="grid gap-2 sm:grid-cols-2 text-xs">
                    <div className="rounded-md border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-[#991B1B]">
                      <span className="font-semibold">Your answer: </span>
                      {chosen}
                    </div>
                    <div className="rounded-md border border-[#BBF7D0] bg-[#F0FDF4] px-3 py-2 text-[#166534]">
                      <span className="font-semibold">Correct answer: </span>
                      {right}
                    </div>
                  </div>

                  <p className="text-xs leading-relaxed text-[#475569]">{m.explanation}</p>

                  <div className="flex flex-wrap items-center gap-3 border-t border-[#E2E8F0] pt-3">
                    <button
                      type="button"
                      disabled={creatingFromId === m.id || alreadySaved}
                      onClick={() => handleTurnIntoFlashcard(m)}
                      className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md border border-[#E2E8F0] px-3 py-1.5 text-xs font-medium text-[#0F172A] hover:bg-[#F8FAFC] disabled:opacity-60"
                    >
                      {alreadySaved ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-[#15803D]" /> Added to flashcards
                        </>
                      ) : (
                        <>
                          <BookmarkPlus className="h-3.5 w-3.5" />
                          {creatingFromId === m.id ? 'Saving...' : 'Create flashcard'}
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => onPracticeTopic(m.exam, m.subject, m.topic)}
                      className="inline-flex items-center gap-1 whitespace-nowrap shrink-0 text-xs font-medium text-[#1D4ED8] hover:underline"
                    >
                      Retry topic <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )
      ) : (
        <div className="space-y-6">
          {showNewForm && (
            <form
              onSubmit={handleCreateCustom}
              className="border border-[#E2E8F0] bg-white rounded-lg p-5 space-y-4"
            >
              <h3 className="font-display text-sm font-semibold text-[#0F172A]">Create flashcard</h3>
              <div className="grid gap-3 sm:grid-cols-3">
                <select
                  value={newExam}
                  onChange={(e) => setNewExam(e.target.value as ExamType)}
                  className="rounded-md border border-[#E2E8F0] px-3 py-2 text-sm text-[#0F172A]"
                >
                  <option value="JEE">JEE</option>
                  <option value="NEET">NEET</option>
                </select>
                <select
                  value={newSubject}
                  onChange={(e) => {
                    const subj = e.target.value as Subject;
                    setNewSubject(subj);
                    setNewTopic(TOPICS_BY_SUBJECT[subj][0]);
                  }}
                  className="rounded-md border border-[#E2E8F0] px-3 py-2 text-sm text-[#0F172A]"
                >
                  {subjectOptions.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
                <select
                  value={newTopic}
                  onChange={(e) => setNewTopic(e.target.value)}
                  className="rounded-md border border-[#E2E8F0] px-3 py-2 text-sm text-[#0F172A]"
                >
                  {TOPICS_BY_SUBJECT[newSubject].map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <textarea
                rows={2}
                required
                placeholder="Front (question, concept prompt, or formula name)"
                value={newFront}
                onChange={(e) => setNewFront(e.target.value)}
                className="w-full rounded-md border border-[#E2E8F0] px-3 py-2 text-sm text-[#0F172A] focus:border-[#1D4ED8] focus:outline-none"
              />
              <textarea
                rows={3}
                required
                placeholder="Back (answer, derivation, or key trap to remember)"
                value={newBack}
                onChange={(e) => setNewBack(e.target.value)}
                className="w-full rounded-md border border-[#E2E8F0] px-3 py-2 text-sm text-[#0F172A] focus:border-[#1D4ED8] focus:outline-none"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowNewForm(false)}
                  className="rounded-md border border-[#E2E8F0] px-3.5 py-1.5 text-xs font-medium text-[#475569]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-md bg-[#1D4ED8] px-4 py-1.5 text-xs font-medium text-white hover:bg-[#1E40AF] disabled:opacity-60"
                >
                  {submitting ? 'Saving...' : 'Save card'}
                </button>
              </div>
            </form>
          )}

          {currentDueCard ? (
            <div className="border border-[#E2E8F0] bg-white rounded-lg p-6 space-y-5">
              <div className="flex items-center justify-between text-xs text-[#64748B]">
                <span>
                  Due queue · {dueCards.length} card{dueCards.length === 1 ? '' : 's'} remaining
                </span>
                <span className="font-medium text-[#0F172A]">
                  {currentDueCard.subject} · {currentDueCard.topic}
                </span>
              </div>

              <button
                type="button"
                onClick={() => setFlipped((f) => !f)}
                className="w-full min-h-[160px] rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-6 text-left flex flex-col justify-between hover:border-[#CBD5E1] transition-colors"
              >
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                  {flipped ? 'Answer / Explanation' : 'Prompt (click to reveal)'}
                </span>
                <p className="whitespace-pre-wrap text-base leading-relaxed text-[#0F172A] my-3">
                  {flipped ? currentDueCard.back : currentDueCard.front}
                </p>
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1D4ED8]">
                  <RotateCw className="h-3.5 w-3.5" />
                  {flipped ? 'Show prompt' : 'Flip card'}
                </span>
              </button>

              {flipped && (
                <div className="space-y-2">
                  <p className="text-xs font-medium text-[#64748B]">Schedule next review interval:</p>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <button
                      type="button"
                      onClick={() => handleRate(1)}
                      className="rounded-md border border-[#FECACA] bg-[#FEF2F2] py-2 text-xs font-semibold text-[#991B1B] hover:bg-[#FEE2E2]"
                    >
                      Again · 1 day
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRate(3)}
                      className="rounded-md border border-[#FDE68A] bg-[#FFFBEB] py-2 text-xs font-semibold text-[#92400E] hover:bg-[#FEF3C7]"
                    >
                      Hard · 3 days
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRate(7)}
                      className="rounded-md border border-[#BFDBFE] bg-[#EFF6FF] py-2 text-xs font-semibold text-[#1E40AF] hover:bg-[#DBEAFE]"
                    >
                      Good · 7 days
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRate(14)}
                      className="rounded-md border border-[#BBF7D0] bg-[#F0FDF4] py-2 text-xs font-semibold text-[#166534] hover:bg-[#DCFCE7]"
                    >
                      Easy · 14 days
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="border border-[#E2E8F0] bg-white rounded-lg px-6 py-10 text-center space-y-1">
              <p className="font-display text-base font-semibold text-[#0F172A]">All caught up for today</p>
              <p className="text-sm text-[#64748B]">
                Turn missed questions from the Mistake Notebook into flashcards or create a custom card above.
              </p>
            </div>
          )}

          {flashcards.length > 0 && (
            <section className="border border-[#E2E8F0] bg-white rounded-lg overflow-hidden">
              <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-3">
                <h3 className="font-display text-sm font-semibold text-[#0F172A]">All flashcards</h3>
                <span className="font-mono text-xs text-[#64748B] tabular-nums">{flashcards.length} total</span>
              </div>
              <div className="divide-y divide-[#E2E8F0]">
                {flashcards.map((c) => (
                  <div key={c.id} className="flex items-start justify-between gap-4 px-5 py-3.5">
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-[#64748B]">
                        {c.subject} · {c.topic} · Next review{' '}
                        <span className="font-mono text-[#0F172A]">{c.nextReviewDate}</span>
                      </p>
                      <p className="text-sm text-[#0F172A] mt-0.5 truncate">{c.front}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteFlashcard(c.id)}
                      className="shrink-0 rounded-md p-1.5 text-[#64748B] hover:bg-[#FEF2F2] hover:text-[#B91C1C]"
                      title="Delete flashcard"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
