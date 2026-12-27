import { useEffect, useRef, useState } from 'react';
import {
  Bell,
  BellOff,
  Check,
  Headphones,
  Pause,
  Play,
  RotateCcw,
  SkipForward,
  Timer,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { AMBIENT_SOUNDS, type AmbientSoundId } from '../lib/ambientAudio';
import {
  formatTimerClock,
  type FocusTimerController,
  type PomPhase,
  type PomPreset,
} from '../lib/useFocusTimer';

interface FocusTimerToolbarProps {
  timer: FocusTimerController;
  onQuickLogFocus: (hours: number, cycles: number) => Promise<void>;
}

const PHASE_LABELS: Record<PomPhase, string> = {
  focus: 'Focus',
  short_break: 'Short Break',
  long_break: 'Long Break',
};

const SOUND_BADGE: Record<AmbientSoundId, string> = {
  off: 'Off',
  rain: 'Rain',
  brown: 'Brown',
  white: 'White',
  library: 'Library',
};

export function FocusTimerToolbar({ timer, onQuickLogFocus }: FocusTimerToolbarProps) {
  const [open, setOpen] = useState(false);
  const [logging, setLogging] = useState(false);
  const [justLogged, setJustLogged] = useState(false);
  const wrapperRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [open]);

  const isBreak = timer.mode === 'pomodoro' && timer.phase !== 'focus';
  const accentText = isBreak ? 'text-[#15803D]' : 'text-[#1D4ED8]';
  const accentBg = isBreak ? 'bg-[#15803D]' : 'bg-[#1D4ED8]';
  const canLog = timer.unloggedFocusSeconds >= 60;

  const handleLogClick = async () => {
    if (!canLog || logging) return;
    setLogging(true);
    try {
      const hours = timer.consumeUnloggedHours();
      await onQuickLogFocus(hours, timer.todayCycles);
      setJustLogged(true);
      window.setTimeout(() => setJustLogged(false), 2000);
    } finally {
      setLogging(false);
    }
  };

  return (
    <div ref={wrapperRef} className="relative flex items-center gap-1">
      <div className="inline-flex items-center rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] hover:border-[#CBD5E1] transition-colors">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-label="Open Pomodoro focus timer and ambient sounds"
          className="inline-flex items-center gap-1.5 h-8 px-2.5 text-xs font-medium text-[#0F172A] rounded-l-lg hover:bg-[#F1F5F9] transition-colors whitespace-nowrap"
        >
          <Timer className={`w-3.5 h-3.5 shrink-0 ${timer.running ? accentText : 'text-[#64748B]'}`} />
          <span className={`font-mono font-semibold tabular-nums ${timer.running ? accentText : 'text-[#0F172A]'}`}>
            {formatTimerClock(timer.seconds, timer.mode === 'stopwatch')}
          </span>
          {timer.isAmbientAudible && (
            <Volume2 className="w-3 h-3 text-[#64748B] shrink-0" aria-hidden="true" />
          )}
        </button>
        <button
          type="button"
          onClick={timer.toggleRunning}
          aria-label={timer.running ? 'Pause focus timer' : 'Start focus timer'}
          className="inline-flex items-center justify-center w-7 h-8 border-l border-[#E2E8F0] rounded-r-lg text-[#475569] hover:text-[#0F172A] hover:bg-[#F1F5F9] transition-colors"
        >
          {timer.running ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
        </button>
      </div>

      {open && (
        <div
          role="dialog"
          aria-label="Focus timer and ambient sound controls"
          className="absolute right-0 top-10 z-50 w-[320px] max-w-[92vw] bg-white border border-[#E2E8F0] rounded-xl shadow-lg p-4 space-y-4"
        >
          {/* Header & phase switcher */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Timer className="w-4 h-4 text-[#1D4ED8]" />
                <span className="text-sm font-semibold text-[#0F172A]">Focus Timer</span>
              </div>
              <span className="font-mono text-[11px] text-[#64748B] tabular-nums">
                {timer.todayCycles} done · {timer.todayFocusMinutes}m today
              </span>
            </div>

            <div className="grid grid-cols-3 gap-1 p-0.5 bg-[#F1F5F9] rounded-lg text-[11px] font-semibold">
              {(['focus', 'short_break', 'long_break'] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => timer.selectPhase(p)}
                  className={`py-1.5 rounded-md transition-colors whitespace-nowrap ${
                    timer.mode === 'pomodoro' && timer.phase === p
                      ? 'bg-white text-[#0F172A] shadow-xs'
                      : 'text-[#64748B] hover:text-[#0F172A]'
                  }`}
                >
                  {p === 'focus' ? 'Focus' : p === 'short_break' ? 'Short' : 'Long'}
                </button>
              ))}
            </div>
          </div>

          {/* Clock display & progress */}
          <div className="py-3 text-center space-y-2.5 border-y border-[#F1F5F9]">
            <p className="text-[11px] font-medium uppercase tracking-wider text-[#64748B]">
              {timer.mode === 'stopwatch' ? 'Stopwatch' : PHASE_LABELS[timer.phase]} ·{' '}
              {timer.preset}
            </p>
            <p className="font-mono text-4xl font-semibold tracking-tight text-[#0F172A] tabular-nums">
              {formatTimerClock(timer.seconds, timer.mode === 'stopwatch')}
            </p>
            {timer.mode === 'pomodoro' && (
              <div className="w-full h-1.5 bg-[#F1F5F9] rounded-full overflow-hidden">
                <div
                  className={`h-full transition-all duration-500 ${accentBg}`}
                  style={{ width: `${timer.progressPct}%` }}
                />
              </div>
            )}
          </div>

          {/* Transport controls & presets */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={timer.toggleRunning}
                className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white rounded-lg transition-colors ${
                  isBreak
                    ? 'bg-[#15803D] hover:bg-[#166534]'
                    : 'bg-[#1D4ED8] hover:bg-[#1E40AF]'
                }`}
              >
                {timer.running ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                {timer.running ? 'Pause' : 'Start'}
              </button>
              <button
                type="button"
                onClick={timer.resetTimer}
                aria-label="Reset timer"
                className="inline-flex items-center justify-center w-8 h-8 text-[#475569] bg-[#F1F5F9] hover:bg-[#E2E8F0] rounded-lg transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
              {timer.mode === 'pomodoro' && (
                <button
                  type="button"
                  onClick={timer.skipPhase}
                  aria-label="Skip to next phase"
                  className="inline-flex items-center justify-center w-8 h-8 text-[#475569] bg-[#F1F5F9] hover:bg-[#E2E8F0] rounded-lg transition-colors"
                >
                  <SkipForward className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center justify-center gap-1.5">
              {(['25/5', '50/10', '90/20'] as PomPreset[]).map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => timer.selectPreset(preset)}
                  className={`px-2.5 py-1 text-[11px] font-mono rounded-md border transition-colors ${
                    timer.mode === 'pomodoro' && timer.preset === preset
                      ? 'border-[#1D4ED8] bg-[#EFF6FF] text-[#1D4ED8] font-semibold'
                      : 'border-[#E2E8F0] text-[#475569] hover:bg-[#F8FAFC]'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          {/* Ambient Sound Mixer */}
          <div className="pt-3 border-t border-[#F1F5F9] space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F172A]">
                <Headphones className="w-3.5 h-3.5 text-[#64748B]" />
                Ambient Sound
              </span>
              <span className="text-[11px] text-[#64748B]">
                {SOUND_BADGE[timer.sound]}
                {timer.isAmbientAudible ? ' · On' : ''}
              </span>
            </div>

            <div className="grid grid-cols-5 gap-1">
              {AMBIENT_SOUNDS.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  title={s.description}
                  onClick={() => timer.setSound(s.id)}
                  className={`py-1.5 text-[11px] font-medium rounded-md border transition-colors ${
                    timer.sound === s.id
                      ? 'border-[#1D4ED8] bg-[#EFF6FF] text-[#1D4ED8] font-semibold'
                      : 'border-[#E2E8F0] text-[#475569] hover:bg-[#F8FAFC]'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2.5">
              {timer.volume === 0 || timer.sound === 'off' ? (
                <VolumeX className="w-3.5 h-3.5 text-[#94A3B8] shrink-0" />
              ) : (
                <Volume2 className="w-3.5 h-3.5 text-[#475569] shrink-0" />
              )}
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(timer.volume * 100)}
                onChange={(e) => timer.setVolume(Number(e.target.value) / 100)}
                aria-label="Ambient sound volume"
                className="flex-1 h-1.5 accent-[#1D4ED8] cursor-pointer"
              />
              <span className="font-mono text-[11px] text-[#64748B] w-8 text-right tabular-nums">
                {Math.round(timer.volume * 100)}%
              </span>
            </div>

            <div className="flex items-center justify-between gap-2 pt-0.5 text-[11px] text-[#475569]">
              <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={timer.syncWithTimer}
                  onChange={(e) => timer.setSyncWithTimer(e.target.checked)}
                  className="accent-[#1D4ED8] rounded"
                />
                Play only when running
              </label>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => void timer.toggleNotifications()}
                  className={`inline-flex items-center gap-1 text-[11px] font-medium ${
                    timer.notificationsEnabled ? 'text-[#1D4ED8]' : 'text-[#475569] hover:text-[#0F172A]'
                  }`}
                  title="Send browser notification when a phase finishes"
                >
                  {timer.notificationsEnabled ? 'Alerts on' : 'Alerts'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const next = !timer.chimeEnabled;
                    timer.setChimeEnabled(next);
                    if (next) timer.testChime();
                  }}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[#475569] hover:text-[#0F172A]"
                  title="Toggle completion bell chime"
                >
                  {timer.chimeEnabled ? (
                    <Bell className="w-3.5 h-3.5 text-[#1D4ED8]" />
                  ) : (
                    <BellOff className="w-3.5 h-3.5 text-[#94A3B8]" />
                  )}
                  Chime
                </button>
              </div>
            </div>
          </div>

          {/* Quick Log Action */}
          <div className="pt-2 border-t border-[#F1F5F9] flex items-center justify-between gap-2">
            <span className="text-[11px] text-[#64748B] tabular-nums">
              {canLog
                ? `${Math.floor(timer.unloggedFocusSeconds / 60)}m ready to log`
                : 'Log after 1m of focus'}
            </span>
            <button
              type="button"
              disabled={!canLog || logging}
              onClick={() => void handleLogClick()}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-[#0F172A] border border-[#CBD5E1] hover:bg-[#F8FAFC] disabled:opacity-40 rounded-md transition-colors whitespace-nowrap"
            >
              {justLogged ? (
                <>
                  <Check className="w-3 h-3 text-[#15803D]" />
                  Logged
                </>
              ) : logging ? (
                'Saving...'
              ) : (
                'Log session'
              )}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
