import { useEffect, useRef, useState } from 'react';
import { Loader2, Mic, MicOff, Send, Volume2, VolumeX } from 'lucide-react';
import { getDefaultExamForTrack, SUBJECTS_BY_EXAM, type ExamTrack, type ExamType } from '../lib/curriculum';

interface VivaTurn {
  role: 'interviewer' | 'candidate';
  text: string;
  feedback?: {
    clarity: number;
    depth: number;
    balance: number;
    tip: string;
    modelPoint: string;
  } | null;
}

interface SpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((e: { results: ArrayLike<{ 0: { transcript: string } }> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export function VoiceVivaView({ examTrack }: { examTrack: ExamTrack }) {
  const defaultExam = getDefaultExamForTrack(examTrack);
  const [exam, setExam] = useState<ExamType>(defaultExam);
  const [subject, setSubject] = useState<string>(SUBJECTS_BY_EXAM[defaultExam][0]);
  const [profileNote, setProfileNote] = useState('');
  const [started, setStarted] = useState(false);
  const [turns, setTurns] = useState<VivaTurn[]>([]);
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const [speakEnabled, setSpeakEnabled] = useState(true);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);

  const speakText = (text: string) => {
    if (!speakEnabled || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.rate = 0.98;
    window.speechSynthesis.speak(utter);
  };

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const callVivaTurn = async (history: VivaTurn[], candidateAnswer?: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/viva/turn', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          exam,
          subject,
          profileNote: profileNote.trim() || undefined,
          history: history.map((h) => ({ role: h.role, text: h.text })),
          candidateAnswer,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not continue interview.');
      const nextTurns = [...history];
      if (candidateAnswer) {
        nextTurns.push({
          role: 'candidate',
          text: candidateAnswer,
          feedback: data.feedback ?? null,
        });
      }
      if (data.nextQuestion) {
        nextTurns.push({ role: 'interviewer', text: data.nextQuestion });
        speakText(data.nextQuestion);
      }
      setTurns(nextTurns);
      setStarted(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach viva examiner.');
    } finally {
      setLoading(false);
    }
  };

  const toggleMic = () => {
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const SR = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SR) {
      setError('Voice recognition is not supported in this browser — type your response instead.');
      return;
    }
    const rec = new SR();
    rec.continuous = false;
    rec.interimResults = true;
    rec.lang = 'en-IN';
    rec.onresult = (e) => {
      let text = '';
      for (let i = 0; i < e.results.length; i++) {
        text += e.results[i][0].transcript;
      }
      setDraft(text);
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    recognitionRef.current = rec;
    setError(null);
    setListening(true);
    rec.start();
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.trim() || loading) return;
    recognitionRef.current?.stop();
    setListening(false);
    const reply = draft.trim();
    setDraft('');
    await callVivaTurn(turns, reply);
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-semibold text-[#0F172A]">
              Voice Viva & Mock Interview Panel
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              Speak or type your answers for UPSC Personality Test (DAF follow-ups) or JEE/NEET oral concept checks.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setSpeakEnabled((s) => !s)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#475569] border border-[#E2E8F0] rounded-lg hover:bg-[#F8FAFC]"
          >
            {speakEnabled ? <Volume2 className="w-3.5 h-3.5 text-[#1D4ED8]" /> : <VolumeX className="w-3.5 h-3.5" />}
            Read aloud
          </button>
        </div>

        <div className="grid gap-3 sm:grid-cols-[120px_180px_1fr_auto]">
          <select
            value={exam}
            onChange={(e) => {
              const next = e.target.value as ExamType;
              setExam(next);
              setSubject(SUBJECTS_BY_EXAM[next][0]);
            }}
            className="h-10 rounded-lg border border-[#CBD5E1] px-3 text-sm text-[#0F172A] bg-white"
          >
            <option value="UPSC">UPSC PT</option>
            <option value="JEE">JEE Viva</option>
            <option value="NEET">NEET Viva</option>
          </select>
          <select
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            className="h-10 rounded-lg border border-[#CBD5E1] px-3 text-sm text-[#0F172A] bg-white"
          >
            {SUBJECTS_BY_EXAM[exam].map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
          <input
            type="text"
            value={profileNote}
            onChange={(e) => setProfileNote(e.target.value)}
            placeholder={
              exam === 'UPSC'
                ? 'Optional DAF context (home state, degree, hobby, optional subject)...'
                : 'Optional focus chapter (e.g., Rotational Motion, Electrochemistry)...'
            }
            className="h-10 rounded-lg border border-[#CBD5E1] px-3 text-sm text-[#0F172A]"
          />
          <button
            type="button"
            disabled={loading}
            onClick={() => {
              setTurns([]);
              void callVivaTurn([]);
            }}
            className="h-10 px-4 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-60 rounded-lg whitespace-nowrap"
          >
            {started ? 'Restart panel' : 'Start session'}
          </button>
        </div>
      </div>

      {error && (
        <p className="text-xs text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3 py-2">
          {error}
        </p>
      )}

      {started && (
        <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden flex flex-col">
          <div className="p-5 space-y-4 max-h-[55vh] overflow-y-auto">
            {turns.map((turn, idx) => (
              <div key={idx} className="space-y-2">
                <div
                  className={`rounded-xl px-4 py-3 text-sm leading-relaxed max-w-2xl ${
                    turn.role === 'interviewer'
                      ? 'bg-[#F8FAFC] border border-[#E2E8F0] text-[#0F172A]'
                      : 'bg-[#EFF6FF] border border-[#BFDBFE] text-[#0F172A] ml-auto'
                  }`}
                >
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B] mb-1">
                    {turn.role === 'interviewer' ? 'Panel / Examiner' : 'Your response'}
                  </p>
                  {turn.text}
                </div>
                {turn.feedback && (
                  <div className="ml-auto max-w-2xl rounded-lg border border-[#E2E8F0] bg-white p-3 text-xs space-y-1.5">
                    <div className="flex flex-wrap items-center gap-3 font-mono tabular-nums text-[#0F172A]">
                      <span>Clarity: <strong>{turn.feedback.clarity}/10</strong></span>
                      <span>Depth: <strong>{turn.feedback.depth}/10</strong></span>
                      <span>Balance: <strong>{turn.feedback.balance}/10</strong></span>
                    </div>
                    <p className="text-[#475569]"><strong className="text-[#0F172A]">Tip:</strong> {turn.feedback.tip}</p>
                    <p className="text-[#1D4ED8]"><strong>Strong framing:</strong> {turn.feedback.modelPoint}</p>
                  </div>
                )}
              </div>
            ))}
            {loading && (
              <div className="inline-flex items-center gap-2 text-xs text-[#64748B]">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Examiner is evaluating and preparing follow-up...
              </div>
            )}
          </div>

          <form onSubmit={handleSend} className="p-4 border-t border-[#E2E8F0] flex items-center gap-2 bg-[#F8FAFC]">
            <button
              type="button"
              onClick={toggleMic}
              aria-label={listening ? 'Stop microphone' : 'Speak answer'}
              className={`h-10 w-10 rounded-lg inline-flex items-center justify-center shrink-0 transition-colors ${
                listening
                  ? 'bg-[#B91C1C] text-white'
                  : 'bg-white border border-[#CBD5E1] text-[#334155] hover:bg-[#F1F5F9]'
              }`}
            >
              {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </button>
            <input
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={listening ? 'Listening... speak clearly' : 'Type or dictate your spoken answer...'}
              className="flex-1 h-10 rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A]"
            />
            <button
              type="submit"
              disabled={!draft.trim() || loading}
              className="h-10 px-4 inline-flex items-center gap-1.5 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-50 rounded-lg shrink-0"
            >
              <Send className="w-3.5 h-3.5" />
              Reply
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
