import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Flag,
  Loader2,
  Maximize2,
  Minimize2,
  Play,
  RotateCcw,
  Timer,
  XCircle,
} from 'lucide-react';
import {
  getDefaultExamForTrack,
  getSubjectsForTrack,
  SUBJECT_COLORS,
  type DifficultyLevel,
  type ExamTrack,
  type ExamType,
  type Subject,
} from '../lib/curriculum';
import type { GeneratedQuestion, MockResult } from '../lib/types';

interface MockTestsViewProps {
  examTrack: ExamTrack;
  mockResults: MockResult[];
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
  onSaveMockResult: (input: {
    title: string;
    exam: ExamType;
    subjectScope: string;
    totalQuestions: number;
    correctCount: number;
    incorrectCount: number;
    unansweredCount: number;
    durationSeconds: number;
  }) => Promise<void>;
}

type TestPhase = 'setup' | 'running' | 'review';

function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function MockTestsView({
  examTrack,
  mockResults,
  onRecordAttempt,
  onSaveMockResult,
}: MockTestsViewProps) {
  const defaultExam: ExamType = getDefaultExamForTrack(examTrack);
  const [exam, setExam] = useState<ExamType>(defaultExam);
  const [subjectScope, setSubjectScope] = useState<string>('All');
  const [count, setCount] = useState<5 | 10 | 15 | 20 | 30>(5);
  const [difficulty, setDifficulty] = useState<DifficultyLevel>('Exam Level');
  const [minutesLimit, setMinutesLimit] = useState<number>(15);

  const [phase, setPhase] = useState<TestPhase>('setup');
  const [loading, setLoading] = useState(false);
  const [streamingQuestions, setStreamingQuestions] = useState(false);
  const [expectedCount, setExpectedCount] = useState(0);
  const [streamNotice, setStreamNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [savingResult, setSavingResult] = useState(false);

  const [questions, setQuestions] = useState<GeneratedQuestion[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState<Array<number | null>>([]);
  const [marked, setMarked] = useState<boolean[]>([]);
  const [visited, setVisited] = useState<boolean[]>([]);
  const [questionTimes, setQuestionTimes] = useState<number[]>([]);
  const [shiftMode, setShiftMode] = useState<boolean>(false);
  const [tabSwitches, setTabSwitches] = useState<number>(0);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const startedAtRef = useRef<number>(0);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const autoSubmittedRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await document.documentElement.requestFullscreen();
      }
    } catch {
      // Ignore fullscreen denial in restricted iframes
    }
  };

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const subjectOptions = useMemo(() => getSubjectsForTrack(exam), [exam]);

  useEffect(() => {
    if (subjectScope !== 'All' && !subjectOptions.includes(subjectScope as Subject)) {
      setSubjectScope('All');
    }
  }, [subjectOptions, subjectScope]);

  const handleExamChange = (next: ExamType) => {
    setExam(next);
    setSubjectScope('All');
  };

  const handleCountChange = (next: 5 | 10 | 15 | 20 | 30) => {
    setCount(next);
    setMinutesLimit(next * 2);
  };

  const handleStartTest = async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setLoading(true);
    setStreamingQuestions(false);
    setStreamNotice(null);
    setExpectedCount(count);
    setError(null);
    autoSubmittedRef.current = false;

    const seenStems = new Set<string>();
    const dedupeBatch = (batch: GeneratedQuestion[]) =>
      batch.filter((q) => {
        const key = q.question.trim().toLowerCase().slice(0, 80);
        if (!key || seenStems.has(key)) return false;
        seenStems.add(key);
        return true;
      });

    let started = false;
    let loadedCount = 0;
    const applyBatch = (rawBatch: GeneratedQuestion[]) => {
      const unique = dedupeBatch(rawBatch);
      if (unique.length === 0) return;
      loadedCount += unique.length;

      if (!started) {
        started = true;
        setQuestions(unique);
        setAnswers(new Array(unique.length).fill(null));
        setMarked(new Array(unique.length).fill(false));
        const initVisited = new Array(unique.length).fill(false);
        initVisited[0] = true;
        setVisited(initVisited);
        setQuestionTimes(new Array(unique.length).fill(0));
        setTabSwitches(0);
        setCurrentIdx(0);
        setSecondsLeft(minutesLimit * 60);
        startedAtRef.current = Date.now();
        setPhase('running');
        setLoading(false);
        setStreamingQuestions(unique.length < count);
      } else {
        setQuestions((prev) => [...prev, ...unique]);
        setAnswers((prev) => [...prev, ...new Array(unique.length).fill(null)]);
        setMarked((prev) => [...prev, ...new Array(unique.length).fill(false)]);
        setVisited((prev) => [...prev, ...new Array(unique.length).fill(false)]);
        setQuestionTimes((prev) => [...prev, ...new Array(unique.length).fill(0)]);
      }
    };

    try {
      const res = await fetch('/api/mock/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ exam, subjectScope, count, difficulty, stream: true }),
        signal: controller.signal,
      });

      const contentType = res.headers.get('content-type') || '';
      if (!res.ok || !contentType.includes('text/event-stream') || !res.body) {
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || 'Could not generate mock test.');
        }
        const list = Array.isArray(data.questions) ? (data.questions as GeneratedQuestion[]) : [];
        if (list.length === 0) {
          throw new Error('The test generator returned no questions. Please try again.');
        }
        applyBatch(list);
        setExpectedCount(loadedCount);
        setStreamingQuestions(false);
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let streamError: string | null = null;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const parts = buffer.split('\n\n');
        buffer = parts.pop() ?? '';

        for (const chunk of parts) {
          const line = chunk
            .split('\n')
            .find((l) => l.startsWith('data:'));
          if (!line) continue;
          const jsonStr = line.slice(5).trim();
          if (!jsonStr) continue;

          try {
            const event = JSON.parse(jsonStr) as {
              type: 'batch' | 'done' | 'error';
              questions?: GeneratedQuestion[];
              total?: number;
              warning?: string;
              error?: string;
            };
            if (event.type === 'batch' && Array.isArray(event.questions)) {
              applyBatch(event.questions);
            } else if (event.type === 'done') {
              if (event.warning) setStreamNotice(event.warning);
              setExpectedCount(loadedCount > 0 ? loadedCount : count);
              setStreamingQuestions(false);
            } else if (event.type === 'error') {
              streamError = event.error || 'Could not generate mock test.';
              setStreamingQuestions(false);
            }
          } catch {
            // Ignore malformed keep-alive or partial frame
          }
        }
      }

      if (controller.signal.aborted) return;

      if (!started) {
        throw new Error(streamError || 'The test generator returned no questions. Please try again.');
      }
      setExpectedCount(loadedCount);
      setStreamingQuestions(false);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      if (!started) {
        setError(err instanceof Error ? err.message : 'Unable to start mock test.');
      } else {
        setStreamNotice('Stopped loading remaining questions early; you can continue with loaded items.');
        setExpectedCount(loadedCount);
      }
      setStreamingQuestions(false);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async () => {
    if (phase !== 'running' || questions.length === 0) return;
    abortRef.current?.abort();
    setStreamingQuestions(false);
    const durationSeconds = Math.max(1, Math.round((Date.now() - startedAtRef.current) / 1000));
    setElapsedSeconds(durationSeconds);
    setPhase('review');

    let correctCount = 0;
    let incorrectCount = 0;
    let unansweredCount = 0;
    const answeredItems: Array<{ q: GeneratedQuestion; selectedIndex: number }> = [];

    questions.forEach((q, idx) => {
      const sel = answers[idx];
      if (sel === null || sel === undefined) {
        unansweredCount += 1;
      } else {
        answeredItems.push({ q, selectedIndex: sel });
        if (sel === q.correctIndex) correctCount += 1;
        else incorrectCount += 1;
      }
    });

    setSavingResult(true);
    try {
      const perQuestionSec = Math.max(5, Math.round(durationSeconds / Math.max(1, answeredItems.length)));
      await onSaveMockResult({
        title: `${exam} ${subjectScope === 'All' ? 'Full-Syllabus' : subjectScope} Mock (${questions.length} Qs)`,
        exam,
        subjectScope,
        totalQuestions: questions.length,
        correctCount,
        incorrectCount,
        unansweredCount,
        durationSeconds,
      });

      await Promise.all(
        answeredItems.map(({ q, selectedIndex }) => {
          const qIdx = questions.indexOf(q);
          const timeSpent = qIdx >= 0 && questionTimes[qIdx] > 0 ? questionTimes[qIdx] : perQuestionSec;
          return onRecordAttempt({
            exam: q.exam,
            subject: q.subject,
            topic: q.topic,
            difficulty: q.difficulty,
            question: q.question,
            options: q.options,
            selectedIndex,
            correctIndex: q.correctIndex,
            explanation: q.explanation,
            timeSeconds: Math.max(1, timeSpent),
          });
        })
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Test scored, but saving history failed.');
    } finally {
      setSavingResult(false);
    }
  };

  useEffect(() => {
    if (phase !== 'running') return;
    const id = window.setInterval(() => {
      setQuestionTimes((prev) => {
        if (prev.length === 0) return prev;
        const next = [...prev];
        next[currentIdx] = (next[currentIdx] || 0) + 1;
        return next;
      });
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(id);
          if (!autoSubmittedRef.current) {
            autoSubmittedRef.current = true;
            void handleSubmit();
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, currentIdx]);

  useEffect(() => {
    if (phase !== 'running') return;
    setVisited((prev) => {
      if (prev[currentIdx]) return prev;
      const next = [...prev];
      next[currentIdx] = true;
      return next;
    });
  }, [phase, currentIdx]);

  useEffect(() => {
    if (phase !== 'running' || !shiftMode) return;
    const onVis = () => {
      if (document.hidden) setTabSwitches((n) => n + 1);
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [phase, shiftMode]);

  const summary = useMemo(() => {
    let correct = 0;
    let incorrect = 0;
    let unanswered = 0;
    const bySubject = new Map<
      Subject,
      { subject: Subject; correct: number; incorrect: number; skipped: number; timeSec: number; net: number }
    >();

    const markPos = exam === 'UPSC' ? 2 : 4;
    const markNeg = exam === 'UPSC' ? 0.66 : 1;

    questions.forEach((q, idx) => {
      const sel = answers[idx];
      const timeSec = questionTimes[idx] || 0;
      const entry = bySubject.get(q.subject) ?? {
        subject: q.subject,
        correct: 0,
        incorrect: 0,
        skipped: 0,
        timeSec: 0,
        net: 0,
      };
      entry.timeSec += timeSec;

      if (sel === null || sel === undefined) {
        unanswered += 1;
        entry.skipped += 1;
      } else if (sel === q.correctIndex) {
        correct += 1;
        entry.correct += 1;
        entry.net = Number((entry.net + markPos).toFixed(2));
      } else {
        incorrect += 1;
        entry.incorrect += 1;
        entry.net = Number((entry.net - markNeg).toFixed(2));
      }
      bySubject.set(q.subject, entry);
    });

    const score = Number((correct * markPos - incorrect * markNeg).toFixed(2));
    const maxScore = questions.length * markPos;
    const negativeLoss = Number((incorrect * markNeg).toFixed(2));
    const potentialSwing = Number((incorrect * (markPos + markNeg)).toFixed(2));
    const accuracy = correct + incorrect > 0 ? Math.round((correct / (correct + incorrect)) * 100) : 0;
    const timeWasteSec = questions.reduce(
      (sum, q, idx) =>
        answers[idx] !== null && answers[idx] !== q.correctIndex ? sum + (questionTimes[idx] || 0) : sum,
      0
    );
    const maxQTime = Math.max(1, ...questionTimes.slice(0, questions.length));
    const avgQTime = Math.round(
      questionTimes.slice(0, questions.length).reduce((s, t) => s + (t || 0), 0) /
        Math.max(1, questions.length),
    );
    let confCorrect = 0;
    let confWrong = 0;
    let guessCorrect = 0;
    let guessWrong = 0;
    questions.forEach((q, idx) => {
      const sel = answers[idx];
      if (sel === null || sel === undefined) return;
      const isGuess = marked[idx];
      if (sel === q.correctIndex) {
        if (isGuess) guessCorrect += 1;
        else confCorrect += 1;
      } else {
        if (isGuess) guessWrong += 1;
        else confWrong += 1;
      }
    });
    const guessingRoi = {
      confidentTotal: confCorrect + confWrong,
      confidentAcc: confCorrect + confWrong > 0 ? Math.round((confCorrect / (confCorrect + confWrong)) * 100) : 0,
      confidentNet: Number((confCorrect * markPos - confWrong * markNeg).toFixed(2)),
      guessTotal: guessCorrect + guessWrong,
      guessAcc: guessCorrect + guessWrong > 0 ? Math.round((guessCorrect / (guessCorrect + guessWrong)) * 100) : 0,
      guessNet: Number((guessCorrect * markPos - guessWrong * markNeg).toFixed(2)),
    };
    return {
      correct,
      incorrect,
      unanswered,
      score,
      maxScore,
      markPos,
      markNeg,
      accuracy,
      negativeLoss,
      potentialSwing,
      timeWasteSec,
      maxQTime,
      avgQTime,
      guessingRoi,
      subjectBreakdown: Array.from(bySubject.values()),
    };
  }, [questions, answers, marked, questionTimes, exam]);

  const currentQuestion = questions[currentIdx];

  if (phase === 'running' && currentQuestion) {
    const answeredCount = answers.filter((a) => a !== null).length;
    const markedCount = marked.filter(Boolean).length;
    const lowTime = secondsLeft <= 60;
    const sectionSubjects = Array.from(new Set(questions.map((q) => q.subject)));

    return (
      <div className="space-y-4">
        {shiftMode && tabSwitches > 0 && (
          <div className="px-4 py-2 text-xs font-medium text-[#92400E] bg-[#FFFBEB] border border-[#FCD34D] rounded-lg flex items-center justify-between gap-2">
            <span>Strict Shift Mode: focus left the exam window {tabSwitches} time{tabSwitches === 1 ? '' : 's'}.</span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-4 border border-[#E2E8F0] bg-white px-5 py-3.5 rounded-lg">
          <div className="min-w-0">
            <p className="text-xs font-medium text-[#64748B]">
              {exam} {shiftMode ? 'Shift Simulator' : 'Mock'} · {subjectScope === 'All' ? 'Mixed Subjects' : subjectScope} · +4 / −1
            </p>
            <h2 className="font-display text-base font-semibold text-[#0F172A]">
              Question {currentIdx + 1} of {streamingQuestions ? Math.max(expectedCount, questions.length) : questions.length}
            </h2>
          </div>

          <div className="flex items-center gap-4">
            <div
              className={`flex items-center gap-1.5 font-mono text-base font-semibold tabular-nums ${
                lowTime ? 'text-[#B91C1C]' : 'text-[#0F172A]'
              }`}
            >
              <Timer className="h-4 w-4" />
              {formatClock(secondsLeft)}
            </div>
            <button
              type="button"
              onClick={() => void toggleFullscreen()}
              title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen focus mode'}
              aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen focus mode'}
              className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-[#E2E8F0] bg-white text-[#475569] hover:text-[#0F172A] hover:bg-[#F8FAFC]"
            >
              {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
            </button>
            <button
              type="button"
              disabled={streamingQuestions}
              onClick={handleSubmit}
              className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md bg-[#1D4ED8] px-4 py-2 text-sm font-medium text-white hover:bg-[#1E40AF] disabled:opacity-60 transition-colors"
            >
              {streamingQuestions && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {streamingQuestions ? `Loading ${questions.length}/${Math.max(expectedCount, questions.length)}...` : 'Submit test'}
            </button>
          </div>
        </div>

        {streamNotice && (
          <div className="px-4 py-2 text-xs font-medium text-[#92400E] bg-[#FFFBEB] border border-[#FCD34D] rounded-lg">
            {streamNotice}
          </div>
        )}

        {sectionSubjects.length > 1 && (
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {sectionSubjects.map((sec) => {
              const isActive = currentQuestion.subject === sec;
              const firstIdx = questions.findIndex((q) => q.subject === sec);
              const secCount = questions.filter((q) => q.subject === sec).length;
              return (
                <button
                  key={sec}
                  type="button"
                  onClick={() => firstIdx >= 0 && setCurrentIdx(firstIdx)}
                  className={`px-3.5 py-1.5 text-xs font-semibold rounded-md border whitespace-nowrap shrink-0 transition-colors ${
                    isActive
                      ? 'bg-[#0F172A] text-white border-[#0F172A]'
                      : 'bg-white text-[#475569] border-[#E2E8F0] hover:bg-[#F8FAFC]'
                  }`}
                >
                  {sec} ({secCount})
                </button>
              );
            })}
          </div>
        )}

        <div className="grid gap-5 lg:grid-cols-[1fr_280px]">
          <div className="border border-[#E2E8F0] bg-white rounded-lg p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-[#64748B]">
              <span className="inline-flex items-center gap-2">
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: SUBJECT_COLORS[currentQuestion.subject] }}
                />
                {currentQuestion.subject} · {currentQuestion.topic}
              </span>
              <span className="font-mono text-[#64748B]">{currentQuestion.difficulty}</span>
            </div>

            <p className="text-base leading-relaxed text-[#0F172A]">{currentQuestion.question}</p>

            <div className="space-y-2.5">
              {currentQuestion.options.map((opt, idx) => {
                const selected = answers[currentIdx] === idx;
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() =>
                      setAnswers((prev) => {
                        const next = [...prev];
                        next[currentIdx] = idx;
                        return next;
                      })
                    }
                    className={`w-full text-left flex items-start gap-3 rounded-md border px-4 py-3 text-sm transition-colors ${
                      selected
                        ? 'border-[#1D4ED8] bg-[#EFF6FF] text-[#0F172A]'
                        : 'border-[#E2E8F0] bg-white text-[#334155] hover:bg-[#F8FAFC]'
                    }`}
                  >
                    <span
                      className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-sm border font-mono text-xs font-semibold ${
                        selected
                          ? 'border-[#1D4ED8] bg-[#1D4ED8] text-white'
                          : 'border-[#CBD5E1] text-[#475569]'
                      }`}
                    >
                      {String.fromCharCode(65 + idx)}
                    </span>
                    <span className="leading-relaxed">{opt}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E8F0] pt-4">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setMarked((prev) => {
                      const next = [...prev];
                      next[currentIdx] = !next[currentIdx];
                      return next;
                    })
                  }
                  className={`inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors ${
                    marked[currentIdx]
                      ? 'border-[#B45309] bg-[#FEF3C7] text-[#92400E]'
                      : 'border-[#E2E8F0] text-[#475569] hover:bg-[#F8FAFC]'
                  }`}
                >
                  <Flag className="h-3.5 w-3.5" />
                  {marked[currentIdx] ? 'Marked for review' : 'Mark for review'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setAnswers((prev) => {
                      const next = [...prev];
                      next[currentIdx] = null;
                      return next;
                    })
                  }
                  className="whitespace-nowrap shrink-0 rounded-md border border-[#E2E8F0] px-3 py-1.5 text-xs font-medium text-[#475569] hover:bg-[#F8FAFC]"
                >
                  Clear response
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={currentIdx === 0}
                  onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
                  className="whitespace-nowrap shrink-0 rounded-md border border-[#E2E8F0] px-3.5 py-1.5 text-xs font-medium text-[#334155] hover:bg-[#F8FAFC] disabled:opacity-40"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={currentIdx === questions.length - 1}
                  onClick={() => setCurrentIdx((i) => Math.min(questions.length - 1, i + 1))}
                  className="whitespace-nowrap shrink-0 rounded-md bg-[#0F172A] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#1E293B] disabled:opacity-40"
                >
                  Next question
                </button>
              </div>
            </div>
          </div>

          <aside className="border border-[#E2E8F0] bg-white rounded-lg p-5 space-y-4 h-fit">
            <div>
              <h3 className="font-display text-sm font-semibold text-[#0F172A]">Question palette</h3>
              <p className="text-xs text-[#64748B] mt-0.5 tabular-nums flex items-center gap-1.5">
                {answeredCount}/{questions.length} answered · {markedCount} marked
                {streamingQuestions && (
                  <span className="inline-flex items-center gap-1 text-[#1D4ED8]">
                    <Loader2 className="h-3 w-3 animate-spin" />
                    loading
                  </span>
                )}
              </p>
            </div>

            <div className="grid grid-cols-5 gap-2">
              {questions.map((_, idx) => {
                const isCurrent = idx === currentIdx;
                const isAnswered = answers[idx] !== null;
                const isMarked = marked[idx];
                const isVisited = visited[idx];

                let cls = 'border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B]'; // Not visited
                if (isMarked && isAnswered) cls = 'border-[#6D28D9] bg-[#EDE9FE] text-[#5B21B6]';
                else if (isMarked) cls = 'border-[#B45309] bg-[#FEF3C7] text-[#92400E]';
                else if (isAnswered) cls = 'border-[#15803D] bg-[#DCFCE7] text-[#166534]';
                else if (isVisited) cls = 'border-[#FCA5A5] bg-[#FEF2F2] text-[#991B1B]';

                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setCurrentIdx(idx)}
                    className={`h-9 rounded-md border font-mono text-xs font-semibold tabular-nums transition-all ${cls} ${
                      isCurrent ? 'ring-2 ring-[#1D4ED8] ring-offset-1' : ''
                    }`}
                  >
                    {idx + 1}
                  </button>
                );
              })}
              {streamingQuestions &&
                expectedCount > questions.length &&
                Array.from({ length: expectedCount - questions.length }, (_, offset) => (
                  <div
                    key={`pending-${questions.length + offset}`}
                    aria-hidden="true"
                    className="h-9 rounded-md border border-dashed border-[#CBD5E1] bg-[#F8FAFC] text-[#94A3B8] font-mono text-xs flex items-center justify-center animate-pulse"
                  >
                    {questions.length + offset + 1}
                  </div>
                ))}
            </div>

            <div className="space-y-1.5 border-t border-[#E2E8F0] pt-3 text-xs text-[#64748B]">
              <div className="flex items-center gap-2">
                <span className="h-3 w-3 rounded-sm border border-[#15803D] bg-[#DCFCE7]" />
                <span>Answered</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="h-3 w-3 rounded-sm border border-[#FCA5A5] bg-[#FEF2F2]" />
                <span>Visited, not answered</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="h-3 w-3 rounded-sm border border-[#B45309] bg-[#FEF3C7]" />
                <span>Marked for review</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="h-3 w-3 rounded-sm border border-[#6D28D9] bg-[#EDE9FE]" />
                <span>Answered & marked</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="h-3 w-3 rounded-sm border border-[#E2E8F0] bg-[#F8FAFC]" />
                <span>Not visited</span>
              </div>
            </div>
          </aside>
        </div>
      </div>
    );
  }

  if (phase === 'review') {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border border-[#E2E8F0] bg-white rounded-lg p-6">
          <div>
            <p className="text-xs font-medium text-[#64748B]">
              {exam} · {subjectScope === 'All' ? 'Mixed Subjects' : subjectScope} · Time taken {formatClock(elapsedSeconds)}
            </p>
            <h2 className="font-display text-2xl font-bold text-[#0F172A] mt-1 tabular-nums">
              {summary.score} / {summary.maxScore} marks
              {exam === 'UPSC' && (
                <span className="ml-2 text-sm font-mono font-medium text-[#1D4ED8]">
                  (≈ {((Math.max(0, summary.score) / Math.max(1, summary.maxScore)) * 200).toFixed(1)} / 200 Prelims GS eq.)
                </span>
              )}
            </h2>
            <p className="text-xs text-[#64748B] mt-1">
              {savingResult
                ? 'Saving test result and updating topic analytics...'
                : 'Answered questions have been logged to your analytics and Mistake Notebook.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setPhase('setup')}
            className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md border border-[#E2E8F0] bg-white px-4 py-2 text-sm font-medium text-[#0F172A] hover:bg-[#F8FAFC]"
          >
            <RotateCcw className="h-4 w-4" />
            New mock test
          </button>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 border border-[#E2E8F0] bg-white rounded-lg divide-y lg:divide-y-0 lg:divide-x divide-[#E2E8F0]">
          <div className="p-4">
            <p className="text-xs text-[#64748B]">Correct (+{summary.markPos})</p>
            <p className="font-mono text-2xl font-semibold text-[#15803D] mt-1 tabular-nums">
              {summary.correct}
            </p>
          </div>
          <div className="p-4">
            <p className="text-xs text-[#64748B]">Incorrect (−{summary.markNeg})</p>
            <p className="font-mono text-2xl font-semibold text-[#B91C1C] mt-1 tabular-nums">
              {summary.incorrect}
            </p>
          </div>
          <div className="p-4">
            <p className="text-xs text-[#64748B]">Unanswered (0)</p>
            <p className="font-mono text-2xl font-semibold text-[#475569] mt-1 tabular-nums">
              {summary.unanswered}
            </p>
          </div>
          <div className="p-4">
            <p className="text-xs text-[#64748B]">Accuracy</p>
            <p className="font-mono text-2xl font-semibold text-[#0F172A] mt-1 tabular-nums">
              {summary.accuracy}%
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="border border-[#E2E8F0] bg-white rounded-lg p-4 flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-[#0F172A]">Confident Attempts (Unmarked)</p>
              <p className="text-xs text-[#64748B] mt-0.5 tabular-nums">
                {summary.guessingRoi.confidentTotal} answered · {summary.guessingRoi.confidentAcc}% accuracy
              </p>
            </div>
            <p className={`font-mono text-lg font-semibold tabular-nums ${summary.guessingRoi.confidentNet >= 0 ? 'text-[#15803D]' : 'text-[#B91C1C]'}`}>
              {summary.guessingRoi.confidentNet >= 0 ? '+' : ''}{summary.guessingRoi.confidentNet}
            </p>
          </div>
          <div className="border border-[#E2E8F0] bg-white rounded-lg p-4 flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-[#0F172A]">Guessing ROI (Marked for Review)</p>
              <p className="text-xs text-[#64748B] mt-0.5 tabular-nums">
                {summary.guessingRoi.guessTotal > 0
                  ? `${summary.guessingRoi.guessTotal} guessed · ${summary.guessingRoi.guessAcc}% accuracy`
                  : 'No marked-for-review answers submitted'}
              </p>
            </div>
            <p className={`font-mono text-lg font-semibold tabular-nums ${summary.guessingRoi.guessNet >= 0 ? 'text-[#1D4ED8]' : 'text-[#B91C1C]'}`}>
              {summary.guessingRoi.guessNet >= 0 ? '+' : ''}{summary.guessingRoi.guessNet}
            </p>
          </div>
        </div>

        <div className="border border-[#E2E8F0] bg-white rounded-lg overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-sm font-semibold text-[#0F172A]">
                Negative-marking & time-waste analyzer
              </h3>
              <p className="text-xs text-[#64748B]">
                Marks lost directly to −{summary.markNeg} penalties: <span className="font-mono font-semibold text-[#B91C1C]">−{summary.negativeLoss}</span> ·
                Time spent on wrong attempts: <span className="font-mono font-semibold text-[#0F172A]">{formatClock(summary.timeWasteSec)}</span>
              </p>
            </div>
            <span className="text-xs font-mono text-[#64748B] tabular-nums">
              {summary.potentialSwing} mark swing vs skipping/fixing
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] font-medium text-[#64748B]">
                <tr>
                  <th className="px-5 py-2.5">Subject</th>
                  <th className="px-4 py-2.5 text-right">+{summary.markPos} / −{summary.markNeg} / 0</th>
                  <th className="px-4 py-2.5 text-right">Net marks</th>
                  <th className="px-4 py-2.5 text-right">Penalty lost</th>
                  <th className="px-5 py-2.5 text-right">Time spent</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {summary.subjectBreakdown.map((row) => (
                  <tr key={row.subject}>
                    <td className="px-5 py-2.5 font-medium text-[#0F172A]">{row.subject}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[#475569]">
                      <span className="text-[#15803D]">{row.correct}</span> /{' '}
                      <span className="text-[#B91C1C]">{row.incorrect}</span> / {row.skipped}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono font-semibold text-[#0F172A] tabular-nums">
                      {row.net}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-[#B91C1C] tabular-nums">
                      −{Number((row.incorrect * summary.markNeg).toFixed(2))}
                    </td>
                    <td className="px-5 py-2.5 text-right font-mono text-[#475569] tabular-nums">
                      {formatClock(row.timeSec)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="border-t border-[#E2E8F0] px-5 py-4 space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[#0F172A]">Question-by-Question Time Spent</span>
              <span className="font-mono text-[#64748B]">Avg {formatClock(summary.avgQTime)} / Q</span>
            </div>
            <div className="grid grid-cols-5 sm:grid-cols-10 gap-2">
              {questions.map((q, idx) => {
                const t = questionTimes[idx] || 0;
                const sel = answers[idx];
                const isSkipped = sel === null || sel === undefined;
                const isCorrect = sel === q.correctIndex;
                const barColor = isSkipped ? '#94A3B8' : isCorrect ? '#16A34A' : '#DC2626';
                const pct = Math.max(10, Math.round((t / summary.maxQTime) * 100));
                return (
                  <div key={idx} className="rounded border border-[#E2E8F0] bg-[#F8FAFC] p-1.5 text-center space-y-1">
                    <div className="h-10 flex items-end justify-center">
                      <div
                        className="w-3 rounded-t transition-all"
                        style={{ height: `${pct}%`, backgroundColor: barColor }}
                      />
                    </div>
                    <p className="font-mono text-[10px] font-semibold text-[#0F172A]">Q{idx + 1}</p>
                    <p className="font-mono text-[10px] text-[#64748B]">{t}s</p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <div className="space-y-4">
          <h3 className="font-display text-base font-semibold text-[#0F172A]">Solution review</h3>
          {questions.map((q, idx) => {
            const sel = answers[idx];
            const isCorrect = sel === q.correctIndex;
            const isSkipped = sel === null || sel === undefined;
            return (
              <div key={idx} className="border border-[#E2E8F0] bg-white rounded-lg p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-[#64748B]">
                    Q{idx + 1} · {q.subject} · {q.topic}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 font-semibold ${
                      isSkipped ? 'text-[#64748B]' : isCorrect ? 'text-[#15803D]' : 'text-[#B91C1C]'
                    }`}
                  >
                    {isSkipped ? (
                      'Skipped (0)'
                    ) : isCorrect ? (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5" /> Correct (+4)
                      </>
                    ) : (
                      <>
                        <XCircle className="h-3.5 w-3.5" /> Incorrect (−1)
                      </>
                    )}
                  </span>
                </div>
                <p className="text-sm font-medium text-[#0F172A] leading-relaxed">{q.question}</p>
                <div className="grid gap-1.5 sm:grid-cols-2 text-xs">
                  {q.options.map((opt, oi) => {
                    const isRight = oi === q.correctIndex;
                    const isChosen = oi === sel;
                    return (
                      <div
                        key={oi}
                        className={`rounded-md border px-3 py-2 ${
                          isRight
                            ? 'border-[#15803D] bg-[#F0FDF4] text-[#14532D] font-medium'
                            : isChosen
                            ? 'border-[#B91C1C] bg-[#FEF2F2] text-[#7F1D1D]'
                            : 'border-[#E2E8F0] text-[#475569]'
                        }`}
                      >
                        <span className="font-mono font-semibold mr-1.5">{String.fromCharCode(65 + oi)}.</span>
                        {opt}
                      </div>
                    );
                  })}
                </div>
                <p className="text-xs leading-relaxed text-[#475569] border-t border-[#E2E8F0] pt-3">
                  <span className="font-semibold text-[#0F172A]">Explanation: </span>
                  {q.explanation}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-[1.15fr_1fr]">
        <div className="border border-[#E2E8F0] bg-white rounded-lg p-6 space-y-5">
          <div>
            <h2 className="font-display text-lg font-semibold text-[#0F172A]">
              Configure timed mock test
            </h2>
            <p className="text-sm text-[#64748B] mt-1">
              Simulates official +4 correct, −1 incorrect, 0 unanswered scoring with a question palette and solution review.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="space-y-1.5 text-xs font-medium text-[#475569]">
              <span>Exam</span>
              <select
                value={exam}
                onChange={(e) => handleExamChange(e.target.value as ExamType)}
                className="w-full rounded-md border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#0F172A] focus:border-[#1D4ED8] focus:outline-none"
              >
                <option value="JEE">JEE</option>
                <option value="NEET">NEET</option>
                <option value="UPSC">UPSC</option>
              </select>
            </label>

            <label className="space-y-1.5 text-xs font-medium text-[#475569]">
              <span>Subject scope</span>
              <select
                value={subjectScope}
                onChange={(e) => setSubjectScope(e.target.value)}
                className="w-full rounded-md border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#0F172A] focus:border-[#1D4ED8] focus:outline-none"
              >
                <option value="All">All subjects (mixed)</option>
                {subjectOptions.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1.5 text-xs font-medium text-[#475569]">
              <span>Question count ({exam === 'UPSC' ? '+2 / −0.66' : '+4 / −1'})</span>
              <select
                value={count}
                onChange={(e) => handleCountChange(Number(e.target.value) as 5 | 10 | 15 | 20 | 30)}
                className="w-full rounded-md border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#0F172A] focus:border-[#1D4ED8] focus:outline-none"
              >
                <option value={5}>5 questions ({exam === 'UPSC' ? '10' : '20'} marks · Quick check)</option>
                <option value={10}>10 questions ({exam === 'UPSC' ? '20' : '40'} marks · Sectional)</option>
                <option value={15}>15 questions ({exam === 'UPSC' ? '30' : '60'} marks · Mini mock)</option>
                <option value={20}>20 questions ({exam === 'UPSC' ? '40' : '80'} marks · Paper sprint)</option>
                <option value={30}>30 questions ({exam === 'UPSC' ? '60' : '120'} marks · Full-pattern block)</option>
              </select>
            </label>

            <label className="space-y-1.5 text-xs font-medium text-[#475569]">
              <span>Difficulty</span>
              <select
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value as DifficultyLevel)}
                className="w-full rounded-md border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#0F172A] focus:border-[#1D4ED8] focus:outline-none"
              >
                <option value="Foundation">Foundation</option>
                <option value="Moderate">Moderate</option>
                <option value="Exam Level">Exam Level</option>
              </select>
            </label>

            <label className="space-y-1.5 text-xs font-medium text-[#475569]">
              <span>Time limit (minutes)</span>
              <input
                type="number"
                min={5}
                max={200}
                value={minutesLimit}
                onChange={(e) => setMinutesLimit(Math.max(5, Math.min(200, Number(e.target.value) || 15)))}
                className="w-full rounded-md border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#0F172A] font-mono tabular-nums focus:border-[#1D4ED8] focus:outline-none"
              />
            </label>

            <label className="space-y-1.5 text-xs font-medium text-[#475569]">
              <span>Exam mode</span>
              <select
                value={shiftMode ? 'strict' : 'standard'}
                onChange={(e) => setShiftMode(e.target.value === 'strict')}
                className="w-full rounded-md border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#0F172A] focus:border-[#1D4ED8] focus:outline-none"
              >
                <option value="standard">Quick Mock</option>
                <option value="strict">Shift Simulator (Strict)</option>
              </select>
            </label>
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-md border border-[#FECACA] bg-[#FEF2F2] px-3 py-2.5 text-xs text-[#991B1B]">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="button"
            disabled={loading}
            onClick={handleStartTest}
            className="inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 rounded-md bg-[#1D4ED8] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#1E40AF] disabled:opacity-60 transition-colors"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
            {loading ? 'Preparing first questions...' : 'Start timed mock test'}
          </button>
        </div>

        <div className="border border-[#E2E8F0] bg-white rounded-lg p-6 space-y-4">
          <h3 className="font-display text-base font-semibold text-[#0F172A]">Scoring rules & format</h3>
          <div className="divide-y divide-[#E2E8F0] text-sm">
            <div className="flex items-center justify-between py-2.5">
              <span className="text-[#475569]">Correct answer</span>
              <span className="font-mono font-semibold text-[#15803D] tabular-nums">+4 marks</span>
            </div>
            <div className="flex items-center justify-between py-2.5">
              <span className="text-[#475569]">Incorrect answer</span>
              <span className="font-mono font-semibold text-[#B91C1C] tabular-nums">−1 mark</span>
            </div>
            <div className="flex items-center justify-between py-2.5">
              <span className="text-[#475569]">Unanswered / cleared</span>
              <span className="font-mono font-semibold text-[#64748B] tabular-nums">0 marks</span>
            </div>
            <div className="flex items-center justify-between py-2.5">
              <span className="text-[#475569]">Auto-sync</span>
              <span className="text-xs font-medium text-[#0F172A]">Logs mistakes & accuracy</span>
            </div>
          </div>
          <p className="text-xs leading-relaxed text-[#64748B]">
            Your timer runs continuously until submission or timeout. Scores are normalized on the +4 / −1 scale for cross-exam tracking; UPSC mocks also display your Prelims GS equivalent (+2 / −0.66, scaled to 200).
          </p>
        </div>
      </div>

      <section className="border border-[#E2E8F0] bg-white rounded-lg overflow-hidden">
        <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-3.5">
          <h3 className="font-display text-base font-semibold text-[#0F172A]">Recent mock results</h3>
          <span className="text-xs font-mono text-[#64748B] tabular-nums">{mockResults.length} saved</span>
        </div>

        {mockResults.length === 0 ? (
          <div className="px-5 py-10 text-center text-sm text-[#64748B]">
            No mock tests submitted yet. Complete a timed paper above to track +4/−1 score progress.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-medium text-[#64748B]">
                <tr>
                  <th className="px-5 py-2.5">Test</th>
                  <th className="px-4 py-2.5">Exam</th>
                  <th className="px-4 py-2.5 text-right">Score</th>
                  <th className="px-4 py-2.5 text-right">+4 / −1 / 0</th>
                  <th className="px-5 py-2.5 text-right">Duration</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {mockResults.map((res) => (
                  <tr key={res.id} className="hover:bg-[#F8FAFC]">
                    <td className="px-5 py-3 font-medium text-[#0F172A]">{res.title}</td>
                    <td className="px-4 py-3 text-xs text-[#475569]">{res.exam}</td>
                    <td className="px-4 py-3 text-right font-mono font-semibold text-[#0F172A] tabular-nums">
                      {res.score} / {res.maxScore}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs text-[#475569] tabular-nums">
                      <span className="text-[#15803D]">{res.correctCount}</span> /{' '}
                      <span className="text-[#B91C1C]">{res.incorrectCount}</span> / {res.unansweredCount}
                    </td>
                    <td className="px-5 py-3 text-right font-mono text-xs text-[#64748B] tabular-nums">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3" />
                        {formatClock(res.durationSeconds)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
