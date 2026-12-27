import { useMemo, useState } from 'react';
import { Bell, BellOff, Headphones, Pause, Play, RotateCcw, SkipForward, Trash2, Volume2, VolumeX } from 'lucide-react';
import { AMBIENT_SOUNDS } from '../lib/ambientAudio';
import {
  formatShortDate,
  getDefaultExamForTrack,
  getSubjectsForTrack,
  SUBJECTS_BY_EXAM,
  TOPICS_BY_SUBJECT,
  toLocalDateKey,
  type ExamType,
  type Subject,
} from '../lib/curriculum';
import { formatTimerClock, type FocusTimerController, type PomPreset } from '../lib/useFocusTimer';
import type { StudyLog, UserProfile } from '../lib/types';

interface StudyLogViewProps {
  profile: UserProfile;
  logs: StudyLog[];
  focusTimer: FocusTimerController;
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

export function StudyLogView({ profile, logs, focusTimer, onCreateLog, onDeleteLog }: StudyLogViewProps) {
  const today = toLocalDateKey();
  const defaultExam = getDefaultExamForTrack(profile.examTrack);
  const defaultSubject = SUBJECTS_BY_EXAM[defaultExam][0];
  const [date, setDate] = useState(today);
  const [exam, setExam] = useState<ExamType>(defaultExam);
  const [subject, setSubject] = useState<Subject>(defaultSubject);
  const [topic, setTopic] = useState<string>(TOPICS_BY_SUBJECT[defaultSubject][0]);
  const [hours, setHours] = useState('1.5');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [subjectFilter, setSubjectFilter] = useState<'All' | Subject>('All');

  const formattedTimer = useMemo(
    () => formatTimerClock(focusTimer.seconds, focusTimer.mode === 'stopwatch'),
    [focusTimer.seconds, focusTimer.mode]
  );

  const applyTimerToForm = () => {
    focusTimer.setRunning(false);
    const hrs = focusTimer.consumeUnloggedHours();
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

        {/* Live Focus Stopwatch & Pomodoro */}
        <div className="lg:col-span-5 bg-white border border-[#E2E8F0] rounded-xl p-6 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-[#0F172A]">Focus timer</h2>
              <div className="flex items-center gap-1 p-0.5 bg-[#F1F5F9] rounded-md text-[11px] font-semibold">
                <button
                  type="button"
                  onClick={() => focusTimer.switchMode('stopwatch')}
                  className={`px-2.5 py-1 rounded ${
                    focusTimer.mode === 'stopwatch' ? 'bg-white text-[#0F172A] shadow-xs' : 'text-[#475569]'
                  }`}
                >
                  Stopwatch
                </button>
                <button
                  type="button"
                  onClick={() => focusTimer.switchMode('pomodoro')}
                  className={`px-2.5 py-1 rounded ${
                    focusTimer.mode === 'pomodoro' ? 'bg-white text-[#0F172A] shadow-xs' : 'text-[#475569]'
                  }`}
                >
                  Pomodoro
                </button>
              </div>
            </div>

            {focusTimer.mode === 'pomodoro' ? (
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#64748B]">
                <div className="flex items-center gap-1.5">
                  {(['25/5', '50/10', '90/20'] as PomPreset[]).map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => focusTimer.selectPreset(preset)}
                      className={`px-2 py-0.5 rounded border font-mono ${
                        focusTimer.preset === preset
                          ? 'border-[#1D4ED8] bg-[#EFF6FF] text-[#1D4ED8] font-semibold'
                          : 'border-[#E2E8F0] text-[#475569]'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
                <span className="font-mono tabular-nums">
                  {focusTimer.phase === 'focus'
                    ? 'Focus'
                    : focusTimer.phase === 'short_break'
                    ? 'Short Break'
                    : 'Long Break'}{' '}
                  · {focusTimer.todayCycles} done
                </span>
              </div>
            ) : (
              <p className="text-xs text-[#64748B]">
                Synced with the top toolbar timer — keeps running as you switch study views.
              </p>
            )}
          </div>

          <div className="py-5 text-center border-y border-[#F1F5F9] space-y-2.5">
            <p className="font-mono text-4xl sm:text-5xl font-semibold tracking-tight text-[#0F172A] tabular-nums">
              {formattedTimer}
            </p>
            {focusTimer.mode === 'pomodoro' && (
              <div className="w-full h-1.5 bg-[#F1F5F9] rounded-full overflow-hidden">
                <div
                  className={`h-full transition-all duration-500 ${
                    focusTimer.phase === 'focus' ? 'bg-[#1D4ED8]' : 'bg-[#15803D]'
                  }`}
                  style={{ width: `${focusTimer.progressPct}%` }}
                />
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={focusTimer.toggleRunning}
              className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                focusTimer.mode === 'pomodoro' && focusTimer.phase !== 'focus'
                  ? 'bg-[#15803D] hover:bg-[#166534]'
                  : 'bg-[#1D4ED8] hover:bg-[#1E40AF]'
              }`}
            >
              {focusTimer.running ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              {focusTimer.running ? 'Pause' : 'Start'}
            </button>
            <button
              type="button"
              onClick={focusTimer.resetTimer}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#475569] bg-[#F1F5F9] hover:bg-[#E2E8F0] rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset
            </button>
            {focusTimer.mode === 'pomodoro' && (
              <button
                type="button"
                onClick={focusTimer.skipPhase}
                aria-label="Skip phase"
                className="inline-flex items-center justify-center w-8 h-8 text-[#475569] bg-[#F1F5F9] hover:bg-[#E2E8F0] rounded-lg transition-colors shrink-0"
              >
                <SkipForward className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              disabled={focusTimer.unloggedFocusSeconds < 60}
              onClick={applyTimerToForm}
              className="px-3 py-2 text-xs font-semibold text-[#0F172A] border border-[#CBD5E1] hover:bg-[#F8FAFC] disabled:opacity-40 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              Use in form
            </button>
          </div>

          {/* Ambient Sound Controls */}
          <div className="pt-3 border-t border-[#F1F5F9] space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#0F172A]">
                <Headphones className="w-3.5 h-3.5 text-[#64748B]" />
                Ambient sound
              </span>
              <button
                type="button"
                onClick={() => {
                  const next = !focusTimer.chimeEnabled;
                  focusTimer.setChimeEnabled(next);
                  if (next) focusTimer.testChime();
                }}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-[#475569] hover:text-[#0F172A]"
              >
                {focusTimer.chimeEnabled ? (
                  <Bell className="w-3 h-3 text-[#1D4ED8]" />
                ) : (
                  <BellOff className="w-3 h-3 text-[#94A3B8]" />
                )}
                Chime
              </button>
            </div>
            <div className="grid grid-cols-5 gap-1">
              {AMBIENT_SOUNDS.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => focusTimer.setSound(s.id)}
                  className={`py-1 text-[11px] font-medium rounded border transition-colors ${
                    focusTimer.sound === s.id
                      ? 'border-[#1D4ED8] bg-[#EFF6FF] text-[#1D4ED8] font-semibold'
                      : 'border-[#E2E8F0] text-[#475569] hover:bg-[#F8FAFC]'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2">
              {focusTimer.volume === 0 || focusTimer.sound === 'off' ? (
                <VolumeX className="w-3.5 h-3.5 text-[#94A3B8] shrink-0" />
              ) : (
                <Volume2 className="w-3.5 h-3.5 text-[#475569] shrink-0" />
              )}
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(focusTimer.volume * 100)}
                onChange={(e) => focusTimer.setVolume(Number(e.target.value) / 100)}
                aria-label="Ambient sound volume"
                className="flex-1 h-1.5 accent-[#1D4ED8] cursor-pointer"
              />
              <span className="font-mono text-[11px] text-[#64748B] w-8 text-right tabular-nums">
                {Math.round(focusTimer.volume * 100)}%
              </span>
            </div>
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
