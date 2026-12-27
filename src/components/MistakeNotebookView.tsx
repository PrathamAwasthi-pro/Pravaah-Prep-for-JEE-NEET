import { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BookmarkPlus,
  Camera,
  Check,
  Loader2,
  Plus,
  RotateCw,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import {
  getDefaultExamForTrack,
  getSubjectsForTrack,
  SUBJECTS_BY_EXAM,
  SUBJECT_COLORS,
  toLocalDateKey,
  TOPICS_BY_SUBJECT,
  type ExamTrack,
  type ExamType,
  type Subject,
} from '../lib/curriculum';
import { ERROR_TAG_COLORS, ERROR_TAGS, loadMistakeTags, saveMistakeTags } from '../lib/mistakeTags';
import type { ErrorTag, Flashcard, QuizAttempt, ScannedFlashcard } from '../lib/types';

interface MistakeNotebookViewProps {
  uid?: string;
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
  uid = 'default',
  examTrack,
  attempts,
  flashcards,
  onCreateFlashcard,
  onReviewFlashcard,
  onDeleteFlashcard,
  onPracticeTopic,
}: MistakeNotebookViewProps) {
  const [tab, setTab] = useState<'mistakes' | 'flashcards' | 'scan'>('mistakes');
  const [subjectFilter, setSubjectFilter] = useState<string>('All');
  const [tagFilter, setTagFilter] = useState<'All' | 'Untagged' | ErrorTag>('All');
  const [savedKeys, setSavedKeys] = useState<Record<string, boolean>>({});
  const [creatingFromId, setCreatingFromId] = useState<string | null>(null);
  const [mistakeTags, setMistakeTags] = useState<Record<string, ErrorTag>>(() => loadMistakeTags(uid));

  // Flashcard study state
  const today = toLocalDateKey();
  const [activeCardIdx, setActiveCardIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [showNewForm, setShowNewForm] = useState(false);

  const defaultExam: ExamType = getDefaultExamForTrack(examTrack);
  const subjectOptions = useMemo(() => getSubjectsForTrack(examTrack), [examTrack]);
  const [newExam, setNewExam] = useState<ExamType>(defaultExam);
  const formSubjectOptions = useMemo(() => SUBJECTS_BY_EXAM[newExam], [newExam]);
  const [newSubject, setNewSubject] = useState<Subject>(SUBJECTS_BY_EXAM[defaultExam][0]);
  const [newTopic, setNewTopic] = useState<string>(TOPICS_BY_SUBJECT[SUBJECTS_BY_EXAM[defaultExam][0]][0]);
  const [newFront, setNewFront] = useState('');
  const [newBack, setNewBack] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Notes scanner state
  const [scanText, setScanText] = useState('');
  const [scanImage, setScanImage] = useState<{ base64: string; mime: 'image/png' | 'image/jpeg' | 'image/webp'; name: string } | null>(null);
  const [scanLoading, setScanLoading] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [scannedCards, setScannedCards] = useState<ScannedFlashcard[]>([]);
  const [savingAllScanned, setSavingAllScanned] = useState(false);

  const handleSetTag = (attemptId: string, tag: ErrorTag | '') => {
    setMistakeTags((prev) => {
      const next = { ...prev };
      if (!tag) delete next[attemptId];
      else next[attemptId] = tag;
      saveMistakeTags(uid, next);
      return next;
    });
  };

  const allMistakes = useMemo(() => attempts.filter((a) => !a.isCorrect), [attempts]);

  const errorTagStats = useMemo(() => {
    const counts: Record<ErrorTag, number> = {
      'Conceptual gap': 0,
      'Silly calculation': 0,
      'Misread question': 0,
      'Time pressure': 0,
      Guess: 0,
    };
    const marksLostMap: Record<ErrorTag, number> = {
      'Conceptual gap': 0,
      'Silly calculation': 0,
      'Misread question': 0,
      'Time pressure': 0,
      Guess: 0,
    };
    allMistakes.forEach((m) => {
      const tag = mistakeTags[m.id];
      if (tag) {
        counts[tag] += 1;
        marksLostMap[tag] += m.exam === 'UPSC' ? 2.66 : 5;
      }
    });
    return ERROR_TAGS.map((tag) => ({
      tag,
      count: counts[tag],
      marksLost: Number(marksLostMap[tag].toFixed(1)),
      color: ERROR_TAG_COLORS[tag],
    }));
  }, [allMistakes, mistakeTags]);

  const taggedCount = errorTagStats.reduce((s, x) => s + x.count, 0);

  const mistakes = useMemo(() => {
    return allMistakes.filter((a) => {
      if (subjectFilter !== 'All' && a.subject !== subjectFilter) return false;
      const t = mistakeTags[a.id];
      if (tagFilter === 'Untagged' && t) return false;
      if (tagFilter !== 'All' && tagFilter !== 'Untagged' && t !== tagFilter) return false;
      return true;
    });
  }, [allMistakes, subjectFilter, tagFilter, mistakeTags]);

  const handleScanFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setScanError('Upload a PNG, JPEG, or WebP photo of your notes.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setScanImage({
        base64: String(reader.result || ''),
        mime: file.type as 'image/png' | 'image/jpeg' | 'image/webp',
        name: file.name,
      });
      setScanError(null);
    };
    reader.readAsDataURL(file);
  };

  const handleExtractCards = async () => {
    if (!scanText.trim() && !scanImage) {
      setScanError('Upload a note photo or paste study text first.');
      return;
    }
    setScanLoading(true);
    setScanError(null);
    setScannedCards([]);
    try {
      const res = await fetch('/api/notes/scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          exam: newExam,
          subject: newSubject,
          topic: newTopic,
          notesText: scanText.trim(),
          ...(scanImage ? { imageBase64: scanImage.base64, imageMimeType: scanImage.mime } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to scan notes.');
      setScannedCards((data.cards || []) as ScannedFlashcard[]);
    } catch (err) {
      setScanError(err instanceof Error ? err.message : 'Unable to extract flashcards.');
    } finally {
      setScanLoading(false);
    }
  };

  const handleSaveAllScanned = async () => {
    if (scannedCards.length === 0) return;
    setSavingAllScanned(true);
    try {
      for (const c of scannedCards) {
        await onCreateFlashcard({
          exam: newExam,
          subject: c.subject,
          topic: c.topic,
          front: c.front,
          back: c.back,
        });
      }
      setScannedCards([]);
      setScanText('');
      setScanImage(null);
      setTab('flashcards');
    } finally {
      setSavingAllScanned(false);
    }
  };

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
          <button
            type="button"
            onClick={() => setTab('scan')}
            className={`whitespace-nowrap shrink-0 pb-3 text-sm font-medium border-b-2 transition-colors ${
              tab === 'scan'
                ? 'border-[#1D4ED8] text-[#1D4ED8]'
                : 'border-transparent text-[#64748B] hover:text-[#0F172A]'
            }`}
          >
            Scan notes
          </button>
        </div>

        {tab === 'mistakes' ? (
          <div className="flex items-center gap-2 mb-2">
            <select
              value={tagFilter}
              onChange={(e) => setTagFilter(e.target.value as 'All' | 'Untagged' | ErrorTag)}
              aria-label="Filter by error type"
              className="rounded-md border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs font-medium text-[#0F172A]"
            >
              <option value="All">All error types</option>
              <option value="Untagged">Untagged</option>
              {ERROR_TAGS.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
            <select
              value={subjectFilter}
              onChange={(e) => setSubjectFilter(e.target.value)}
              className="rounded-md border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-medium text-[#0F172A]"
            >
              <option value="All">All subjects</option>
              {subjectOptions.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
        ) : tab === 'flashcards' ? (
          <button
            type="button"
            onClick={() => setShowNewForm((v) => !v)}
            className="mb-2 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md bg-[#1D4ED8] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#1E40AF]"
          >
            <Plus className="h-3.5 w-3.5" />
            New flashcard
          </button>
        ) : null}
      </div>

      {tab === 'scan' ? (
        <div className="space-y-5">
          <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-4">
            <div className="space-y-1">
              <h3 className="text-base font-semibold text-[#0F172A] flex items-center gap-2">
                <Camera className="w-4 h-4 text-[#1D4ED8]" />
                Photo & Notes-to-Flashcard Scanner
              </h3>
              <p className="text-xs text-[#64748B]">
                Upload a photo of textbook pages/handwritten notes or paste text to auto-extract spaced-repetition cards.
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <select
                value={newExam}
                onChange={(e) => {
                  const nextExam = e.target.value as ExamType;
                  setNewExam(nextExam);
                  const allowed = SUBJECTS_BY_EXAM[nextExam];
                  if (!allowed.includes(newSubject)) {
                    setNewSubject(allowed[0]);
                    setNewTopic(TOPICS_BY_SUBJECT[allowed[0]][0]);
                  }
                }}
                className="h-9 rounded-md border border-[#CBD5E1] px-3 text-xs text-[#0F172A]"
              >
                <option value="JEE">JEE</option>
                <option value="NEET">NEET</option>
                <option value="UPSC">UPSC</option>
              </select>
              <select
                value={newSubject}
                onChange={(e) => {
                  const subj = e.target.value as Subject;
                  setNewSubject(subj);
                  setNewTopic(TOPICS_BY_SUBJECT[subj][0]);
                }}
                className="h-9 rounded-md border border-[#CBD5E1] px-3 text-xs text-[#0F172A]"
              >
                {formSubjectOptions.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
              <select
                value={newTopic}
                onChange={(e) => setNewTopic(e.target.value)}
                className="h-9 rounded-md border border-[#CBD5E1] px-3 text-xs text-[#0F172A]"
              >
                {TOPICS_BY_SUBJECT[newSubject].map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-[#0F172A] bg-[#F1F5F9] hover:bg-[#E2E8F0] rounded-lg cursor-pointer">
                <Camera className="w-3.5 h-3.5" />
                {scanImage ? scanImage.name : 'Upload note photo'}
                <input type="file" accept="image/png,image/jpeg,image/webp" onChange={handleScanFile} className="hidden" />
              </label>
              {scanImage && (
                <button
                  type="button"
                  onClick={() => setScanImage(null)}
                  className="text-xs text-[#B91C1C] hover:underline"
                >
                  Remove photo
                </button>
              )}
            </div>

            <textarea
              rows={4}
              value={scanText}
              onChange={(e) => setScanText(e.target.value)}
              placeholder="Or paste textbook excerpts, class notes, reactions, or NCERT paragraphs here..."
              className="w-full rounded-lg border border-[#CBD5E1] p-3 text-xs text-[#0F172A] focus:border-[#1D4ED8] focus:outline-none"
            />

            {scanError && (
              <div className="p-3 text-xs text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-lg flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{scanError}</span>
              </div>
            )}

            <button
              type="button"
              onClick={() => void handleExtractCards()}
              disabled={scanLoading}
              className="inline-flex items-center gap-2 px-5 py-2 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-60 rounded-lg"
            >
              {scanLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
              {scanLoading ? 'Extracting flashcards...' : 'Extract flashcards'}
            </button>
          </div>

          {scannedCards.length > 0 && (
            <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-sm font-semibold text-[#0F172A]">Preview ({scannedCards.length} extracted cards)</h4>
                <button
                  type="button"
                  disabled={savingAllScanned}
                  onClick={() => void handleSaveAllScanned()}
                  className="px-4 py-1.5 text-xs font-semibold text-white bg-[#15803D] hover:bg-[#166534] disabled:opacity-60 rounded-lg"
                >
                  {savingAllScanned ? 'Saving...' : 'Save all to flashcards'}
                </button>
              </div>
              <div className="divide-y divide-[#F1F5F9]">
                {scannedCards.map((c, idx) => (
                  <div key={idx} className="py-3 flex items-start justify-between gap-3">
                    <div className="space-y-1 text-xs flex-1">
                      <p className="font-semibold text-[#0F172A]">{c.front}</p>
                      <p className="text-[#475569]">{c.back}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setScannedCards((prev) => prev.filter((_, i) => i !== idx))}
                      className="text-[#64748B] hover:text-[#B91C1C] p-1"
                      aria-label="Remove extracted card"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : tab === 'mistakes' ? (
        <div className="space-y-5">
          {allMistakes.length > 0 && (
            <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-[#0F172A]">Why I got it wrong — mark swing analysis</h3>
                  <p className="text-xs text-[#64748B]">
                    {taggedCount} of {allMistakes.length} mistakes tagged · each wrong attempt costs a 5-mark swing (+4 missed − 1 penalty)
                  </p>
                </div>
              </div>
              {taggedCount > 0 && (
                <div className="h-[180px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={errorTagStats} margin={{ top: 6, right: 8, left: -18, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                      <XAxis dataKey="tag" tick={{ fill: '#64748B', fontSize: 10 }} axisLine={{ stroke: '#E2E8F0' }} tickLine={false} />
                      <YAxis tick={{ fill: '#64748B', fontSize: 11 }} axisLine={false} tickLine={false} allowDecimals={false} />
                      <Tooltip
                        formatter={(val) => [`${val} marks swing`, 'Lost']}
                        contentStyle={{ backgroundColor: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: '8px', fontSize: '12px' }}
                      />
                      <Bar dataKey="marksLost" radius={[3, 3, 0, 0]} maxBarSize={42}>
                        {errorTagStats.map((entry) => (
                          <Cell key={entry.tag} fill={entry.color} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          )}

          {mistakes.length === 0 ? (
            <div className="border border-[#E2E8F0] bg-white rounded-lg px-6 py-12 text-center space-y-1">
              <p className="font-display text-base font-semibold text-[#0F172A]">No matching mistakes</p>
              <p className="text-sm text-[#64748B]">
                Incorrect answers from the Quiz Chatbot and Mock Tests appear here automatically for revision and error tagging.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {mistakes.map((m) => {
                const chosen = m.options[m.selectedIndex] ?? '—';
                const right = m.options[m.correctIndex] ?? '—';
                const alreadySaved = savedKeys[m.id];
                const currentTag = mistakeTags[m.id] || '';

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
                      <select
                        value={currentTag}
                        onChange={(e) => handleSetTag(m.id, e.target.value as ErrorTag | '')}
                        aria-label="Tag error reason"
                        className="h-7 px-2 text-xs font-medium bg-[#F8FAFC] border border-[#CBD5E1] rounded-md text-[#0F172A]"
                      >
                        <option value="">Tag reason...</option>
                        {ERROR_TAGS.map((t) => (
                          <option key={t} value={t}>{t}</option>
                        ))}
                      </select>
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
          )}
        </div>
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
                  onChange={(e) => {
                    const nextExam = e.target.value as ExamType;
                    setNewExam(nextExam);
                    const allowed = SUBJECTS_BY_EXAM[nextExam];
                    if (!allowed.includes(newSubject)) {
                      setNewSubject(allowed[0]);
                      setNewTopic(TOPICS_BY_SUBJECT[allowed[0]][0]);
                    }
                  }}
                  className="rounded-md border border-[#E2E8F0] px-3 py-2 text-sm text-[#0F172A]"
                >
                  <option value="JEE">JEE</option>
                  <option value="NEET">NEET</option>
                  <option value="UPSC">UPSC</option>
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
                  {formSubjectOptions.map((s) => (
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
