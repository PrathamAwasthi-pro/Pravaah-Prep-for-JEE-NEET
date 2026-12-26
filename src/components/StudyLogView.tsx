import { useEffect, useMemo, useRef, useState } from 'react';
import { Pause, Play, RotateCcw, Trash2 } from 'lucide-react';
import {
  formatShortDate,
  getSubjectsForTrack,
  SUBJECTS_BY_EXAM,
  TOPICS_BY_SUBJECT,
  toLocalDateKey,
  type ExamType,
  type Subject,
} from '../lib/curriculum';
import type { StudyLog, UserProfile } from '../lib/types';

interface StudyLogViewProps {
  profile: UserProfile;
  logs: StudyLog[];
  onCreateLog: (input: {
    date: string;
    exam: ExamType;
    subject: Subject;
    topic: string;
    hours: number;
    notes: string;
  }) => Promise<void>;
  onDeleteLog: (logId: string) => Promise<void>;
}

export function StudyLogView({ profile, logs, onCreateLog, onDeleteLog }: StudyLogViewProps) {
  const today = toLocalDateKey();
  const [date, setDate] = useState(today);
  const [exam, setExam] = useState<ExamType>(profile.examTrack === 'NEET' ? 'NEET' : 'JEE');
  const [subject, setSubject] = useState<Subject>('Physics');
  const [topic, setTopic] = useState<string>(TOPICS_BY_SUBJECT.Physics[0]);
  const [hours, setHours] = useState('1.5');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [subjectFilter, setSubjectFilter] = useState<'All' | Subject>('All');

  // Focus stopwatch
  const [timerRunning, setTimerRunning] = useState(false);
  const [timerSeconds, setTimerSeconds] = useState(0);
  const intervalRef = useRef<number | null>(null);

  useEffect(() => {
    if (timerRunning) {
      intervalRef.current = window.setInterval(() => {
        setTimerSeconds((prev) => prev + 1);
      }, 1000);
    } else if (intervalRef.current) {
      window.clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    return () => {
      if (intervalRef.current) window.clearInterval(intervalRef.current);
    };
  }, [timerRunning]);

  const formattedTimer = useMemo(() => {
    const h = Math.floor(timerSeconds / 3600);
    const m = Math.floor((timerSeconds % 3600) / 60);
    const s = timerSeconds % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }, [timerSeconds]);

  const applyTimerToForm = () => {
    setTimerRunning(false);
    const hrs = Math.max(0.1, Number((timerSeconds / 3600).toFixed(2)));
    setHours(String(hrs));
    setDate(today);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericHours = Number(hours);
    if (!Number.isFinite(numericHours) || numericHours < 0.1 || numericHours > 16) {
      setError('Enter study hours between 0.1 and 16.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onCreateLog({
        date,
        exam,
        subject,
        topic,
        hours: numericHours,
        notes: notes.trim(),
      });
      setNotes('');
      setTimerSeconds(0);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save study log.');
    } finally {
      setSaving(false);
    }
  };

  const subjects = getSubjectsForTrack(profile.examTrack);
  const filteredLogs = useMemo(
    () => (subjectFilter === 'All' ? logs : logs.filter((l) => l.subject === subjectFilter)),
    [logs, subjectFilter]
  );
  const totalLoggedHours = useMemo(
    () => Number(filteredLogs.reduce((sum, l) => sum + l.hours, 0).toFixed(1)),
    [filteredLogs]
  );
  const todayHours = useMemo(
    () => Number(logs.filter((l) => l.date === today).reduce((sum, l) => sum + l.hours, 0).toFixed(1)),
    [logs, today]
  );

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Manual Log Form */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-7 bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-4"
        >
          <div>
            <h2 className="text-base font-semibold text-[#0F172A]">Log study hours</h2>
            <p className="text-xs text-[#64748B]">
              Today logged: <span className="font-mono font-semibold text-[#0F172A] tabular-nums">{todayHours}h</span> of{' '}
              <span className="font-mono tabular-nums">{profile.dailyTargetHours}h</span> target
            </p>
          </div>

          {error && (
            <p className="text-xs text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] px-3 py-2 rounded-lg">
              {error}
            </p>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <label className="space-y-1">
              <span className="block text-xs font-medium text-[#475569]">Date</span>
              <input
                type="date"
                value={date}
                max={today}
                onChange={(e) => setDate(e.target.value)}
                className="w-full h-10 px-3 text-sm bg-white border border-[#CBD5E1] rounded-lg text-[#0F172A]"
              />
            </label>

            <label className="space-y-1">
              <span className="block text-xs font-medium text-[#475569]">Hours</span>
              <input
                type="number"
                step="0.1"
                min="0.1"
                max="16"
                value={hours}
                onChange={(e) => setHours(e.target.value)}
                className="w-full h-10 px-3 text-sm font-mono bg-white border border-[#CBD5E1] rounded-lg text-[#0F172A] tabular-nums"
              />
            </label>

            <label className="space-y-1">
              <span className="block text-xs font-medium text-[#475569]">Exam</span>
              <select
                value={exam}
                onChange={(e) => {
                  const next = e.target.value as ExamType;
                  setExam(next);
                  if (!SUBJECTS_BY_EXAM[next].includes(subject)) {
                    const s = SUBJECTS_BY_EXAM[next][0];
                    setSubject(s);
                    setTopic(TOPICS_BY_SUBJECT[s][0]);
                  }
                }}
                className="w-full h-10 px-3 text-sm bg-white border border-[#CBD5E1] rounded-lg text-[#0F172A]"
              >
                <option value="JEE">JEE</option>
                <option value="NEET">NEET</option>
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

            <label className="sm:col-span-2 space-y-1">
              <span className="block text-xs font-medium text-[#475569]">Topic</span>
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

            <label className="sm:col-span-2 space-y-1">
              <span className="block text-xs font-medium text-[#475569]">Session notes (optional)</span>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                maxLength={400}
                placeholder="e.g., Completed NCERT exercises and reviewed wrong mock questions"
                className="w-full h-10 px-3 text-sm bg-white border border-[#CBD5E1] rounded-lg text-[#0F172A]"
              />
            </label>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-60 rounded-lg transition-colors"
            >
              {saving ? 'Saving...' : 'Save study log'}
            </button>
          </div>
        </form>

        {/* Live Focus Stopwatch */}
        <div className="lg:col-span-5 bg-white border border-[#E2E8F0] rounded-xl p-6 flex flex-col justify-between gap-6">
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-[#0F172A]">Focus stopwatch</h2>
            <p className="text-xs text-[#64748B]">Track an active study block and send elapsed hours straight to the log form.</p>
          </div>

          <div className="py-6 text-center border-y border-[#F1F5F9]">
            <p className="font-mono text-4xl sm:text-5xl font-semibold tracking-tight text-[#0F172A] tabular-nums">
              {formattedTimer}
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => setTimerRunning((r) => !r)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              {timerRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              {timerRunning ? 'Pause' : 'Start'}
            </button>
            <button
              type="button"
              onClick={() => {
                setTimerRunning(false);
                setTimerSeconds(0);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#475569] bg-[#F1F5F9] hover:bg-[#E2E8F0] rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset
            </button>
            <button
              type="button"
              disabled={timerSeconds < 60}
              onClick={applyTimerToForm}
              className="px-3.5 py-2 text-xs font-semibold text-[#0F172A] border border-[#CBD5E1] hover:bg-[#F8FAFC] disabled:opacity-40 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              Use in form
            </button>
          </div>
        </div>
      </div>

      {/* History Table */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[#0F172A]">Study history</h2>
            <p className="text-xs text-[#64748B] tabular-nums">
              {filteredLogs.length} entries · Total: <span className="font-mono font-semibold text-[#0F172A]">{totalLoggedHours}h</span>
            </p>
          </div>
          <select
            value={subjectFilter}
            onChange={(e) => setSubjectFilter(e.target.value as 'All' | Subject)}
            aria-label="Filter logs by subject"
            className="h-9 px-3 text-xs font-medium bg-white border border-[#CBD5E1] rounded-lg text-[#0F172A]"
          >
            <option value="All">All subjects</option>
            {subjects.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[#E2E8F0] text-left text-xs font-medium text-[#64748B] bg-[#F8FAFC]">
                <th className="px-5 py-3">Date</th>
                <th className="px-4 py-3">Subject & Topic</th>
                <th className="px-4 py-3">Notes</th>
                <th className="px-4 py-3 text-right">Hours</th>
                <th className="px-5 py-3 text-right">Remove</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9]">
              {filteredLogs.map((log) => (
                <tr key={log.id} className="hover:bg-[#F8FAFC] transition-colors">
                  <td className="px-5 py-3 text-xs font-mono text-[#475569] whitespace-nowrap tabular-nums">
                    {log.date === today ? 'Today' : formatShortDate(log.date)}
                  </td>
                  <td className="px-4 py-3">
                    <p className="text-sm font-medium text-[#0F172A]">{log.topic}</p>
                    <p className="text-xs text-[#64748B]">
                      {log.exam} · {log.subject}
                    </p>
                  </td>
                  <td className="px-4 py-3 text-xs text-[#475569] max-w-xs truncate">{log.notes || '—'}</td>
                  <td className="px-4 py-3 text-right font-mono font-semibold text-[#0F172A] whitespace-nowrap tabular-nums">
                    {log.hours.toFixed(1)}h
                  </td>
                  <td className="px-5 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => onDeleteLog(log.id)}
                      aria-label={`Delete log for ${log.topic}`}
                      className="text-[#64748B] hover:text-[#B91C1C] p-1"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
              {filteredLogs.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-5 py-10 text-center text-xs text-[#64748B]">
                    No study hours logged yet. Add your first session above to start tracking daily progress.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
