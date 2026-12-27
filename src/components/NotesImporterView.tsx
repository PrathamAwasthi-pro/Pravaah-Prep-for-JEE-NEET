import { useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FileUp,
  Layers,
  Loader2,
  Sparkles,
  Trash2,
  XCircle,
} from 'lucide-react';
import {
  getDefaultExamForTrack,
  SUBJECTS_BY_EXAM,
  TOPICS_BY_SUBJECT,
  type ExamTrack,
  type ExamType,
  type Subject,
} from '../lib/curriculum';

interface NotesImporterViewProps {
  examTrack: ExamTrack;
  onSaveFlashcardsBatch: (
    cards: Array<{ exam: ExamType; subject: Subject; topic: string; front: string; back: string }>,
  ) => Promise<void>;
}

interface ImportedPack {
  summary: string;
  flashcards: Array<{ exam: ExamType; subject: Subject; topic: string; front: string; back: string }>;
  quiz: Array<{ question: string; options: string[]; correctIndex: number; explanation: string }>;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D'];

export function NotesImporterView({ examTrack, onSaveFlashcardsBatch }: NotesImporterViewProps) {
  const defaultExam = getDefaultExamForTrack(examTrack);
  const [exam, setExam] = useState<ExamType>(defaultExam);
  const [subject, setSubject] = useState<Subject>(SUBJECTS_BY_EXAM[defaultExam][0]);
  const [topic, setTopic] = useState<string>(TOPICS_BY_SUBJECT[SUBJECTS_BY_EXAM[defaultExam][0]][0]);
  const [notesText, setNotesText] = useState('');
  const [pdfFile, setPdfFile] = useState<{ name: string; base64: string; sizeKb: number } | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pack, setPack] = useState<ImportedPack | null>(null);
  const [savingCards, setSavingCards] = useState(false);
  const [cardsSaved, setCardsSaved] = useState(false);
  const [answers, setAnswers] = useState<Record<number, number>>({});

  const handleFilePick = (file: File | undefined) => {
    if (!file) return;
    setError(null);
    if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
      if (file.size > 4.5 * 1024 * 1024) {
        setError('PDF file must be under 4.5 MB.');
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        setPdfFile({
          name: file.name,
          base64: String(reader.result || ''),
          sizeKb: Math.round(file.size / 1024),
        });
      };
      reader.readAsDataURL(file);
      return;
    }

    if (file.type.startsWith('text/') || /\.(txt|md)$/i.test(file.name)) {
      const reader = new FileReader();
      reader.onload = () => {
        setNotesText(String(reader.result || '').slice(0, 28000));
        setPdfFile(null);
      };
      reader.readAsText(file);
      return;
    }

    setError('Upload a PDF, TXT, or Markdown (.md) file, or paste your lecture notes below.');
  };

  const handleGenerate = async () => {
    if (!pdfFile && notesText.trim().length < 30) {
      setError('Upload a PDF/text file or paste at least 30 characters of lecture notes.');
      return;
    }
    setLoading(true);
    setError(null);
    setPack(null);
    setAnswers({});
    setCardsSaved(false);
    try {
      const res = await fetch('/api/importer/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          exam,
          subject,
          topic,
          text: notesText.trim() || undefined,
          pdfBase64: pdfFile?.base64,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not process uploaded notes.');
      setPack(data as ImportedPack);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Notes import failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleSaveAllCards = async () => {
    if (!pack || pack.flashcards.length === 0 || cardsSaved) return;
    setSavingCards(true);
    try {
      await onSaveFlashcardsBatch(pack.flashcards);
      setCardsSaved(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save flashcards.');
    } finally {
      setSavingCards(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4">
        <div>
          <h2 className="font-display text-lg font-semibold text-[#0F172A]">
            PDF & Notes → Flashcards & Quiz Importer
          </h2>
          <p className="text-sm text-[#64748B]">
            Upload coaching PDFs, TXT/MD lecture notes, or paste raw text to instantly build a chapter summary, spaced-repetition cards, and 5 hard MCQs.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <label className="space-y-1">
            <span className="text-xs font-medium text-[#475569]">Exam</span>
            <select
              value={exam}
              onChange={(e) => {
                const next = e.target.value as ExamType;
                setExam(next);
                const nextSubj = SUBJECTS_BY_EXAM[next][0];
                setSubject(nextSubj);
                setTopic(TOPICS_BY_SUBJECT[nextSubj][0]);
              }}
              className="w-full h-9 rounded-lg border border-[#CBD5E1] bg-white px-2.5 text-xs text-[#0F172A]"
            >
              <option value="JEE">JEE</option>
              <option value="NEET">NEET</option>
              <option value="UPSC">UPSC</option>
            </select>
          </label>

          <label className="space-y-1">
            <span className="text-xs font-medium text-[#475569]">Subject</span>
            <select
              value={subject}
              onChange={(e) => {
                const next = e.target.value as Subject;
                setSubject(next);
                setTopic(TOPICS_BY_SUBJECT[next][0]);
              }}
              className="w-full h-9 rounded-lg border border-[#CBD5E1] bg-white px-2.5 text-xs text-[#0F172A]"
            >
              {SUBJECTS_BY_EXAM[exam].map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1">
            <span className="text-xs font-medium text-[#475569]">Chapter</span>
            <select
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              className="w-full h-9 rounded-lg border border-[#CBD5E1] bg-white px-2.5 text-xs text-[#0F172A]"
            >
              {TOPICS_BY_SUBJECT[subject].map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </label>
        </div>

        <input
          ref={fileRef}
          type="file"
          accept="application/pdf,text/plain,.md,.txt"
          onChange={(e) => handleFilePick(e.target.files?.[0])}
          className="hidden"
        />

        {!pdfFile ? (
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="w-full rounded-lg border border-dashed border-[#CBD5E1] bg-[#F8FAFC] px-4 py-4 text-xs font-medium text-[#475569] hover:border-[#1D4ED8] hover:text-[#1D4ED8] flex items-center justify-center gap-2 cursor-pointer transition-colors"
          >
            <FileUp className="h-4 w-4" />
            Upload coaching PDF (max 4.5 MB), TXT, or Markdown notes
          </button>
        ) : (
          <div className="flex items-center justify-between rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] px-4 py-2.5 text-xs">
            <span className="font-medium text-[#1E3A8A]">
              Attached: {pdfFile.name} ({pdfFile.sizeKb} KB)
            </span>
            <button
              type="button"
              onClick={() => setPdfFile(null)}
              className="text-[#1D4ED8] hover:text-[#B91C1C] cursor-pointer"
              aria-label="Remove PDF"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        )}

        <textarea
          value={notesText}
          onChange={(e) => setNotesText(e.target.value)}
          rows={5}
          placeholder="...or paste lecture notes, NCERT paragraphs, or coaching handout text here"
          className="w-full rounded-lg border border-[#CBD5E1] bg-white p-3 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#1D4ED8] focus:outline-none resize-y"
        />

        {error && (
          <div className="flex items-start gap-2 rounded-lg border border-[#FECACA] bg-[#FEF2F2] p-3 text-xs text-[#B91C1C]">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <button
          type="button"
          disabled={loading}
          onClick={() => void handleGenerate()}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#1D4ED8] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1E40AF] disabled:opacity-50 cursor-pointer"
        >
          {loading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" /> Generating pack...
            </>
          ) : (
            <>
              <Sparkles className="h-4 w-4" /> Generate Summary, Flashcards & Hard Quiz
            </>
          )}
        </button>
      </div>

      {pack && (
        <div className="space-y-5">
          <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#1D4ED8]">
              Extracted Summary
            </h3>
            <p className="text-sm text-[#1E293B] leading-relaxed">{pack.summary}</p>
          </div>

          <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-base font-semibold text-[#0F172A] flex items-center gap-2">
                <Layers className="h-4 w-4 text-[#1D4ED8]" />
                Generated Flashcards ({pack.flashcards.length})
              </h3>
              <button
                type="button"
                disabled={savingCards || cardsSaved}
                onClick={() => void handleSaveAllCards()}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
                  cardsSaved
                    ? 'bg-[#F0FDF4] text-[#15803D]'
                    : 'bg-[#0F172A] text-white hover:bg-[#1E293B]'
                }`}
              >
                {savingCards ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : cardsSaved ? (
                  <CheckCircle2 className="h-3.5 w-3.5" />
                ) : null}
                {cardsSaved ? 'Saved to Flashcards' : 'Save all to Flashcards'}
              </button>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {pack.flashcards.map((card, i) => (
                <div key={i} className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 space-y-1.5">
                  <p className="text-xs font-semibold text-[#0F172A]">{card.front}</p>
                  <p className="text-xs text-[#475569] leading-relaxed">{card.back}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4">
            <h3 className="font-display text-base font-semibold text-[#0F172A]">
              Hard Practice Quiz ({pack.quiz.length} Qs)
            </h3>
            <div className="space-y-5">
              {pack.quiz.map((q, idx) => {
                const picked = answers[idx];
                const answered = picked !== undefined;
                return (
                  <div key={idx} className="space-y-2 pb-4 border-b border-[#F1F5F9] last:border-b-0 last:pb-0">
                    <p className="text-sm font-medium text-[#0F172A]">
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
                            onClick={() => setAnswers((prev) => ({ ...prev, [idx]: oi }))}
                            className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-left text-xs cursor-pointer disabled:cursor-default ${style}`}
                          >
                            <span className="font-mono font-semibold shrink-0">{OPTION_LETTERS[oi]}.</span>
                            <span>{opt}</span>
                            {answered && isCorrect && (
                              <CheckCircle2 className="h-3.5 w-3.5 text-[#16A34A] ml-auto shrink-0" />
                            )}
                            {answered && isPicked && !isCorrect && (
                              <XCircle className="h-3.5 w-3.5 text-[#DC2626] ml-auto shrink-0" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                    {answered && (
                      <p className="rounded bg-[#F8FAFC] border border-[#E2E8F0] px-3 py-2 text-xs text-[#334155]">
                        {q.explanation}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
