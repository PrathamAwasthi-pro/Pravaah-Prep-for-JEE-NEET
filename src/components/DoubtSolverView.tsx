import { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CalendarPlus,
  ImagePlus,
  Loader2,
  MessageSquareText,
  Mic,
  MicOff,
  Trash2,
  X,
} from 'lucide-react';
import {
  SUBJECTS_BY_EXAM,
  TOPICS_BY_SUBJECT,
  type ExamType,
  type Subject,
} from '../lib/curriculum';
import { useVoiceInput } from '../lib/useVoiceInput';
import type { DoubtBreakdown, ProficiencyLevel, TopicStat } from '../lib/types';

interface DoubtSolverViewProps {
  topicStats: TopicStat[];
  onPracticeTopic: (exam: ExamType, subject: Subject, topic: string) => void;
  onScheduleRevision: (exam: ExamType, subject: Subject, topic: string, note: string) => Promise<void>;
  onSaveDoubtSummary: (input: {
    role: 'user' | 'assistant';
    exam: ExamType;
    subject: Subject;
    topic: string;
    text: string;
  }) => Promise<void>;
}

export function DoubtSolverView({
  topicStats,
  onPracticeTopic,
  onScheduleRevision,
  onSaveDoubtSummary,
}: DoubtSolverViewProps) {
  const [exam, setExam] = useState<ExamType>('JEE');
  const [subject, setSubject] = useState<Subject>('Physics');
  const [topic, setTopic] = useState<string>(TOPICS_BY_SUBJECT.Physics[0]);
  const [proficiencyLevel, setProficiencyLevel] = useState<ProficiencyLevel>('Advanced');
  const [questionText, setQuestionText] = useState('');

  // Optional multimodal textbook photo
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [imageBase64, setImageBase64] = useState<string | null>(null);
  const [imageMimeType, setImageMimeType] = useState<'image/png' | 'image/jpeg' | 'image/webp' | null>(
    null
  );
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [breakdown, setBreakdown] = useState<DoubtBreakdown | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const { listening, voiceError, toggleListening } = useVoiceInput((transcript) => {
    setQuestionText((prev) => (prev.trim() ? `${prev.trim()} ${transcript}` : transcript));
  });

  const matchingStat = useMemo(
    () => topicStats.find((t) => t.exam === exam && t.subject === subject && t.topic === topic),
    [topicStats, exam, subject, topic]
  );

  const recommendedLevel: ProficiencyLevel | null = useMemo(() => {
    if (!matchingStat) return null;
    if (matchingStat.accuracy < 60) return 'Foundation';
    if (matchingStat.accuracy < 80) return 'Intermediate';
    return 'Advanced';
  }, [matchingStat]);

  const handleImagePick = (file: File | undefined) => {
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setError('Please upload a PNG, JPG, or WEBP photo of your textbook question.');
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      setError('Image size must be under 4 MB.');
      return;
    }
    setError(null);
    const reader = new FileReader();
    reader.onload = () => {
      const original = String(reader.result || '');
      // Resize large textbook photos to max 1280px JPEG to dramatically speed up upload & vision decoding
      const img = new Image();
      img.onload = () => {
        const maxDim = 1280;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const scale = maxDim / Math.max(width, height);
          width = Math.round(width * scale);
          height = Math.round(height * scale);
        }
        try {
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) throw new Error('no canvas');
          ctx.drawImage(img, 0, 0, width, height);
          const compressed = canvas.toDataURL('image/jpeg', 0.82);
          setImagePreview(compressed);
          setImageBase64(compressed);
          setImageMimeType('image/jpeg');
        } catch {
          setImagePreview(original);
          setImageBase64(original);
          setImageMimeType(file.type as 'image/png' | 'image/jpeg' | 'image/webp');
        }
      };
      img.onerror = () => {
        setImagePreview(original);
        setImageBase64(original);
        setImageMimeType(file.type as 'image/png' | 'image/jpeg' | 'image/webp');
      };
      img.src = original;
    };
    reader.readAsDataURL(file);
  };

  const clearImage = () => {
    setImagePreview(null);
    setImageBase64(null);
    setImageMimeType(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const solveDoubt = async (levelOverride?: ProficiencyLevel) => {
    const levelToUse = levelOverride ?? proficiencyLevel;
    if (!questionText.trim() && !imageBase64) {
      setError('Paste a textbook question or upload a photo of the problem first.');
      return;
    }
    if (levelOverride) setProficiencyLevel(levelOverride);
    setLoading(true);
    setError(null);
    setSavedNotice(null);

    try {
      const res = await fetch('/api/doubt/solve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          exam,
          subject,
          topic,
          proficiencyLevel: levelToUse,
          questionText: questionText.trim(),
          ...(imageBase64 && imageMimeType ? { imageBase64, imageMimeType } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not analyze textbook question.');
      }
      const result = data as DoubtBreakdown;
      setBreakdown(result);
      setLoading(false);

      // Save concise text record asynchronously so the breakdown displays immediately
      void Promise.all([
        onSaveDoubtSummary({
          role: 'user',
          exam,
          subject,
          topic,
          text: `[Doubt · ${levelToUse}] ${result.parsedQuestion.slice(0, 600)}`,
        }),
        onSaveDoubtSummary({
          role: 'assistant',
          exam,
          subject,
          topic,
          text: `Concept: ${result.concept}\nAnswer: ${result.finalAnswer}\nTakeaway: ${result.keyTakeaway}`,
        }),
      ]).catch(() => {
        // Non-blocking background history save
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach doubt-clearing service.');
    } finally {
      setLoading(false);
    }
  };

  const handleSchedule = async () => {
    if (!breakdown) return;
    await onScheduleRevision(
      exam,
      subject,
      topic,
      `Revisit doubt: ${breakdown.concept.slice(0, 140)} — ${breakdown.keyTakeaway.slice(0, 160)}`
    );
    setSavedNotice('Added revision block to your study planner.');
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Input & Context Form */}
        <section className="lg:col-span-5 bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-4">
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-[#0F172A]">Parse a textbook question</h2>
            <p className="text-xs text-[#64748B]">
              Paste a complex problem or attach a photo. Explanations adapt to your chosen proficiency level.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className="block text-xs font-medium text-[#475569]">Exam</span>
              <select
                value={exam}
                onChange={(e) => {
                  const next = e.target.value as ExamType;
                  setExam(next);
                  const allowed = SUBJECTS_BY_EXAM[next];
                  if (!allowed.includes(subject)) {
                    setSubject(allowed[0]);
                    setTopic(TOPICS_BY_SUBJECT[allowed[0]][0]);
                  }
                }}
                className="w-full h-10 px-3 text-sm bg-white border border-[#CBD5E1] rounded-lg text-[#0F172A]"
              >
                <option value="JEE">JEE</option>
                <option value="NEET">NEET</option>
                <option value="UPSC">UPSC</option>
              </select>
            </label>

            <label className="space-y-1">
              <span className="block text-xs font-medium text-[#475569]">Subject</span>
              <select
                value={subject}
                onChange={(e) => {
                  const next = e.target.value as Subject;
                  setSubject(next);
                  setTopic(TOPICS_BY_SUBJECT[next][0]);
                }}
                className="w-full h-10 px-3 text-sm bg-white border border-[#CBD5E1] rounded-lg text-[#0F172A]"
              >
                {SUBJECTS_BY_EXAM[exam].map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="block space-y-1">
            <span className="block text-xs font-medium text-[#475569]">Chapter / Topic</span>
            <select
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              className="w-full h-10 px-3 text-sm bg-white border border-[#CBD5E1] rounded-lg text-[#0F172A]"
            >
              {TOPICS_BY_SUBJECT[subject].map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </label>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#475569]">Proficiency level</span>
              {recommendedLevel && (
                <button
                  type="button"
                  onClick={() => setProficiencyLevel(recommendedLevel)}
                  className="text-[11px] font-medium text-[#1D4ED8] hover:text-[#1E40AF]"
                >
                  Use suggested: {recommendedLevel} ({matchingStat?.accuracy}%)
                </button>
              )}
            </div>
            <div className="grid grid-cols-3 gap-1 p-1 bg-[#F1F5F9] rounded-lg">
              {(['Foundation', 'Intermediate', 'Advanced'] as const).map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setProficiencyLevel(lvl)}
                  className={`py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                    proficiencyLevel === lvl
                      ? 'bg-white text-[#0F172A] shadow-xs'
                      : 'text-[#475569] hover:text-[#0F172A]'
                  }`}
                >
                  {lvl}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="doubt-question-text" className="text-xs font-medium text-[#475569]">
                Question text
              </label>
              <button
                type="button"
                onClick={toggleListening}
                className={`inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                  listening
                    ? 'border-[#B91C1C] bg-[#FEF2F2] text-[#B91C1C]'
                    : 'border-[#E2E8F0] bg-white text-[#475569] hover:text-[#0F172A] hover:bg-[#F8FAFC]'
                }`}
              >
                {listening ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                {listening ? 'Stop listening' : 'Voice input'}
              </button>
            </div>
            <textarea
              id="doubt-question-text"
              value={questionText}
              onChange={(e) => setQuestionText(e.target.value)}
              rows={5}
              maxLength={2500}
              placeholder="Paste or dictate a numerical problem, assertion-reason item, UPSC Mains/Prelims question, or NCERT statement..."
              className="w-full p-3 text-sm bg-white border border-[#CBD5E1] rounded-lg text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8] resize-y"
            />
            {voiceError && <p className="text-[11px] text-[#B91C1C]">{voiceError}</p>}
          </div>

          {/* Optional Image Upload */}
          <div className="space-y-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={(e) => handleImagePick(e.target.files?.[0])}
              className="hidden"
            />
            {!imagePreview ? (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full h-11 px-3.5 rounded-lg border border-dashed border-[#CBD5E1] hover:border-[#1D4ED8] hover:bg-[#EFF6FF]/40 text-xs font-medium text-[#475569] flex items-center justify-center gap-2 transition-colors"
              >
                <ImagePlus className="w-4 h-4" />
                Attach photo of textbook question (PNG / JPG / WEBP, max 4MB)
              </button>
            ) : (
              <div className="relative rounded-lg border border-[#E2E8F0] overflow-hidden bg-[#F8FAFC]">
                <img
                  src={imagePreview}
                  alt="Uploaded textbook question preview"
                  className="w-full max-h-44 object-contain"
                />
                <button
                  type="button"
                  onClick={clearImage}
                  aria-label="Remove uploaded image"
                  className="absolute top-2 right-2 p-1.5 rounded-md bg-white/90 border border-[#CBD5E1] text-[#334155] hover:text-[#B91C1C]"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>

          {error && (
            <div className="p-3 text-xs text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-lg flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="button"
            onClick={() => solveDoubt()}
            disabled={loading || (!questionText.trim() && !imageBase64)}
            className="w-full h-10 inline-flex items-center justify-center gap-2 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-45 rounded-lg transition-colors"
          >
            {loading && <Loader2 className="w-4 h-4 animate-spin" />}
            {loading ? 'Analyzing question...' : 'Get step-by-step breakdown'}
          </button>

          <div className="flex flex-wrap gap-1.5 pt-2 border-t border-[#F1F5F9]">
            <span className="w-full text-[11px] text-[#64748B]">Try an example problem:</span>
            {[
              {
                exam: 'JEE' as ExamType,
                subject: 'Physics' as Subject,
                topic: 'Work, Energy & Rotational Motion',
                text: 'A uniform solid cylinder of mass M and radius R rests on a horizontal plank of mass 2M placed on a frictionless floor. A horizontal impulse J is applied to the plank along its length. Assuming the cylinder rolls without slipping relative to the plank from the very beginning (coefficient of static friction μ is sufficient), find the velocity of the plank, the translational velocity of the cylinder relative to the ground, and the minimum value of μ if a constant force F replaces the impulse.',
              },
              {
                exam: 'NEET' as ExamType,
                subject: 'Biology' as Subject,
                topic: 'Genetics & Molecular Inheritance',
                text: 'In a double-stranded bacterial DNA molecule undergoing bidirectional replication, a temperature-sensitive mutation inactivates DNA ligase immediately after Okazaki fragments begin forming, while DNA polymerase III retains 5′→3′ polymerization and 3′→5′ exonuclease activity. Analyze: (i) which strand accumulates nicks, (ii) why leading-strand synthesis is still stalled at termination when RNA primers are not replaced, (iii) how Meselson-Stahl density bands would differ after two generations if replication were dispersive instead of semi-conservative.',
              },
              {
                exam: 'UPSC' as ExamType,
                subject: 'Polity' as Subject,
                topic: 'Judiciary & Judicial Review',
                text: 'Consider the following statements regarding writ jurisdiction and constitutional review in India: 1. Unlike the Supreme Court under Article 32, a High Court under Article 226 may refuse to issue a writ even when a Fundamental Right is breached on grounds of alternate efficacious remedy. 2. Certiorari can be issued against purely administrative authorities affecting individual rights, whereas Quo Warranto is barred against a statutory public office created by a state legislature. 3. Under Article 13, a post-Constitutional law inconsistent with a Fundamental Right is void ab initio against citizens but remains enforceable against foreigners for citizen-only rights like Article 19. How many of the above statements are correct? Justify each with constitutional reasoning and landmark Supreme Court rulings.',
              },
            ].map((sample) => (
              <button
                key={sample.subject}
                type="button"
                onClick={() => {
                  setExam(sample.exam);
                  setSubject(sample.subject);
                  setTopic(sample.topic);
                  setQuestionText(sample.text);
                }}
                className="text-xs font-medium text-[#1D4ED8] hover:text-[#1E40AF] underline decoration-[#BFDBFE] underline-offset-2 mr-3"
              >
                {sample.exam} {sample.subject} sample
              </button>
            ))}
          </div>
        </section>

        {/* Right: Structured Conceptual Breakdown */}
        <section className="lg:col-span-7 bg-white border border-[#E2E8F0] rounded-xl p-6 min-h-[460px] flex flex-col">
          {loading ? (
            <div className="flex-1 flex flex-col items-center justify-center gap-3 text-[#475569]">
              <Loader2 className="w-6 h-6 animate-spin text-[#1D4ED8]" />
              <p className="text-sm">Breaking down concept at {proficiencyLevel} level...</p>
            </div>
          ) : !breakdown ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center px-6 space-y-3">
              <BookOpen className="w-7 h-7 text-[#94A3B8]" />
              <div className="space-y-1">
                <h3 className="text-base font-semibold text-[#0F172A]">Conceptual breakdown workspace</h3>
                <p className="text-sm text-[#64748B] max-w-md">
                  Submit a textbook problem or photo on the left to receive the parsed statement, governing principle, numbered steps, final answer, and exam trap alerts.
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#E2E8F0]">
                <p className="text-xs text-[#64748B]">
                  {exam} · {subject} · {topic} · <span className="font-semibold text-[#0F172A]">{breakdown.proficiencyLevel} level</span>
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => solveDoubt('Foundation')}
                    className="px-2.5 py-1 text-xs font-medium text-[#334155] bg-[#F1F5F9] hover:bg-[#E2E8F0] rounded-md transition-colors"
                  >
                    Explain simpler
                  </button>
                  <button
                    type="button"
                    onClick={() => solveDoubt('Advanced')}
                    className="px-2.5 py-1 text-xs font-medium text-[#334155] bg-[#F1F5F9] hover:bg-[#E2E8F0] rounded-md transition-colors"
                  >
                    Go deeper
                  </button>
                  <button
                    type="button"
                    onClick={() => setBreakdown(null)}
                    aria-label="Clear breakdown"
                    className="p-1 text-[#64748B] hover:text-[#0F172A]"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="space-y-1">
                <h3 className="text-xs font-semibold text-[#64748B]">Parsed question</h3>
                <p className="text-sm text-[#0F172A] leading-relaxed whitespace-pre-wrap">
                  {breakdown.parsedQuestion}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-[#F1F5F9]">
                <div className="space-y-1">
                  <h3 className="text-xs font-semibold text-[#64748B]">Core concept</h3>
                  <p className="text-sm font-medium text-[#0F172A]">{breakdown.concept}</p>
                </div>
                <div className="space-y-1">
                  <h3 className="text-xs font-semibold text-[#64748B]">Given & goal</h3>
                  <p className="text-sm text-[#334155]">{breakdown.givenAndGoal}</p>
                </div>
              </div>

              <div className="space-y-2.5 pt-2 border-t border-[#F1F5F9]">
                <h3 className="text-xs font-semibold text-[#64748B]">Step-by-step derivation</h3>
                <ol className="space-y-2.5">
                  {breakdown.steps.map((step, idx) => (
                    <li key={idx} className="flex items-start gap-3 text-sm text-[#0F172A] leading-relaxed">
                      <span className="font-mono text-xs font-semibold text-[#1D4ED8] mt-1 shrink-0 tabular-nums">
                        {String(idx + 1).padStart(2, '0')}.
                      </span>
                      <span className="whitespace-pre-wrap">{step}</span>
                    </li>
                  ))}
                </ol>
              </div>

              <div className="p-4 rounded-lg bg-[#F0FDF4] border border-[#BBF7D0] space-y-1">
                <h3 className="text-xs font-semibold text-[#15803D]">Final answer</h3>
                <p className="text-sm font-semibold text-[#14532D] whitespace-pre-wrap">
                  {breakdown.finalAnswer}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                <div className="space-y-1">
                  <h3 className="text-xs font-semibold text-[#B45309]">Common exam trap</h3>
                  <p className="text-xs text-[#334155] leading-relaxed">{breakdown.commonTrap}</p>
                </div>
                <div className="space-y-1">
                  <h3 className="text-xs font-semibold text-[#1D4ED8]">Key takeaway</h3>
                  <p className="text-xs text-[#334155] leading-relaxed">{breakdown.keyTakeaway}</p>
                </div>
              </div>

              <div className="pt-3 border-t border-[#E2E8F0] flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onPracticeTopic(exam, subject, topic)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  <MessageSquareText className="w-3.5 h-3.5" />
                  Quiz me on this topic
                </button>
                <button
                  type="button"
                  onClick={handleSchedule}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#0F172A] bg-[#F1F5F9] hover:bg-[#E2E8F0] rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  <CalendarPlus className="w-3.5 h-3.5" />
                  Save to study plan
                </button>
                {savedNotice && <span className="text-xs font-medium text-[#15803D]">{savedNotice}</span>}
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
