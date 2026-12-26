import { useEffect, useRef, useState } from 'react';
import { AlertCircle, Check, Copy, Headphones, Loader2, Pause, Play, Square } from 'lucide-react';
import { getDefaultExamForTrack, getSubjectsForTrack, TOPICS_BY_SUBJECT, type ExamTrack, type ExamType, type Subject } from '../lib/curriculum';
import type { AudioScriptResponse, TopicStat } from '../lib/types';

interface AudioRevisionViewProps {
  examTrack: ExamTrack;
  weakTopics: TopicStat[];
}

export function AudioRevisionView({ examTrack, weakTopics }: AudioRevisionViewProps) {
  const defaultExam: ExamType = getDefaultExamForTrack(examTrack);
  const [exam, setExam] = useState<ExamType>(defaultExam);
  const subjects = getSubjectsForTrack(exam);
  const firstWeak = weakTopics[0];
  const [subject, setSubject] = useState<Subject>(
    firstWeak && subjects.includes(firstWeak.subject) ? firstWeak.subject : subjects[0]
  );
  const [topic, setTopic] = useState<string>(firstWeak?.topic || TOPICS_BY_SUBJECT[subject][0]);
  const [style, setStyle] = useState<'recap' | 'traps' | 'exam-night'>('recap');

  const [script, setScript] = useState<AudioScriptResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [playing, setPlaying] = useState(false);
  const [paused, setPaused] = useState(false);
  const [rate, setRate] = useState<number>(1.0);
  const [activeSegIdx, setActiveSegIdx] = useState<number>(-1);
  const [copied, setCopied] = useState(false);
  const cancelledRef = useRef(false);

  const stopSpeech = () => {
    cancelledRef.current = true;
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setPlaying(false);
    setPaused(false);
    setActiveSegIdx(-1);
  };

  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const handleGenerate = async () => {
    stopSpeech();
    setLoading(true);
    setError(null);
    setScript(null);
    try {
      const res = await fetch('/api/audio/script', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ exam, subject, topic, style }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to generate audio recap.');
      setScript(data as AudioScriptResponse);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate audio summary.');
    } finally {
      setLoading(false);
    }
  };

  const playFromSegment = (startIdx: number) => {
    if (!script || typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setError('Speech playback is not supported in this browser.');
      return;
    }
    window.speechSynthesis.cancel();
    cancelledRef.current = false;
    setPlaying(true);
    setPaused(false);

    const speakNext = (idx: number) => {
      if (cancelledRef.current || !script || idx >= script.segments.length) {
        setPlaying(false);
        setPaused(false);
        setActiveSegIdx(-1);
        return;
      }
      setActiveSegIdx(idx);
      const seg = script.segments[idx];
      const utterance = new SpeechSynthesisUtterance(`${seg.heading}. ${seg.text}`);
      utterance.rate = rate;
      utterance.lang = 'en-IN';
      utterance.onend = () => speakNext(idx + 1);
      utterance.onerror = () => {
        if (!cancelledRef.current) speakNext(idx + 1);
      };
      window.speechSynthesis.speak(utterance);
    };

    speakNext(startIdx);
  };

  const handleTogglePlay = () => {
    if (!script) return;
    if (playing && !paused) {
      window.speechSynthesis.pause();
      setPaused(true);
    } else if (playing && paused) {
      window.speechSynthesis.resume();
      setPaused(false);
    } else {
      playFromSegment(0);
    }
  };

  const handleCopy = async () => {
    if (!script) return;
    const text = `${script.title}\n\n${script.segments.map((s) => `${s.heading}\n${s.text}`).join('\n\n')}`;
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-4">
        <div className="space-y-1">
          <h2 className="text-base font-semibold text-[#0F172A] flex items-center gap-2">
            <Headphones className="w-4 h-4 text-[#1D4ED8]" />
            2-minute audio revision briefing
          </h2>
          <p className="text-xs text-[#64748B]">
            Generate a spoken, symbol-free recap of any chapter and listen hands-free via your browser’s speech engine.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <select
            value={exam}
            onChange={(e) => {
              const next = e.target.value as ExamType;
              setExam(next);
              const allowed = getSubjectsForTrack(next);
              if (!allowed.includes(subject)) {
                setSubject(allowed[0]);
                setTopic(TOPICS_BY_SUBJECT[allowed[0]][0]);
              }
            }}
            aria-label="Exam"
            className="h-10 px-3 text-xs font-medium bg-white border border-[#CBD5E1] rounded-lg text-[#0F172A]"
          >
            <option value="JEE">JEE</option>
            <option value="NEET">NEET</option>
            <option value="UPSC">UPSC</option>
          </select>

          <select
            value={subject}
            onChange={(e) => {
              const next = e.target.value as Subject;
              setSubject(next);
              setTopic(TOPICS_BY_SUBJECT[next][0]);
            }}
            aria-label="Subject"
            className="h-10 px-3 text-xs font-medium bg-white border border-[#CBD5E1] rounded-lg text-[#0F172A]"
          >
            {subjects.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>

          <select
            value={TOPICS_BY_SUBJECT[subject].includes(topic) ? topic : TOPICS_BY_SUBJECT[subject][0]}
            onChange={(e) => setTopic(e.target.value)}
            aria-label="Chapter"
            className="h-10 px-3 text-xs font-medium bg-white border border-[#CBD5E1] rounded-lg text-[#0F172A]"
          >
            {TOPICS_BY_SUBJECT[subject].map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>

          <select
            value={style}
            onChange={(e) => setStyle(e.target.value as 'recap' | 'traps' | 'exam-night')}
            aria-label="Episode style"
            className="h-10 px-3 text-xs font-medium bg-white border border-[#CBD5E1] rounded-lg text-[#0F172A]"
          >
            <option value="recap">Quick 2-min Recap</option>
            <option value="traps">Trap-Focused Review</option>
            <option value="exam-night">Exam Night Calm Recap</option>
          </select>
        </div>

        <button
          type="button"
          onClick={() => void handleGenerate()}
          disabled={loading}
          className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-60 rounded-lg transition-colors"
        >
          {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
          {loading ? 'Writing script...' : 'Generate audio recap'}
        </button>

        {error && (
          <div className="p-3 text-xs text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-lg flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}
      </div>

      {script && (
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#E2E8F0]">
            <div>
              <h3 className="text-base font-semibold text-[#0F172A]">{script.title}</h3>
              <p className="text-xs text-[#64748B] font-mono tabular-nums">
                ~{Math.round(script.estimatedSeconds / 60)} min spoken recap · {script.segments.length} segments
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleTogglePlay}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg"
              >
                {playing && !paused ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                {playing && !paused ? 'Pause' : paused ? 'Resume' : 'Listen'}
              </button>
              {playing && (
                <button
                  type="button"
                  onClick={stopSpeech}
                  className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-[#334155] border border-[#CBD5E1] hover:bg-[#F8FAFC] rounded-lg"
                >
                  <Square className="w-3 h-3" /> Stop
                </button>
              )}
              <select
                value={rate}
                onChange={(e) => setRate(Number(e.target.value))}
                aria-label="Playback speed"
                className="h-8 px-2 text-xs font-mono bg-white border border-[#CBD5E1] rounded-lg"
              >
                <option value={0.85}>0.85x</option>
                <option value={1}>1.0x</option>
                <option value={1.25}>1.25x</option>
                <option value={1.5}>1.5x</option>
              </select>
              <button
                type="button"
                onClick={() => void handleCopy()}
                className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-[#334155] border border-[#CBD5E1] hover:bg-[#F8FAFC] rounded-lg"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-[#15803D]" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
          </div>

          <div className="space-y-3">
            {script.segments.map((seg, idx) => {
              const isActive = idx === activeSegIdx;
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => playFromSegment(idx)}
                  className={`w-full text-left p-4 rounded-lg border transition-colors ${
                    isActive
                      ? 'bg-[#EFF6FF] border-[#93C5FD]'
                      : 'bg-[#F8FAFC]/60 border-[#E2E8F0] hover:bg-[#F8FAFC]'
                  }`}
                >
                  <p className={`text-xs font-semibold mb-1 ${isActive ? 'text-[#1D4ED8]' : 'text-[#0F172A]'}`}>
                    {idx + 1}. {seg.heading}
                  </p>
                  <p className="text-sm text-[#334155] leading-relaxed">{seg.text}</p>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
