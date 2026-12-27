import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Mic,
  MicOff,
  RefreshCw,
  Send,
  Trash2,
  XCircle,
} from 'lucide-react';
import {
  SUBJECTS_BY_EXAM,
  TOPICS_BY_SUBJECT,
  type DifficultyLevel,
  type ExamType,
  type Subject,
} from '../lib/curriculum';
import { useVoiceInput } from '../lib/useVoiceInput';
import type {
  ChatMessage,
  GeneratedQuestion,
  QuestionFormat,
  QuizAttempt,
  TopicStat,
} from '../lib/types';

interface QuizChatbotProps {
  initialTarget: { exam: ExamType; subject: Subject; topic: string } | null;
  onConsumeTarget: () => void;
  attempts: QuizAttempt[];
  messages: ChatMessage[];
  weakTopics: TopicStat[];
  onRecordAttempt: (input: {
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
  onSaveChatMessage: (input: {
    role: 'user' | 'assistant';
    exam: ExamType;
    subject: Subject;
    topic: string;
    text: string;
  }) => Promise<void>;
  onClearChat: () => Promise<void>;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D'];

export function QuizChatbot({
  initialTarget,
  onConsumeTarget,
  attempts,
  messages,
  weakTopics,
  onRecordAttempt,
  onSaveChatMessage,
  onClearChat,
}: QuizChatbotProps) {
  const [mode, setMode] = useState<'quiz' | 'chat'>('quiz');
  const [exam, setExam] = useState<ExamType>('JEE');
  const [subject, setSubject] = useState<Subject>('Physics');
  const [topic, setTopic] = useState<string>(TOPICS_BY_SUBJECT.Physics[0]);
  const [difficulty, setDifficulty] = useState<DifficultyLevel>('Exam Level');
  const [questionFormat, setQuestionFormat] = useState<QuestionFormat>('mcq');

  // Quiz state
  const [currentQuestion, setCurrentQuestion] = useState<GeneratedQuestion | null>(null);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [numericInput, setNumericInput] = useState('');
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [quizLoading, setQuizLoading] = useState(false);
  const [quizError, setQuizError] = useState<string | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [savingAttempt, setSavingAttempt] = useState(false);
  const timerRef = useRef<number | null>(null);
  const prefetchedRef = useRef<{ key: string; question: GeneratedQuestion } | null>(null);
  const prefetchAbortRef = useRef<AbortController | null>(null);

  // Chat state
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [streamingReply, setStreamingReply] = useState('');
  const [chatError, setChatError] = useState<string | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const chatAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      prefetchAbortRef.current?.abort();
      chatAbortRef.current?.abort();
    };
  }, []);

  const { listening, voiceError, toggleListening } = useVoiceInput((transcript) => {
    setChatInput((prev) => (prev.trim() ? `${prev.trim()} ${transcript}` : transcript));
  });

  useEffect(() => {
    if (initialTarget) {
      setExam(initialTarget.exam);
      setSubject(initialTarget.subject);
      setTopic(initialTarget.topic);
      setMode('quiz');
      onConsumeTarget();
    }
  }, [initialTarget, onConsumeTarget]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, chatLoading, streamingReply]);

  useEffect(() => {
    if (currentQuestion && !isSubmitted) {
      timerRef.current = window.setInterval(() => {
        setElapsedSeconds((prev) => prev + 1);
      }, 1000);
    } else if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
    };
  }, [currentQuestion, isSubmitted]);

  const handleExamChange = (nextExam: ExamType) => {
    setExam(nextExam);
    const allowed = SUBJECTS_BY_EXAM[nextExam];
    if (!allowed.includes(subject)) {
      const nextSubj = allowed[0];
      setSubject(nextSubj);
      setTopic(TOPICS_BY_SUBJECT[nextSubj][0]);
    }
  };

  const handleSubjectChange = (nextSubj: Subject) => {
    setSubject(nextSubj);
    setTopic(TOPICS_BY_SUBJECT[nextSubj][0]);
  };

  const makeQuizKey = () => `${exam}|${subject}|${topic}|${difficulty}|${questionFormat}`;

  const prefetchNextQuestion = (avoidOverride: string[]) => {
    const key = makeQuizKey();
    prefetchAbortRef.current?.abort();
    const controller = new AbortController();
    prefetchAbortRef.current = controller;

    fetch('/api/quiz/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ exam, subject, topic, difficulty, questionFormat, avoidQuestions: avoidOverride }),
      signal: controller.signal,
    })
      .then(async (res) => {
        if (!res.ok) return;
        const data = (await res.json()) as GeneratedQuestion;
        if (!controller.signal.aborted && data?.question) {
          prefetchedRef.current = { key, question: data };
        }
      })
      .catch(() => {
        // Silent prefetch failure; user click will fetch normally
      });
  };

  const generateQuestion = async () => {
    setQuizError(null);
    setSelectedOption(null);
    setNumericInput('');
    setIsSubmitted(false);
    setElapsedSeconds(0);

    const key = makeQuizKey();
    if (prefetchedRef.current && prefetchedRef.current.key === key) {
      const nextQ = prefetchedRef.current.question;
      prefetchedRef.current = null;
      setCurrentQuestion(nextQ);
      setQuizLoading(false);
      return;
    }

    setQuizLoading(true);
    const avoidQuestions = attempts
      .filter((a) => a.topic === topic)
      .slice(0, 5)
      .map((a) => a.question.slice(0, 140));

    try {
      const res = await fetch('/api/quiz/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ exam, subject, topic, difficulty, questionFormat, avoidQuestions }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to generate question.');
      }
      setCurrentQuestion(data as GeneratedQuestion);
    } catch (err) {
      setQuizError(err instanceof Error ? err.message : 'Unable to generate question.');
    } finally {
      setQuizLoading(false);
    }
  };

  const submitAnswer = async () => {
    if (!currentQuestion || isSubmitted) return;
    let resolvedSelected = selectedOption;
    if (currentQuestion.format === 'numerical' && typeof currentQuestion.numericAnswer === 'number') {
      const parsed = Number(numericInput.trim());
      if (!Number.isFinite(parsed)) {
        setQuizError('Enter a valid number to submit.');
        return;
      }
      const tol = currentQuestion.tolerance ?? 0.1;
      const isRight = Math.abs(parsed - currentQuestion.numericAnswer) <= tol;
      resolvedSelected = isRight
        ? currentQuestion.correctIndex
        : (currentQuestion.correctIndex + 1) % 4;
      setSelectedOption(resolvedSelected);
    }
    if (resolvedSelected === null) return;
    setIsSubmitted(true);
    setSavingAttempt(true);
    setQuizError(null);

    // Prefetch next question silently while student reads the explanation
    const nextAvoid = [
      currentQuestion.question.slice(0, 140),
      ...attempts
        .filter((a) => a.topic === topic)
        .slice(0, 4)
        .map((a) => a.question.slice(0, 140)),
    ];
    prefetchNextQuestion(nextAvoid);

    try {
      await onRecordAttempt({
        exam: currentQuestion.exam,
        subject: currentQuestion.subject,
        topic: currentQuestion.topic,
        difficulty: currentQuestion.difficulty,
        question: currentQuestion.question,
        options: currentQuestion.options,
        selectedIndex: resolvedSelected,
        correctIndex: currentQuestion.correctIndex,
        explanation: currentQuestion.explanation,
        timeSeconds: Math.max(1, elapsedSeconds),
      });
    } catch (err) {
      setQuizError(err instanceof Error ? err.message : 'Could not save quiz attempt.');
    } finally {
      setSavingAttempt(false);
    }
  };

  const sendChatMessage = async (textOverride?: string) => {
    const text = (textOverride ?? chatInput).trim();
    if (!text || chatLoading) return;
    chatAbortRef.current?.abort();
    const controller = new AbortController();
    chatAbortRef.current = controller;

    setChatInput('');
    setChatError(null);
    setStreamingReply('');
    setChatLoading(true);

    const history = messages.slice(-8).map((m) => ({ role: m.role, text: m.text }));

    // Save user message in parallel so Firestore round-trip never delays the tutor reply
    void onSaveChatMessage({ role: 'user', exam, subject, topic, text }).catch(() => {
      // Errors surfaced via app state listener if write fails
    });

    try {
      const res = await fetch('/api/quiz/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ exam, subject, topic, message: text, history, stream: true }),
        signal: controller.signal,
      });

      const contentType = res.headers.get('content-type') || '';
      if (!res.ok || !contentType.includes('text/event-stream') || !res.body) {
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || 'Tutor request failed.');
        }
        await onSaveChatMessage({
          role: 'assistant',
          exam,
          subject,
          topic,
          text: data.reply,
        });
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let finalReply = '';
      let streamError: string | null = null;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const parts = buffer.split('\n\n');
        buffer = parts.pop() ?? '';

        for (const chunk of parts) {
          const line = chunk.split('\n').find((l) => l.startsWith('data:'));
          if (!line) continue;
          const jsonStr = line.slice(5).trim();
          if (!jsonStr) continue;
          try {
            const event = JSON.parse(jsonStr) as {
              type: 'delta' | 'done' | 'error';
              text?: string;
              reply?: string;
              error?: string;
            };
            if (event.type === 'delta' && event.text) {
              finalReply += event.text;
              setStreamingReply(finalReply);
            } else if (event.type === 'done' && event.reply) {
              finalReply = event.reply;
              setStreamingReply(finalReply);
            } else if (event.type === 'error') {
              streamError = event.error || 'Tutor request failed.';
            }
          } catch {
            // Ignore partial frame
          }
        }
      }

      if (controller.signal.aborted) return;

      if (!finalReply.trim()) {
        throw new Error(streamError || 'Received empty reply from tutor.');
      }

      await onSaveChatMessage({
        role: 'assistant',
        exam,
        subject,
        topic,
        text: finalReply.trim().slice(0, 4000),
      });
      setStreamingReply('');
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setChatError(err instanceof Error ? err.message : 'Could not reach tutor chatbot.');
      setStreamingReply('');
    } finally {
      setChatLoading(false);
    }
  };

  const allowedSubjects = SUBJECTS_BY_EXAM[exam];
  const topicOptions = TOPICS_BY_SUBJECT[subject];
  const recentCorrect = attempts.slice(0, 10).filter((a) => a.isCorrect).length;
  const recentTotal = Math.min(10, attempts.length);

  return (
    <div className="space-y-6">
      {/* Top configuration toolbar */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-1 p-1 bg-[#F1F5F9] rounded-lg">
            <button
              type="button"
              onClick={() => setMode('quiz')}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                mode === 'quiz' ? 'bg-white text-[#0F172A] shadow-xs' : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              MCQ Quiz Drill
            </button>
            <button
              type="button"
              onClick={() => setMode('chat')}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                mode === 'chat' ? 'bg-white text-[#0F172A] shadow-xs' : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              Tutor Q&A Chat
            </button>
          </div>

          <div className="text-xs text-[#64748B] tabular-nums">
            Recent accuracy:{' '}
            <span className="font-mono font-semibold text-[#0F172A]">
              {recentTotal > 0 ? `${Math.round((recentCorrect / recentTotal) * 100)}% (${recentCorrect}/${recentTotal})` : '—'}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 pt-1">
          <label className="space-y-1">
            <span className="block text-xs font-medium text-[#475569]">Exam</span>
            <select
              value={exam}
              onChange={(e) => handleExamChange(e.target.value as ExamType)}
              className="w-full h-10 px-3 text-sm bg-white border border-[#CBD5E1] rounded-lg text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8]"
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
              onChange={(e) => handleSubjectChange(e.target.value as Subject)}
              className="w-full h-10 px-3 text-sm bg-white border border-[#CBD5E1] rounded-lg text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8]"
            >
              {allowedSubjects.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1">
            <span className="block text-xs font-medium text-[#475569]">Topic</span>
            <select
              value={topicOptions.includes(topic) ? topic : '__custom__'}
              onChange={(e) => {
                if (e.target.value !== '__custom__') setTopic(e.target.value);
              }}
              className="w-full h-10 px-3 text-sm bg-white border border-[#CBD5E1] rounded-lg text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8]"
            >
              {topicOptions.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
              {!topicOptions.includes(topic) && <option value="__custom__">{topic}</option>}
            </select>
          </label>

          <label className="space-y-1">
            <span className="block text-xs font-medium text-[#475569]">Difficulty</span>
            <select
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value as DifficultyLevel)}
              className="w-full h-10 px-3 text-sm bg-white border border-[#CBD5E1] rounded-lg text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8]"
            >
              <option value="Foundation">Foundation</option>
              <option value="Moderate">Moderate</option>
              <option value="Exam Level">Exam Level</option>
            </select>
          </label>

          <label className="space-y-1">
            <span className="block text-xs font-medium text-[#475569]">Format</span>
            <select
              value={questionFormat}
              onChange={(e) => setQuestionFormat(e.target.value as QuestionFormat)}
              className="w-full h-10 px-3 text-sm bg-white border border-[#CBD5E1] rounded-lg text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8]"
            >
              <option value="mcq">Single MCQ</option>
              <option value="numerical">{exam === 'UPSC' ? 'Numerical (CSAT)' : 'Numerical (Sec B)'}</option>
              <option value="assertion-reason">{exam === 'UPSC' ? 'Statement I & II' : 'Assertion–Reason'}</option>
              <option value="match-column">{exam === 'UPSC' ? 'Match the Pairs' : 'Match the Column'}</option>
            </select>
          </label>
        </div>

        {weakTopics.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#F1F5F9]">
            <span className="text-xs text-[#64748B] shrink-0">Quick drill weak topics:</span>
            {weakTopics.slice(0, 3).map((w) => (
              <button
                key={w.key}
                type="button"
                onClick={() => {
                  setExam(w.exam);
                  setSubject(w.subject);
                  setTopic(w.topic);
                }}
                className="text-xs font-medium text-[#B91C1C] hover:text-[#991B1B] underline decoration-[#FECACA] underline-offset-2 whitespace-nowrap shrink-0 tabular-nums"
              >
                {w.topic} ({w.accuracy}%)
              </button>
            ))}
          </div>
        )}
      </div>

      {mode === 'quiz' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 bg-white border border-[#E2E8F0] rounded-xl p-6 space-y-5">
            {quizError && (
              <div className="p-3.5 text-sm text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-lg flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span className="flex-1">{quizError}</span>
              </div>
            )}

            {!currentQuestion && !quizLoading ? (
              <div className="py-12 text-center space-y-4">
                <div className="space-y-1.5">
                  <h2 className="text-lg font-semibold text-[#0F172A]">Ready to practice {subject}?</h2>
                  <p className="text-sm text-[#475569] max-w-md mx-auto">
                    Generate a fresh {exam} {difficulty.toLowerCase()} question on <span className="font-medium text-[#0F172A]">{topic}</span>. Every answer updates your accuracy curve and weak-topic diagnostics automatically.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={generateQuestion}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors"
                >
                  Generate question
                </button>
              </div>
            ) : quizLoading ? (
              <div className="py-16 flex flex-col items-center justify-center gap-3 text-[#475569]">
                <Loader2 className="w-6 h-6 animate-spin text-[#1D4ED8]" />
                <p className="text-sm">Authoring {exam} {subject} question on {topic}...</p>
              </div>
            ) : currentQuestion ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E2E8F0]">
                  <p className="text-xs text-[#64748B]">
                    {currentQuestion.exam} · {currentQuestion.subject} · {currentQuestion.topic} · {currentQuestion.difficulty}
                  </p>
                  <span className="font-mono text-xs font-medium text-[#475569] tabular-nums">
                    Time: {Math.floor(elapsedSeconds / 60)}:{String(elapsedSeconds % 60).padStart(2, '0')}
                  </span>
                </div>

                <p className="text-[15px] leading-relaxed font-medium text-[#0F172A] whitespace-pre-wrap">
                  {currentQuestion.question}
                </p>

                {currentQuestion.format === 'numerical' && typeof currentQuestion.numericAnswer === 'number' ? (
                  <div className="space-y-2.5">
                    <label className="block text-xs font-medium text-[#475569]">
                      Section-B numerical answer (integer or decimal)
                    </label>
                    <input
                      type="number"
                      step="any"
                      disabled={isSubmitted}
                      value={numericInput}
                      onChange={(e) => setNumericInput(e.target.value)}
                      placeholder="Enter your calculated value..."
                      className="w-full max-w-xs h-11 px-3.5 font-mono text-base bg-white border border-[#CBD5E1] rounded-lg text-[#0F172A] focus:border-[#1D4ED8] focus:outline-none"
                    />
                    {isSubmitted && (
                      <p className="text-xs font-mono text-[#15803D]">
                        Exact answer: {currentQuestion.numericAnswer}
                      </p>
                    )}
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {currentQuestion.options.map((option, idx) => {
                      const isSelected = selectedOption === idx;
                      const isCorrect = idx === currentQuestion.correctIndex;
                      let cls =
                        'w-full text-left px-4 py-3 rounded-lg border text-sm transition-colors flex items-start gap-3';
                      if (isSubmitted) {
                        if (isCorrect) {
                          cls += ' bg-[#F0FDF4] border-[#86EFAC] text-[#14532D]';
                        } else if (isSelected && !isCorrect) {
                          cls += ' bg-[#FEF2F2] border-[#FCA5A5] text-[#7F1D1D]';
                        } else {
                          cls += ' bg-[#F8FAFC] border-[#E2E8F0] text-[#64748B]';
                        }
                      } else if (isSelected) {
                        cls += ' bg-[#EFF6FF] border-[#1D4ED8] text-[#1E3A8A]';
                      } else {
                        cls += ' bg-white border-[#CBD5E1] text-[#0F172A] hover:bg-[#F8FAFC]';
                      }

                      return (
                        <button
                          key={idx}
                          type="button"
                          disabled={isSubmitted}
                          onClick={() => setSelectedOption(idx)}
                          className={cls}
                        >
                          <span className="font-mono font-semibold shrink-0">{OPTION_LETTERS[idx]}.</span>
                          <span className="flex-1 leading-snug">{option}</span>
                          {isSubmitted && isCorrect && (
                            <CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0 mt-0.5" />
                          )}
                          {isSubmitted && isSelected && !isCorrect && (
                            <XCircle className="w-4 h-4 text-[#B91C1C] shrink-0 mt-0.5" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}

                {!isSubmitted ? (
                  <div className="flex items-center justify-between gap-3 pt-2">
                    <button
                      type="button"
                      onClick={generateQuestion}
                      className="text-xs font-medium text-[#475569] hover:text-[#0F172A] inline-flex items-center gap-1.5"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      Skip question
                    </button>
                    <button
                      type="button"
                      onClick={submitAnswer}
                      disabled={
                        currentQuestion.format === 'numerical' && typeof currentQuestion.numericAnswer === 'number'
                          ? !numericInput.trim()
                          : selectedOption === null
                      }
                      className="px-5 py-2.5 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-40 rounded-lg transition-colors"
                    >
                      Check answer
                    </button>
                  </div>
                ) : (
                  <div className="space-y-4 pt-3 border-t border-[#E2E8F0]">
                    <div className="space-y-1.5">
                      <p
                        className={`text-sm font-semibold flex items-center gap-1.5 ${
                          selectedOption === currentQuestion.correctIndex ? 'text-[#15803D]' : 'text-[#B91C1C]'
                        }`}
                      >
                        {selectedOption === currentQuestion.correctIndex ? (
                          <>
                            <CheckCircle2 className="w-4 h-4" />
                            Correct — saved to your analytics
                          </>
                        ) : (
                          <>
                            <XCircle className="w-4 h-4" />
                            Incorrect — correct option is {OPTION_LETTERS[currentQuestion.correctIndex]}
                          </>
                        )}
                        {savingAttempt && <Loader2 className="w-3.5 h-3.5 animate-spin ml-1 text-[#64748B]" />}
                      </p>
                      <p className="text-sm text-[#334155] leading-relaxed whitespace-pre-wrap">
                        {currentQuestion.explanation}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        onClick={generateQuestion}
                        className="px-4 py-2 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors whitespace-nowrap shrink-0"
                      >
                        Next question
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMode('chat');
                          sendChatMessage(
                            `Explain this ${currentQuestion.exam} question step by step and share the key shortcut: "${currentQuestion.question.slice(0, 260)}"`
                          );
                        }}
                        className="px-4 py-2 text-xs font-semibold text-[#0F172A] bg-[#F1F5F9] hover:bg-[#E2E8F0] rounded-lg transition-colors whitespace-nowrap shrink-0"
                      >
                        Discuss with Tutor
                      </button>
                    </div>
                  </div>
                )}
              </>
            ) : null}
          </div>

          {/* Recent attempts sidebar */}
          <div className="lg:col-span-4 bg-white border border-[#E2E8F0] rounded-xl overflow-hidden flex flex-col">
            <div className="px-5 py-4 border-b border-[#E2E8F0]">
              <h3 className="text-sm font-semibold text-[#0F172A]">Recent quiz history</h3>
              <p className="text-xs text-[#64748B]">Latest graded attempts synced to analytics</p>
            </div>
            {attempts.length > 0 ? (
              <ul className="divide-y divide-[#F1F5F9] max-h-[460px] overflow-y-auto">
                {attempts.slice(0, 12).map((a) => (
                  <li key={a.id} className="px-5 py-3 space-y-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-xs font-medium text-[#0F172A] line-clamp-2">{a.question}</p>
                      <span
                        className={`text-xs font-semibold shrink-0 ${
                          a.isCorrect ? 'text-[#15803D]' : 'text-[#B91C1C]'
                        }`}
                      >
                        {a.isCorrect ? 'Correct' : 'Missed'}
                      </span>
                    </div>
                    <p className="text-xs text-[#64748B] tabular-nums">
                      {a.exam} · {a.subject} · {a.topic} · {a.timeSeconds}s
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="p-6 text-xs text-[#64748B] text-center">
                No questions answered yet. Your graded attempts will appear here.
              </p>
            )}
          </div>
        </div>
      ) : (
        /* Tutor Q&A Chatbot View */
        <div className="bg-white border border-[#E2E8F0] rounded-xl flex flex-col h-[560px]">
          <div className="px-5 py-3.5 border-b border-[#E2E8F0] flex items-center justify-between gap-4">
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-[#0F172A]">JEE, NEET & UPSC Tutor Chat</h2>
              <p className="text-xs text-[#64748B] truncate">
                Focus: {exam} · {subject} · {topic}
              </p>
            </div>
            {messages.length > 0 && (
              <button
                type="button"
                onClick={onClearChat}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#64748B] hover:text-[#B91C1C] transition-colors whitespace-nowrap shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Clear history
              </button>
            )}
          </div>

          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            {messages.length === 0 && !chatLoading ? (
              <div className="h-full flex flex-col items-center justify-center text-center space-y-4 px-4">
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-[#0F172A]">Ask any {exam} {subject} doubt</p>
                  <p className="text-xs text-[#64748B] max-w-sm">
                    Get step-by-step derivations, formula comparisons, NCERT highlights, or conversational rapid-fire quizzes on {topic}.
                  </p>
                </div>
                <div className="flex flex-wrap justify-center gap-2">
                  {[
                    `Quiz me on ${topic} with a tricky conceptual question`,
                    `Summarize key formulas for ${topic}`,
                    `What are the most common mistakes in ${topic}?`,
                  ].map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => sendChatMessage(prompt)}
                      className="px-3 py-1.5 text-xs font-medium text-[#334155] bg-[#F1F5F9] hover:bg-[#E2E8F0] rounded-lg transition-colors"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
                >
                  <p className="text-[11px] text-[#64748B] mb-1">
                    {msg.role === 'user' ? 'You' : 'Tutor'} · {msg.subject}
                  </p>
                  <div
                    className={`max-w-[82%] rounded-xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                      msg.role === 'user'
                        ? 'bg-[#1D4ED8] text-white'
                        : 'bg-[#F8FAFC] border border-[#E2E8F0] text-[#0F172A]'
                    }`}
                  >
                    {msg.text}
                  </div>
                </div>
              ))
            )}

            {streamingReply ? (
              <div className="flex flex-col items-start">
                <p className="text-[11px] text-[#64748B] mb-1">Tutor · {subject}</p>
                <div className="max-w-[82%] rounded-xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap bg-[#F8FAFC] border border-[#E2E8F0] text-[#0F172A]">
                  {streamingReply}
                </div>
              </div>
            ) : chatLoading ? (
              <div className="flex items-center gap-2 text-xs text-[#64748B]">
                <Loader2 className="w-4 h-4 animate-spin text-[#1D4ED8]" />
                Drafting explanation...
              </div>
            ) : null}

            {chatError && (
              <div className="p-3 text-xs text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-lg flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{chatError}</span>
              </div>
            )}
            <div ref={chatEndRef} />
          </div>

          <div className="p-4 border-t border-[#E2E8F0] space-y-1.5">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendChatMessage();
              }}
              className="flex items-center gap-2"
            >
              <button
                type="button"
                onClick={toggleListening}
                title={listening ? 'Stop voice input' : 'Dictate question'}
                aria-label={listening ? 'Stop voice input' : 'Dictate question'}
                className={`h-10 w-10 shrink-0 rounded-lg border flex items-center justify-center transition-colors ${
                  listening
                    ? 'border-[#B91C1C] bg-[#FEF2F2] text-[#B91C1C]'
                    : 'border-[#CBD5E1] bg-white text-[#475569] hover:text-[#0F172A] hover:bg-[#F8FAFC]'
                }`}
              >
                {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              </button>
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                maxLength={1500}
                placeholder={`Ask or dictate a ${exam} ${subject} question on ${topic}...`}
                className="flex-1 h-10 px-3.5 text-sm bg-white border border-[#CBD5E1] rounded-lg text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8]"
              />
              <button
                type="submit"
                disabled={!chatInput.trim() || chatLoading}
                className="inline-flex items-center gap-1.5 h-10 px-4 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-40 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <Send className="w-4 h-4" />
                Send
              </button>
            </form>
            {voiceError && <p className="text-[11px] text-[#B91C1C]">{voiceError}</p>}
          </div>
        </div>
      )}
    </div>
  );
}
