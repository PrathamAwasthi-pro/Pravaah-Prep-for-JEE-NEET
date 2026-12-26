import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  EyeOff,
  Loader2,
  Lock,
  RefreshCw,
  ShieldCheck,
  Trophy,
  UserCheck,
  Users,
} from 'lucide-react';
import { computePreparationProgressScore, computeWeeklyDelta } from '../lib/analytics';
import { toLocalDateKey, type ExamTrack } from '../lib/curriculum';
import {
  buildDisplayLabelForPrivacy,
  fetchLeaderboard,
  removeLeaderboardEntry,
  syncLeaderboardEntry,
} from '../lib/firestoreService';
import type {
  LeaderboardEntry,
  LeaderboardPrivacyMode,
  QuizAttempt,
  StudyLog,
  StudyTask,
  UserProfile,
} from '../lib/types';

interface PeerLeaderboardViewProps {
  profile: UserProfile;
  logs: StudyLog[];
  attempts: QuizAttempt[];
  tasks: StudyTask[];
  onSavePrivacy: (mode: LeaderboardPrivacyMode, alias: string) => Promise<void>;
}

const PRIVACY_OPTIONS: Array<{
  mode: LeaderboardPrivacyMode;
  label: string;
  description: string;
  icon: typeof Lock;
}> = [
  {
    mode: 'hidden',
    label: 'Hidden (Private)',
    description: 'Do not appear on the peer leaderboard. Your stats stay completely private.',
    icon: EyeOff,
  },
  {
    mode: 'anonymous',
    label: 'Anonymous',
    description: 'Appear only as an anonymous code (e.g. Aspirant #A9F2). No name shown.',
    icon: Lock,
  },
  {
    mode: 'pseudonym',
    label: 'Pseudonym',
    description: 'Show a custom study alias instead of your real name.',
    icon: ShieldCheck,
  },
  {
    mode: 'public',
    label: 'First name',
    description: 'Share your first name with fellow JEE, NEET, and UPSC aspirants.',
    icon: UserCheck,
  },
];

export function PeerLeaderboardView({
  profile,
  logs,
  attempts,
  tasks,
  onSavePrivacy,
}: PeerLeaderboardViewProps) {
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [trackFilter, setTrackFilter] = useState<'All' | ExamTrack>('All');
  const [sortBy, setSortBy] = useState<'progressScore' | 'dailyHours' | 'weeklyHours' | 'quizAccuracy'>(
    'progressScore'
  );

  // Privacy form state
  const [mode, setMode] = useState<LeaderboardPrivacyMode>(profile.leaderboardMode ?? 'hidden');
  const [alias, setAlias] = useState<string>(profile.leaderboardAlias ?? '');
  const [savingPrivacy, setSavingPrivacy] = useState(false);
  const [privacyNotice, setPrivacyNotice] = useState<string | null>(null);

  const today = toLocalDateKey();
  const weekly = useMemo(() => computeWeeklyDelta(logs), [logs]);
  const todayHours = useMemo(
    () => Number(logs.filter((l) => l.date === today).reduce((sum, l) => sum + l.hours, 0).toFixed(1)),
    [logs, today]
  );
  const questionsSolved = attempts.length;
  const quizAccuracy = useMemo(
    () =>
      attempts.length > 0
        ? Math.round((attempts.filter((a) => a.isCorrect).length / attempts.length) * 100)
        : 0,
    [attempts]
  );
  const tasksCompleted = useMemo(() => tasks.filter((t) => t.status === 'completed').length, [tasks]);
  const progressScore = useMemo(
    () =>
      computePreparationProgressScore(
        weekly.thisWeekHours,
        profile.dailyTargetHours,
        attempts.length > 0 ? quizAccuracy : null,
        tasksCompleted,
        tasks.length
      ),
    [weekly.thisWeekHours, profile.dailyTargetHours, attempts.length, quizAccuracy, tasksCompleted, tasks.length]
  );

  const loadEntries = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchLeaderboard();
      setEntries(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load peer leaderboard.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadEntries();
  }, [loadEntries]);

  const handleSaveAndSync = async () => {
    setSavingPrivacy(true);
    setError(null);
    setPrivacyNotice(null);
    try {
      const cleanAlias = alias.trim().slice(0, 40);
      await onSavePrivacy(mode, cleanAlias);
      if (mode === 'hidden') {
        await removeLeaderboardEntry(profile.uid);
        setPrivacyNotice('Removed from leaderboard. Your progress is private.');
      } else {
        const displayLabel = buildDisplayLabelForPrivacy(
          profile.uid,
          profile.displayName,
          mode,
          cleanAlias
        );
        await syncLeaderboardEntry(profile.uid, {
          displayLabel,
          privacyMode: mode,
          examTrack: profile.examTrack,
          dailyHours: todayHours,
          weeklyHours: weekly.thisWeekHours,
          quizAccuracy,
          questionsSolved,
          tasksCompleted,
          progressScore,
        });
        setPrivacyNotice(`Saved! Appearing as "${displayLabel}" with your latest metrics.`);
      }
      await loadEntries();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update leaderboard privacy settings.');
    } finally {
      setSavingPrivacy(false);
    }
  };

  const rankedEntries = useMemo(() => {
    const filtered =
      trackFilter === 'All' ? entries : entries.filter((e) => e.examTrack === trackFilter);
    return [...filtered].sort((a, b) => b[sortBy] - a[sortBy] || b.progressScore - a.progressScore);
  }, [entries, trackFilter, sortBy]);

  const myRank = useMemo(() => {
    const idx = rankedEntries.findIndex((e) => e.uid === profile.uid);
    return idx >= 0 ? idx + 1 : null;
  }, [rankedEntries, profile.uid]);

  const avgWeeklyHours = useMemo(() => {
    if (rankedEntries.length === 0) return 0;
    return Number(
      (rankedEntries.reduce((sum, e) => sum + e.weeklyHours, 0) / rankedEntries.length).toFixed(1)
    );
  }, [rankedEntries]);

  const avgAccuracy = useMemo(() => {
    if (rankedEntries.length === 0) return 0;
    return Math.round(rankedEntries.reduce((sum, e) => sum + e.quizAccuracy, 0) / rankedEntries.length);
  }, [rankedEntries]);

  return (
    <div className="space-y-6">
      {/* Personal Snapshot Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 bg-white border border-[#E2E8F0] rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-[#E2E8F0]">
        <div className="p-5 space-y-1">
          <p className="text-xs font-medium text-[#64748B]">Your rank</p>
          <p className="font-mono text-2xl font-semibold text-[#0F172A] tabular-nums">
            {myRank ? `#${myRank}` : 'Hidden'}
          </p>
          <p className="text-xs text-[#475569] tabular-nums">
            {myRank ? `Out of ${rankedEntries.length} peers` : 'Opt in below to join'}
          </p>
        </div>

        <div className="p-5 space-y-1">
          <p className="text-xs font-medium text-[#64748B]">Your progress score</p>
          <p className="font-mono text-2xl font-semibold text-[#1D4ED8] tabular-nums">
            {progressScore.toFixed(1)}
          </p>
          <p className="text-xs text-[#475569]">40% hours · 40% accuracy · 20% tasks</p>
        </div>

        <div className="p-5 space-y-1">
          <p className="text-xs font-medium text-[#64748B]">Peer avg (7-day hours)</p>
          <p className="font-mono text-2xl font-semibold text-[#0F172A] tabular-nums">
            {rankedEntries.length > 0 ? `${avgWeeklyHours}h` : '—'}
          </p>
          <p className="text-xs text-[#475569] tabular-nums">Yours: {weekly.thisWeekHours.toFixed(1)}h this week</p>
        </div>

        <div className="p-5 space-y-1">
          <p className="text-xs font-medium text-[#64748B]">Peer avg accuracy</p>
          <p className="font-mono text-2xl font-semibold text-[#0F172A] tabular-nums">
            {rankedEntries.length > 0 ? `${avgAccuracy}%` : '—'}
          </p>
          <p className="text-xs text-[#475569] tabular-nums">
            Yours: {attempts.length > 0 ? `${quizAccuracy}%` : '—'}
          </p>
        </div>
      </section>

      {/* Privacy & Participation Controls */}
      <section className="bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-[#0F172A]">Privacy & participation settings</h2>
            <p className="text-xs text-[#64748B]">
              Choose how you appear on the peer leaderboard. Your email address and private study notes are never shared.
            </p>
          </div>
          <button
            type="button"
            onClick={loadEntries}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#475569] hover:text-[#0F172A]"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh board
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {PRIVACY_OPTIONS.map((opt) => {
            const Icon = opt.icon;
            const selected = mode === opt.mode;
            return (
              <button
                key={opt.mode}
                type="button"
                onClick={() => setMode(opt.mode)}
                className={`text-left p-3.5 rounded-lg border transition-colors space-y-1.5 ${
                  selected
                    ? 'bg-[#EFF6FF] border-[#1D4ED8] text-[#1E3A8A]'
                    : 'bg-white border-[#CBD5E1] text-[#0F172A] hover:bg-[#F8FAFC]'
                }`}
              >
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{opt.label}</span>
                </div>
                <p className="text-xs text-[#475569] leading-relaxed">{opt.description}</p>
              </button>
            );
          })}
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-3 pt-1">
          {mode === 'pseudonym' && (
            <label className="flex-1 max-w-sm">
              <span className="sr-only">Pseudonym display name</span>
              <input
                type="text"
                value={alias}
                onChange={(e) => setAlias(e.target.value)}
                maxLength={40}
                placeholder="Choose a study pseudonym (e.g., WaveOptics99)"
                className="w-full h-10 px-3.5 text-sm bg-white border border-[#CBD5E1] rounded-lg text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8]"
              />
            </label>
          )}
          <button
            type="button"
            onClick={handleSaveAndSync}
            disabled={savingPrivacy}
            className="inline-flex items-center justify-center gap-2 h-10 px-5 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            {savingPrivacy && <Loader2 className="w-4 h-4 animate-spin" />}
            {mode === 'hidden' ? 'Save privacy (Hide me)' : 'Save & sync my progress'}
          </button>
          {privacyNotice && <p className="text-xs font-medium text-[#15803D]">{privacyNotice}</p>}
        </div>

        {error && (
          <div className="p-3 text-xs text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-lg flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}
      </section>

      {/* Leaderboard Table */}
      <section className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Trophy className="w-4 h-4 text-[#1D4ED8]" />
            <h2 className="text-base font-semibold text-[#0F172A]">Aspirant standings</h2>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-1 p-1 bg-[#F1F5F9] rounded-lg">
              {(['All', 'JEE', 'NEET', 'UPSC', 'Both'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTrackFilter(t)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    trackFilter === t ? 'bg-white text-[#0F172A] shadow-xs' : 'text-[#475569] hover:text-[#0F172A]'
                  }`}
                >
                  {t === 'Both' ? 'Multi' : t}
                </button>
              ))}
            </div>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
              aria-label="Sort leaderboard by"
              className="h-9 px-3 text-xs font-medium bg-white border border-[#CBD5E1] rounded-lg text-[#0F172A]"
            >
              <option value="progressScore">Sort: Progress score</option>
              <option value="dailyHours">Sort: Daily hours</option>
              <option value="weeklyHours">Sort: Weekly hours</option>
              <option value="quizAccuracy">Sort: Quiz accuracy</option>
            </select>
          </div>
        </div>

        {loading ? (
          <div className="p-10 flex items-center justify-center gap-2 text-xs text-[#64748B]">
            <Loader2 className="w-4 h-4 animate-spin text-[#1D4ED8]" />
            Loading peer standings...
          </div>
        ) : rankedEntries.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#E2E8F0] text-left text-xs font-medium text-[#64748B] bg-[#F8FAFC]">
                  <th className="px-5 py-3 w-16">Rank</th>
                  <th className="px-4 py-3">Participant</th>
                  <th className="px-4 py-3">Track</th>
                  <th className="px-4 py-3 text-right">Today</th>
                  <th className="px-4 py-3 text-right">7-Day</th>
                  <th className="px-4 py-3 text-right">Accuracy</th>
                  <th className="px-4 py-3 text-right">Solved</th>
                  <th className="px-5 py-3 text-right">Progress</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {rankedEntries.map((entry, idx) => {
                  const isMe = entry.uid === profile.uid;
                  return (
                    <tr
                      key={entry.uid}
                      className={`transition-colors ${
                        isMe ? 'bg-[#EFF6FF]/70 hover:bg-[#EFF6FF]' : 'hover:bg-[#F8FAFC]'
                      }`}
                    >
                      <td className="px-5 py-3.5 font-mono font-semibold text-[#0F172A] tabular-nums">
                        #{idx + 1}
                      </td>
                      <td className="px-4 py-3.5">
                        <p className="font-medium text-[#0F172A]">
                          {entry.displayLabel}
                          {isMe && <span className="ml-1.5 text-xs font-normal text-[#1D4ED8]">(You)</span>}
                        </p>
                        <p className="text-xs text-[#64748B] capitalize">{entry.privacyMode} profile</p>
                      </td>
                      <td className="px-4 py-3.5 text-xs text-[#475569]">{entry.examTrack}</td>
                      <td className="px-4 py-3.5 text-right font-mono text-[#334155] tabular-nums">
                        {entry.dailyHours.toFixed(1)}h
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono text-[#334155] tabular-nums">
                        {entry.weeklyHours.toFixed(1)}h
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono text-[#334155] tabular-nums">
                        {entry.quizAccuracy.toFixed(0)}%
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono text-[#475569] tabular-nums">
                        {entry.questionsSolved}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <div className="inline-flex items-center gap-2.5">
                          <div className="hidden sm:block w-20 h-1.5 bg-[#E2E8F0] rounded-full overflow-hidden">
                            <div
                              className="h-full bg-[#1D4ED8] rounded-full"
                              style={{ width: `${Math.max(4, entry.progressScore)}%` }}
                            />
                          </div>
                          <span className="font-mono font-semibold text-[#0F172A] w-10 text-right tabular-nums">
                            {entry.progressScore.toFixed(1)}
                          </span>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="p-10 text-center space-y-2.5">
            <Users className="w-6 h-6 text-[#94A3B8] mx-auto" />
            <p className="text-sm font-medium text-[#0F172A]">No opted-in peers yet</p>
            <p className="text-xs text-[#64748B] max-w-sm mx-auto">
              Select Anonymous, Pseudonym, or First name above and click “Save & sync my progress” to be the first aspirant on the live board.
            </p>
          </div>
        )}
      </section>
    </div>
  );
}
