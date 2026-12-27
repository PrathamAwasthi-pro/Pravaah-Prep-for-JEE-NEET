import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ambientAudio, type AmbientSoundId } from './ambientAudio';
import { toLocalDateKey } from './curriculum';

export type TimerMode = 'pomodoro' | 'stopwatch';
export type PomPreset = '25/5' | '50/10' | '90/20';
export type PomPhase = 'focus' | 'short_break' | 'long_break';

export const POM_PRESETS: Record<PomPreset, { focus: number; shortBreak: number; longBreak: number }> = {
  '25/5': { focus: 25 * 60, shortBreak: 5 * 60, longBreak: 15 * 60 },
  '50/10': { focus: 50 * 60, shortBreak: 10 * 60, longBreak: 20 * 60 },
  '90/20': { focus: 90 * 60, shortBreak: 20 * 60, longBreak: 30 * 60 },
};

const STORAGE_KEY_STATS = 'pravaah_focus_stats_v1';
const STORAGE_KEY_AUDIO = 'pravaah_focus_audio_v1';

interface FocusStatsStorage {
  date: string;
  cycles: number;
  focusSeconds: number;
}

interface FocusAudioStorage {
  sound: AmbientSoundId;
  volume: number;
  chimeEnabled: boolean;
  syncWithTimer: boolean;
  notificationsEnabled?: boolean;
}

function loadTodayStats(): FocusStatsStorage {
  const today = toLocalDateKey();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY_STATS);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<FocusStatsStorage>;
      if (parsed.date === today) {
        return {
          date: today,
          cycles: Number(parsed.cycles) || 0,
          focusSeconds: Number(parsed.focusSeconds) || 0,
        };
      }
    }
  } catch {
    // Ignore storage failures
  }
  return { date: today, cycles: 0, focusSeconds: 0 };
}

function loadAudioPrefs(): FocusAudioStorage {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY_AUDIO);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<FocusAudioStorage>;
      const validSounds: AmbientSoundId[] = ['off', 'rain', 'brown', 'white', 'library'];
      const sound = validSounds.includes(parsed.sound as AmbientSoundId)
        ? (parsed.sound as AmbientSoundId)
        : 'off';
      return {
        sound,
        volume: typeof parsed.volume === 'number' ? Math.max(0, Math.min(1, parsed.volume)) : 0.45,
        chimeEnabled: parsed.chimeEnabled !== false,
        syncWithTimer: parsed.syncWithTimer !== false,
        notificationsEnabled: parsed.notificationsEnabled === true,
      };
    }
  } catch {
    // Ignore storage failures
  }
  return { sound: 'off', volume: 0.45, chimeEnabled: true, syncWithTimer: true, notificationsEnabled: false };
}

export function formatTimerClock(totalSeconds: number, showHours = false): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  if (showHours || h > 0) {
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function useFocusTimer(onPhaseComplete?: (completed: PomPhase, next: PomPhase) => void) {
  const initialStats = useMemo(() => loadTodayStats(), []);
  const initialAudio = useMemo(() => loadAudioPrefs(), []);

  const [mode, setMode] = useState<TimerMode>('pomodoro');
  const [preset, setPreset] = useState<PomPreset>('25/5');
  const [phase, setPhase] = useState<PomPhase>('focus');
  const [seconds, setSeconds] = useState<number>(POM_PRESETS['25/5'].focus);
  const [running, setRunning] = useState<boolean>(false);

  const [todayCycles, setTodayCycles] = useState<number>(initialStats.cycles);
  const [todayFocusSeconds, setTodayFocusSeconds] = useState<number>(initialStats.focusSeconds);
  const [unloggedFocusSeconds, setUnloggedFocusSeconds] = useState<number>(0);

  const [sound, setSoundState] = useState<AmbientSoundId>(initialAudio.sound);
  const [volume, setVolumeState] = useState<number>(initialAudio.volume);
  const [chimeEnabled, setChimeEnabled] = useState<boolean>(initialAudio.chimeEnabled);
  const [syncWithTimer, setSyncWithTimer] = useState<boolean>(initialAudio.syncWithTimer);
  const [notificationsEnabled, setNotificationsEnabled] = useState<boolean>(
    Boolean(initialAudio.notificationsEnabled)
  );
  const [audioPreviewActive, setAudioPreviewActive] = useState<boolean>(false);

  const baseTitleRef = useRef<string>(typeof document !== 'undefined' ? document.title : 'Pravaah Prep');
  const onPhaseCompleteRef = useRef(onPhaseComplete);
  onPhaseCompleteRef.current = onPhaseComplete;

  const phaseDuration = useMemo(() => {
    const cfg = POM_PRESETS[preset];
    if (phase === 'focus') return cfg.focus;
    if (phase === 'short_break') return cfg.shortBreak;
    return cfg.longBreak;
  }, [preset, phase]);

  // Persist stats
  useEffect(() => {
    try {
      const payload: FocusStatsStorage = {
        date: toLocalDateKey(),
        cycles: todayCycles,
        focusSeconds: todayFocusSeconds,
      };
      window.localStorage.setItem(STORAGE_KEY_STATS, JSON.stringify(payload));
    } catch {
      // Ignore storage failures
    }
  }, [todayCycles, todayFocusSeconds]);

  // Persist audio preferences
  useEffect(() => {
    try {
      const payload: FocusAudioStorage = {
        sound,
        volume,
        chimeEnabled,
        syncWithTimer,
        notificationsEnabled,
      };
      window.localStorage.setItem(STORAGE_KEY_AUDIO, JSON.stringify(payload));
    } catch {
      // Ignore storage failures
    }
  }, [sound, volume, chimeEnabled, syncWithTimer, notificationsEnabled]);

  // Control ambient audio engine based on timer & user preferences
  const isAmbientAudible =
    sound !== 'off' && (audioPreviewActive || (syncWithTimer ? running : true));

  useEffect(() => {
    if (isAmbientAudible) {
      ambientAudio.setSound(sound, volume);
    } else {
      ambientAudio.setSound('off', volume);
    }
  }, [isAmbientAudible, sound, volume]);

  // Clean up audio only when hook unmounts (top-level App unmount)
  useEffect(() => {
    return () => {
      ambientAudio.setSound('off', 0);
    };
  }, []);

  // Update browser tab title while timer runs
  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (running) {
      const label =
        mode === 'stopwatch'
          ? 'Study'
          : phase === 'focus'
          ? 'Focus'
          : phase === 'short_break'
          ? 'Break'
          : 'Long Break';
      document.title = `${formatTimerClock(seconds)} · ${label} — Pravaah Prep`;
    } else {
      document.title = baseTitleRef.current;
    }
  }, [running, seconds, mode, phase]);

  const notifyPhase = useCallback(
    (title: string, body: string) => {
      if (!notificationsEnabled) return;
      if (typeof window === 'undefined' || !('Notification' in window)) return;
      if (Notification.permission !== 'granted') return;
      try {
        new Notification(title, { body, icon: '/pwa-192x192.png' });
      } catch {
        // Ignore notification errors in restricted iframes
      }
    },
    [notificationsEnabled]
  );

  const toggleNotifications = useCallback(async (): Promise<boolean> => {
    if (notificationsEnabled) {
      setNotificationsEnabled(false);
      return false;
    }
    if (typeof window === 'undefined' || !('Notification' in window)) {
      return false;
    }
    const perm =
      Notification.permission === 'granted'
        ? 'granted'
        : await Notification.requestPermission();
    const ok = perm === 'granted';
    setNotificationsEnabled(ok);
    if (ok) {
      try {
        new Notification('Pravaah Prep Focus Alerts Enabled', {
          body: 'You will get notified when a Pomodoro phase finishes.',
          icon: '/pwa-192x192.png',
        });
      } catch {
        // Ignore
      }
    }
    return ok;
  }, [notificationsEnabled]);

  const advancePhase = useCallback(
    (autoPauseOnBreakEnd = true) => {
      if (chimeEnabled) {
        ambientAudio.playCompletionChime();
      }
      if (phase === 'focus') {
        const nextCycles = todayCycles + 1;
        setTodayCycles(nextCycles);
        const nextPhase: PomPhase = nextCycles % 4 === 0 ? 'long_break' : 'short_break';
        const nextSec =
          nextPhase === 'long_break'
            ? POM_PRESETS[preset].longBreak
            : POM_PRESETS[preset].shortBreak;
        setPhase(nextPhase);
        setSeconds(nextSec);
        notifyPhase(
          'Focus block complete',
          nextPhase === 'long_break' ? 'Great streak — take a long break.' : 'Time for a short break.'
        );
        onPhaseCompleteRef.current?.('focus', nextPhase);
      } else {
        const prev = phase;
        setPhase('focus');
        setSeconds(POM_PRESETS[preset].focus);
        if (autoPauseOnBreakEnd) {
          setRunning(false);
        }
        notifyPhase('Break complete', 'Ready for your next focus session in Pravaah Prep.');
        onPhaseCompleteRef.current?.(prev, 'focus');
      }
    },
    [chimeEnabled, phase, preset, todayCycles, notifyPhase]
  );

  // Tick timer
  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      if (mode === 'stopwatch') {
        setSeconds((prev) => prev + 1);
        setTodayFocusSeconds((t) => t + 1);
        setUnloggedFocusSeconds((u) => u + 1);
      } else {
        if (phase === 'focus') {
          setTodayFocusSeconds((t) => t + 1);
          setUnloggedFocusSeconds((u) => u + 1);
        }
        setSeconds((prev) => {
          if (prev <= 1) {
            // Schedule transition cleanly outside the state updater
            window.setTimeout(() => advancePhase(true), 0);
            return 0;
          }
          return prev - 1;
        });
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [running, mode, phase, advancePhase]);

  const toggleRunning = useCallback(() => {
    setAudioPreviewActive(false);
    setRunning((prev) => !prev);
  }, []);

  const resetTimer = useCallback(() => {
    setRunning(false);
    setAudioPreviewActive(false);
    if (mode === 'stopwatch') {
      setSeconds(0);
    } else {
      setSeconds(phaseDuration);
    }
  }, [mode, phaseDuration]);

  const switchMode = useCallback(
    (nextMode: TimerMode) => {
      setRunning(false);
      setMode(nextMode);
      if (nextMode === 'stopwatch') {
        setSeconds(0);
      } else {
        setPhase('focus');
        setSeconds(POM_PRESETS[preset].focus);
      }
    },
    [preset]
  );

  const selectPreset = useCallback((nextPreset: PomPreset) => {
    setRunning(false);
    setPreset(nextPreset);
    setMode('pomodoro');
    setPhase('focus');
    setSeconds(POM_PRESETS[nextPreset].focus);
  }, []);

  const selectPhase = useCallback(
    (nextPhase: PomPhase) => {
      setRunning(false);
      setMode('pomodoro');
      setPhase(nextPhase);
      const cfg = POM_PRESETS[preset];
      setSeconds(
        nextPhase === 'focus'
          ? cfg.focus
          : nextPhase === 'short_break'
          ? cfg.shortBreak
          : cfg.longBreak
      );
    },
    [preset]
  );

  const setSound = useCallback(
    (nextSound: AmbientSoundId) => {
      setSoundState(nextSound);
      if (nextSound === 'off') {
        setAudioPreviewActive(false);
      } else if (!running && syncWithTimer) {
        // Give immediate audible feedback when the user clicks a sound while paused
        setAudioPreviewActive(true);
      }
    },
    [running, syncWithTimer]
  );

  const setVolume = useCallback((nextVolume: number) => {
    setVolumeState(Math.max(0, Math.min(1, nextVolume)));
  }, []);

  const consumeUnloggedHours = useCallback((): number => {
    const hrs = Math.max(0.1, Number((unloggedFocusSeconds / 3600).toFixed(2)));
    setUnloggedFocusSeconds(0);
    return hrs;
  }, [unloggedFocusSeconds]);

  const progressPct = useMemo(() => {
    if (mode === 'stopwatch' || phaseDuration <= 0) return 0;
    return Math.max(0, Math.min(100, ((phaseDuration - seconds) / phaseDuration) * 100));
  }, [mode, phaseDuration, seconds]);

  return {
    mode,
    preset,
    phase,
    seconds,
    running,
    phaseDuration,
    progressPct,
    todayCycles,
    todayFocusSeconds,
    todayFocusMinutes: Math.floor(todayFocusSeconds / 60),
    unloggedFocusSeconds,
    sound,
    volume,
    chimeEnabled,
    syncWithTimer,
    notificationsEnabled,
    isAmbientAudible,
    toggleRunning,
    resetTimer,
    skipPhase: () => advancePhase(false),
    switchMode,
    selectPreset,
    selectPhase,
    setSound,
    setVolume,
    setChimeEnabled,
    setSyncWithTimer,
    toggleNotifications,
    setRunning,
    consumeUnloggedHours,
    testChime: () => ambientAudio.playCompletionChime(),
    stopPreview: () => setAudioPreviewActive(false),
  };
}

export type FocusTimerController = ReturnType<typeof useFocusTimer>;
