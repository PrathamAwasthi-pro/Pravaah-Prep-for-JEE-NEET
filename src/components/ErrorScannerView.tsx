import { useState } from 'react';
import { BookmarkPlus, Camera, Check, Loader2 } from 'lucide-react';
import { getDefaultExamForTrack, SUBJECTS_BY_EXAM, type ExamTrack, type ExamType, type Subject } from '../lib/curriculum';
import type { ErrorTag } from '../lib/types';

interface ScanResult {
  extractedQuestion: string;
  mistakeSummary: string;
  errorTag: ErrorTag;
  topic: string;
  correctedSteps: string[];
  preventionRule: string;
  flashcardFront: string;
  flashcardBack: string;
}

interface ErrorScannerViewProps {
  examTrack: ExamTrack;
  onSaveFlashcard: (input: {
    exam: ExamType;
    subject: Subject;
    topic: string;
    front: string;
    back: string;
  }) => Promise<void>;
}

export function ErrorScannerView({ examTrack, onSaveFlashcard }: ErrorScannerViewProps) {
  const defaultExam = getDefaultExamForTrack(examTrack);
  const [exam, setExam] = useState<ExamType>(defaultExam);
  const [subject, setSubject] = useState<Subject>(SUBJECTS_BY_EXAM[defaultExam][0]);
  const [note, setNote] = useState('');
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [imageBase64, setImageBase64] = useState<string | null>(null);
  const [mimeType, setMimeType] = useState<'image/jpeg' | 'image/png' | 'image/webp'>('image/jpeg');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ScanResult | null>(null);
  const [savedCard, setSavedCard] = useState(false);

  const handleFile = (file: File | undefined) => {
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('Upload a JPG, PNG, or WebP photo of your solution or OMR sheet.');
      return;
    }
    if (file.size > 4.5 * 1024 * 1024) {
      setError('Image must be under 4.5 MB.');
      return;
    }
    setMimeType(file.type as 'image/jpeg' | 'image/png' | 'image/webp');
    setError(null);
    setResult(null);
    setSavedCard(false);
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      setPreviewUrl(dataUrl);
      setImageBase64(dataUrl);
    };
    reader.readAsDataURL(file);
  };

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!imageBase64) {
      setError('Upload a photo of your wrong solution or marked test question first.');
      return;
    }
    setLoading(true);
    setError(null);
    setSavedCard(false);
    try {
      const res = await fetch('/api/error-scan/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ exam, subject, imageBase64, mimeType, note: note.trim() || undefined }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not scan image.');
      setResult(data as ScanResult);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Scan failed.');
    } finally {
      setLoading(false);
    }
  };

  const saveCard = async () => {
    if (!result || savedCard) return;
    await onSaveFlashcard({
      exam,
      subject,
      topic: result.topic || 'Scanned Mistake',
      front: result.flashcardFront,
      back: `${result.flashcardBack}\n\nPrevention: ${result.preventionRule}`,
    });
    setSavedCard(true);
  };

  return (
    <div className="space-y-6">
      <form onSubmit={handleAnalyze} className="bg-white border border-[#E2E8F0] rounded-xl p-6 space-y-4">
        <div>
          <h2 className="font-display text-lg font-semibold text-[#0F172A] flex items-center gap-2">
            <Camera className="w-5 h-5 text-[#1D4ED8]" />
            Handwritten Solution & OMR Error Scanner
          </h2>
          <p className="text-xs text-[#64748B] mt-0.5">
            Snap or upload a photo of your rough work or marked test page to auto-tag the error type, fix the exact step, and create a spaced-repetition card.
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-[120px_180px_1fr]">
          <select
            value={exam}
            onChange={(e) => {
              const next = e.target.value as ExamType;
              setExam(next);
              setSubject(SUBJECTS_BY_EXAM[next][0]);
            }}
            className="h-10 rounded-lg border border-[#CBD5E1] px-3 text-sm bg-white text-[#0F172A]"
          >
            <option value="JEE">JEE</option>
            <option value="NEET">NEET</option>
            <option value="UPSC">UPSC</option>
          </select>
          <select
            value={subject}
            onChange={(e) => setSubject(e.target.value as Subject)}
            className="h-10 rounded-lg border border-[#CBD5E1] px-3 text-sm bg-white text-[#0F172A]"
          >
            {SUBJECTS_BY_EXAM[exam].map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Optional note (e.g., 'I marked B but key says C')"
            className="h-10 rounded-lg border border-[#CBD5E1] px-3 text-sm text-[#0F172A]"
          />
        </div>

        <label className="block border-2 border-dashed border-[#CBD5E1] hover:border-[#1D4ED8] rounded-xl p-6 text-center cursor-pointer transition-colors bg-[#F8FAFC]">
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => handleFile(e.target.files?.[0])}
            className="hidden"
          />
          {previewUrl ? (
            <img src={previewUrl} alt="Uploaded solution preview" className="max-h-60 mx-auto rounded-lg border border-[#E2E8F0]" />
          ) : (
            <div className="space-y-1.5">
              <Camera className="w-6 h-6 text-[#64748B] mx-auto" />
              <p className="text-sm font-medium text-[#0F172A]">Click to upload a photo (JPG, PNG, or WebP)</p>
              <p className="text-xs text-[#64748B]">Max 4.5 MB — handwritten steps, rough sheet, or marked MCQ</p>
            </div>
          )}
        </label>

        {error && (
          <p className="text-xs text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] px-3 py-2 rounded-lg">
            {error}
          </p>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={loading || !imageBase64}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-50 rounded-lg"
          >
            {loading && <Loader2 className="w-4 h-4 animate-spin" />}
            {loading ? 'Diagnosing mistake...' : 'Scan & diagnose error'}
          </button>
        </div>
      </form>

      {result && (
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-6 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#F1F5F9] pb-4">
            <div className="space-y-1">
              <span className="inline-block px-2.5 py-0.5 text-[11px] font-semibold rounded bg-[#FEF2F2] text-[#B91C1C]">
                {result.errorTag}
              </span>
              <h3 className="text-base font-semibold text-[#0F172A]">{result.topic}</h3>
              <p className="text-xs text-[#64748B]">{result.extractedQuestion}</p>
            </div>
            <button
              type="button"
              onClick={() => void saveCard()}
              disabled={savedCard}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#1D4ED8] bg-[#EFF6FF] hover:bg-[#DBEAFE] disabled:opacity-70 rounded-lg shrink-0"
            >
              {savedCard ? <Check className="w-3.5 h-3.5" /> : <BookmarkPlus className="w-3.5 h-3.5" />}
              {savedCard ? 'Saved to flashcards' : 'Save flashcard'}
            </button>
          </div>

          <div className="space-y-1.5 text-sm">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#B91C1C]">Where it went wrong</p>
            <p className="text-[#0F172A]">{result.mistakeSummary}</p>
          </div>

          <div className="space-y-1.5">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#15803D]">Corrected step-by-step fix</p>
            <ol className="text-sm text-[#334155] space-y-1 list-decimal list-inside">
              {result.correctedSteps.map((step, i) => <li key={i}>{step}</li>)}
            </ol>
          </div>

          <div className="rounded-lg bg-[#EFF6FF] border border-[#BFDBFE] p-3.5 text-xs text-[#1E3A8A]">
            <strong>Prevention rule:</strong> {result.preventionRule}
          </div>
        </div>
      )}
    </div>
  );
}
