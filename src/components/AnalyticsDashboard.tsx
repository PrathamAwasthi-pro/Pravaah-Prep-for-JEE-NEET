import { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Calendar,
  Check,
  CheckCircle2,
  Circle,
  Copy,
  Download,
  Loader2,
  Minus,
  Printer,
  Share2,
  Sparkles,
  Target,
  TrendingDown,
  TrendingUp,
  X,
  XCircle,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  buildAccuracyTrend,
  buildDailyStudySeries,
  buildOptimizationInsights,
  buildStreakHeatmap,
  buildSubjectSummaries,
  computeWeeklyDelta,
  daysUntilDate,
  downloadStudyAnalyticsCsv,
} from '../lib/analytics';
import { getSubjectsForTrack, SUBJECT_COLORS, toLocalDateKey, type ExamType, type Subject } from '../lib/curriculum';
import { ERROR_TAG_COLORS, ERROR_TAGS, loadMistakeTags } from '../lib/mistakeTags';
import type { AppView, ErrorTag, GeneratedQuestion, MockResult, QuizAttempt, StudyLog, StudyTask, TopicStat, UserProfile } from '../lib/types';

interface AnalyticsDashboardProps {
  profile: UserProfile;
  tasks: StudyTask[];
  logs: StudyLog[];
  attempts: QuizAttempt[];
  mockResults: MockResult[];
  topicStats: TopicStat[];
  dueFlashcardsCount?: number;
  syllabusMasteredCount?: number;
  syllabusTotalCount?: number;
  onNavigate: (view: AppView) => void;
  onPracticeTopic: (exam: ExamType, subject: Subject, topic: string) => void;
  onScheduleQuickRevision: (exam: ExamType, subject: Subject, topic: string, note: string) => Promise<void>;
  onToggleTask: (task: StudyTask) => Promise<void>;
  onUpdateTargetExamDate: (date: string) => Promise<void>;
  onLoadSampleData: () => Promise<void>;
  seeding: boolean;
}

export function AnalyticsDashboard({
  profile,
  tasks,
  logs,
  attempts,
  mockResults,
  topicStats,
  dueFlashcardsCount = 0,
  syllabusMasteredCount = 0,
  syllabusTotalCount = 0,
  onNavigate,
  onPracticeTopic,
  onScheduleQuickRevision,
  onToggleTask,
  onUpdateTargetExamDate,
  onLoadSampleData,
  seeding,
}: AnalyticsDashboardProps) {
  const [rangeDays, setRangeDays] = useState<7 | 14>(7);
  const [examFilter, setExamFilter] = useState<'All' | ExamType>('All');
  const [showDigest, setShowDigest] = useState(false);
  const [digestCopied, setDigestCopied] = useState(false);
  const [showWarmup, setShowWarmup] = useState(false);
  const [warmupLoading, setWarmupLoading] = useState(false);
  const [warmupError, setWarmupError] = useState<string | null>(null);
  const [warmupQuestions, setWarmupQuestions] = useState<GeneratedQuestion[]>([]);
  const [warmupAnswers, setWarmupAnswers] = useState<Record<number, number>>({});
  const today = toLocalDateKey();

  const scoreScaleExam: ExamType =
    examFilter !== 'All'
      ? examFilter
      : profile.examTrack === 'NEET'
      ? 'NEET'
      : profile.examTrack === 'UPSC'
      ? 'UPSC'
      : 'JEE';
  const maxExamMarks = scoreScaleExam === 'NEET' ? 720 : scoreScaleExam === 'UPSC' ? 200 : 300;
  const defaultGoal = scoreScaleExam === 'NEET' ? 640 : scoreScaleExam === 'UPSC' ? 110 : 220;
  const storageKey = `pravaah_target_score_${profile.uid}_${scoreScaleExam}`;

  const [targetScoreMap, setTargetScoreMap] = useState<Record<string, number>>(() => {
    try {
      const saved = window.localStorage.getItem(storageKey);
      const parsed = saved ? Number(saved) : NaN;
      if (Number.isFinite(parsed) && parsed > 0) return { [storageKey]: parsed };
    } catch {
      // Ignore storage failures
    }
    return {};
  });
  const [editingGoal, setEditingGoal] = useState(false);
  const [goalDraft, setGoalDraft] = useState('');

  const targetScore = (() => {
    if (targetScoreMap[storageKey] !== undefined) return targetScoreMap[storageKey];
    try {
      const saved = window.localStorage.getItem(storageKey);
      const parsed = saved ? Number(saved) : NaN;
      if (Number.isFinite(parsed) && parsed > 0 && parsed <= maxExamMarks) return parsed;
    } catch {
      // Ignore storage failures
    }
    return defaultGoal;
  })();

  const saveTargetScore = (next: number) => {
    const clamped = Math.max(10, Math.min(maxExamMarks, Math.round(next)));
    setTargetScoreMap((prev) => ({ ...prev, [storageKey]: clamped }));
    try {
      window.localStorage.setItem(storageKey, String(clamped));
    } catch {
      // Ignore storage failures
    }
    setEditingGoal(false);
  };

  const filteredLogs = useMemo(
    () => (examFilter === 'All' ? logs : logs.filter((l) => l.exam === examFilter)),
    [logs, examFilter]
  );
  const filteredAttempts = useMemo(
    () => (examFilter === 'All' ? attempts : attempts.filter((a) => a.exam === examFilter)),
    [attempts, examFilter]
  );
  const filteredTopics = useMemo(
    () => (examFilter === 'All' ? topicStats : topicStats.filter((t) => t.exam === examFilter)),
    [topicStats, examFilter]
  );

  const dailySeries = useMemo(() => buildDailyStudySeries(filteredLogs, rangeDays), [filteredLogs, rangeDays]);
  const accuracySeries = useMemo(() => buildAccuracyTrend(filteredAttempts, 14), [filteredAttempts]);
  const weekly = useMemo(() => computeWeeklyDelta(filteredLogs), [filteredLogs]);
  const subjectSummaries = useMemo(
    () => buildSubjectSummaries(profile.examTrack, filteredLogs, filteredAttempts, tasks),
    [profile.examTrack, filteredLogs, filteredAttempts, tasks]
  );
  const insights = useMemo(
    () =>
      buildOptimizationInsights(
        profile.examTrack,
        profile.dailyTargetHours,
        filteredLogs,
        filteredAttempts,
        filteredTopics
      ),
    [profile.examTrack, profile.dailyTargetHours, filteredLogs, filteredAttempts, filteredTopics]
  );
  const streak = useMemo(() => buildStreakHeatmap(filteredLogs, 84), [filteredLogs]);
  const daysLeft = useMemo(() => daysUntilDate(profile.targetExamDate), [profile.targetExamDate]);
  const latestMock = mockResults[0] ?? null;

  const subjects = getSubjectsForTrack(profile.examTrack);
  const totalAttempts = filteredAttempts.length;
  const correctAttempts = filteredAttempts.filter((a) => a.isCorrect).length;
  const overallAccuracy = totalAttempts > 0 ? Math.round((correctAttempts / totalAttempts) * 100) : null;
  const weakTopics = filteredTopics.filter((t) => t.status === 'Weak');
  const todayTasks = tasks.filter((t) => t.plannedDate === today).slice(0, 5);
  const isEmpty = logs.length === 0 && attempts.length === 0 && tasks.length === 0;

  const mockProjection = useMemo(() => {
    const relevant = mockResults.filter((m) =>
      examFilter === 'All' ? true : m.exam === examFilter
    );
    const ratios = relevant
      .filter((m) => m.maxScore > 0)
      .map((m) => Math.max(0, m.score) / m.maxScore);
    const avgPct =
      ratios.length > 0
        ? ratios.reduce((s, r) => s + r, 0) / ratios.length
        : overallAccuracy !== null
        ? overallAccuracy / 100
        : 0;
    const projectedMarks = Math.round(avgPct * maxExamMarks);
    const gap = Math.max(0, targetScore - projectedMarks);
    const source: 'mocks' | 'quizzes' | 'none' =
      ratios.length > 0 ? 'mocks' : overallAccuracy !== null ? 'quizzes' : 'none';

    const weights = subjectSummaries.map((s) => ({
      subject: s.subject,
      accuracy: s.accuracy,
      deficit: s.accuracy !== null ? Math.max(5, 100 - s.accuracy) : 40,
    }));
    const totalDeficit = weights.reduce((sum, w) => sum + w.deficit, 0) || 1;
    const subjectGaps = weights.map((w) => ({
      subject: w.subject,
      accuracy: w.accuracy,
      marksNeeded: Math.round((w.deficit / totalDeficit) * gap),
    }));

    return {
      projectedMarks,
      avgPct: Math.round(avgPct * 100),
      targetPct: Math.round((targetScore / maxExamMarks) * 100),
      gap,
      source,
      mockCount: ratios.length,
      subjectGaps,
    };
  }, [mockResults, examFilter, overallAccuracy, maxExamMarks, targetScore, subjectSummaries]);

  return (
    <div className="space-y-6">
      {isEmpty && !profile.sampleDataLoaded && (
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-[#0F172A]">Your study dashboard is ready</h2>
            <p className="text-sm text-[#475569]">
              Log your first study session, take an AI quiz question, or load a small sample dataset to preview charts and weak-topic diagnostics.
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onLoadSampleData}
              disabled={seeding}
              className="px-4 py-2 text-xs font-semibold text-[#0F172A] bg-[#F1F5F9] hover:bg-[#E2E8F0] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              {seeding ? 'Loading...' : 'Load sample data'}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('quiz')}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              Start quiz
            </button>
          </div>
        </div>
      )}

      {/* Workspace filter bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 print:hidden">
        <div className="flex items-center gap-1 p-1 bg-[#F1F5F9] rounded-lg">
          {(['All', 'JEE', 'NEET', 'UPSC'] as const).map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => setExamFilter(option)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                examFilter === option
                  ? 'bg-white text-[#0F172A] shadow-xs'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              {option === 'All' ? 'All exams' : option}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex items-center gap-2 text-xs text-[#475569]">
            <Calendar className="w-3.5 h-3.5 text-[#64748B]" />
            <span className="font-mono font-semibold text-[#0F172A] tabular-nums whitespace-nowrap">
              {daysLeft === null
                ? 'Set exam date'
                : daysLeft > 0
                ? `D−${daysLeft} days`
                : daysLeft === 0
                ? 'Exam today'
                : 'Past date'}
            </span>
            <input
              type="date"
              aria-label="Target exam date"
              value={profile.targetExamDate || ''}
              onChange={(e) => {
                if (/^\d{4}-\d{2}-\d{2}$/.test(e.target.value)) {
                  void onUpdateTargetExamDate(e.target.value);
                }
              }}
              className="rounded-md border border-[#E2E8F0] bg-white px-2 py-1 text-xs font-mono text-[#0F172A] focus:border-[#1D4ED8] focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowDigest(true)}
              className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-medium text-[#334155] hover:bg-[#F8FAFC]"
            >
              <Share2 className="w-3.5 h-3.5" />
              Weekly digest
            </button>
            <button
              type="button"
              onClick={() => downloadStudyAnalyticsCsv(filteredLogs, filteredTopics)}
              className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-medium text-[#334155] hover:bg-[#F8FAFC]"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-medium text-[#334155] hover:bg-[#F8FAFC]"
            >
              <Printer className="w-3.5 h-3.5" />
              Save PDF
            </button>
          </div>
        </div>
      </div>

      {/* 5-minute Daily Adaptive Warm-Up Strip */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 print:hidden">
        <div className="space-y-0.5">
          <p className="text-sm font-semibold text-[#0F172A] flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#1D4ED8]" />
            Daily 5-minute warm-up
          </p>
          <p className="text-xs text-[#64748B]">
            {scoreScaleExam === 'UPSC'
              ? 'Hard exam-level: 2 elimination-proof GS MCQs + 1 tough CSAT quant drill'
              : 'Hard exam-level: 2 multi-concept MCQs + 1 tricky numerical problem'}
            {dueFlashcardsCount > 0 ? ` · ${dueFlashcardsCount} flashcard${dueFlashcardsCount === 1 ? '' : 's'} due today` : ''}
          </p>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          {dueFlashcardsCount > 0 && (
            <button
              type="button"
              onClick={() => onNavigate('mistakes')}
              className="px-3 py-1.5 text-xs font-medium text-[#334155] border border-[#CBD5E1] hover:bg-[#F8FAFC] rounded-lg whitespace-nowrap shrink-0"
            >
              Review cards ({dueFlashcardsCount})
            </button>
          )}
          <button
            type="button"
            onClick={async () => {
              setShowWarmup(true);
              setWarmupError(null);
              setWarmupAnswers({});
              setWarmupQuestions([]);
              setWarmupLoading(true);
              try {
                const res = await fetch('/api/warmup/generate', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    exam: scoreScaleExam,
                    weakTopics: weakTopics.slice(0, 4).map((w) => ({ subject: w.subject, topic: w.topic })),
                  }),
                });
                const data = await res.json();
                if (!res.ok) throw new Error(data.error || 'Could not load warm-up.');
                setWarmupQuestions((data.questions || []) as GeneratedQuestion[]);
              } catch (err) {
                setWarmupError(err instanceof Error ? err.message : 'Unable to reach warm-up generator.');
              } finally {
                setWarmupLoading(false);
              }
            }}
            className="px-4 py-1.5 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg whitespace-nowrap shrink-0"
          >
            Start warm-up
          </button>
        </div>
      </div>

      {/* Countdown Pacing & Error-Type Cost Strip */}
      {(() => {
        const remainingChapters = Math.max(0, syllabusTotalCount - syllabusMasteredCount);
        const pacingPct =
          syllabusTotalCount > 0 ? Math.round((syllabusMasteredCount / syllabusTotalCount) * 100) : 0;
        const requiredPerDay =
          daysLeft !== null && daysLeft > 0 && remainingChapters > 0
            ? (remainingChapters / daysLeft).toFixed(1)
            : null;
        const pacingStatus =
          daysLeft === null
            ? 'Set date'
            : remainingChapters === 0 && syllabusTotalCount > 0
            ? 'Complete'
            : daysLeft > 0 && remainingChapters / daysLeft <= 1.2
            ? 'On track'
            : 'Behind pace';
        const tagMap = loadMistakeTags(profile.uid);
        const wrongAttempts = attempts.filter((a) => !a.isCorrect);
        const lostByTag: Record<ErrorTag, number> = {
          'Conceptual gap': 0,
          'Silly calculation': 0,
          'Misread question': 0,
          'Time pressure': 0,
          Guess: 0,
        };
        wrongAttempts.forEach((a) => {
          const t = tagMap[a.id];
          if (t) lostByTag[t] += a.exam === 'UPSC' ? 2.66 : 5;
        });
        const topError = ERROR_TAGS.map((tag) => ({
          tag,
          lost: Number(lostByTag[tag].toFixed(1)),
          color: ERROR_TAG_COLORS[tag],
        })).sort((a, b) => b.lost - a.lost)[0];

        return (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 print:hidden">
            <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-[#0F172A] flex items-center gap-1.5">
                  <Target className="w-3.5 h-3.5 text-[#1D4ED8]" />
                  Countdown Syllabus Pacing
                </p>
                <span
                  className={`rounded px-2 py-0.5 text-[11px] font-semibold ${
                    pacingStatus === 'On track' || pacingStatus === 'Complete'
                      ? 'bg-[#F0FDF4] text-[#15803D]'
                      : pacingStatus === 'Behind pace'
                      ? 'bg-[#FEF2F2] text-[#B91C1C]'
                      : 'bg-[#F1F5F9] text-[#475569]'
                  }`}
                >
                  {pacingStatus}
                </span>
              </div>
              <div className="h-2 rounded-full bg-[#F1F5F9] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#1D4ED8] transition-all"
                  style={{ width: `${Math.min(100, pacingPct)}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-xs text-[#64748B]">
                <span className="font-mono">
                  {syllabusMasteredCount}/{syllabusTotalCount} chapters mastered ({pacingPct}%)
                </span>
                {requiredPerDay ? (
                  <span className="font-mono text-[#0F172A] font-medium">
                    {requiredPerDay} ch/day needed
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => onNavigate('syllabus')}
                    className="text-[#1D4ED8] font-medium hover:underline cursor-pointer"
                  >
                    Open Syllabus →
                  </button>
                )}
              </div>
            </div>

            <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 flex items-center justify-between gap-3">
              <div className="space-y-1">
                <p className="text-xs font-semibold text-[#0F172A] flex items-center gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5 text-[#B45309]" />
                  Error-Type Marks Lost
                </p>
                {topError && topError.lost > 0 ? (
                  <p className="text-xs text-[#475569]">
                    Biggest leak:{' '}
                    <span className="font-semibold" style={{ color: topError.color }}>
                      {topError.tag}
                    </span>{' '}
                    (<span className="font-mono font-semibold text-[#B91C1C]">−{topError.lost}</span> marks swing)
                  </p>
                ) : (
                  <p className="text-xs text-[#64748B]">
                    Tag wrong answers in Mistake Notebook ({wrongAttempts.length} untagged wrong) to pinpoint marks lost.
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => onNavigate('mistakes')}
                className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] px-3 py-1.5 text-xs font-medium text-[#334155] hover:border-[#1D4ED8] hover:text-[#1D4ED8] whitespace-nowrap shrink-0 cursor-pointer"
              >
                Analyze <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        );
      })()}

      {/* 4-column KPI strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 bg-white border border-[#E2E8F0] rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-[#E2E8F0]">
        <div className="p-5 space-y-1.5">
          <p className="text-xs font-medium text-[#64748B]">Daily study average</p>
          <p className="font-mono text-2xl font-semibold text-[#0F172A] tabular-nums">
            {weekly.dailyAvg.toFixed(1)}h
          </p>
          <p className="text-xs text-[#475569] tabular-nums">
            {weekly.dailyAvg >= profile.dailyTargetHours
              ? 'On track with daily goal'
              : `${(profile.dailyTargetHours - weekly.dailyAvg).toFixed(1)}h below ${profile.dailyTargetHours}h target`}
          </p>
        </div>

        <div className="p-5 space-y-1.5">
          <p className="text-xs font-medium text-[#64748B]">Last 7 days total</p>
          <p className="font-mono text-2xl font-semibold text-[#0F172A] tabular-nums">
            {weekly.thisWeekHours.toFixed(1)}h
          </p>
          <p className="text-xs flex items-center gap-1 text-[#475569] tabular-nums">
            {weekly.deltaPct === null ? (
              <span>No prior week baseline</span>
            ) : weekly.deltaPct > 0 ? (
              <>
                <TrendingUp className="w-3.5 h-3.5 text-[#15803D]" />
                <span className="text-[#15803D] font-medium">+{weekly.deltaPct}% vs prior week</span>
              </>
            ) : weekly.deltaPct < 0 ? (
              <>
                <TrendingDown className="w-3.5 h-3.5 text-[#B91C1C]" />
                <span className="text-[#B91C1C] font-medium">{weekly.deltaPct}% vs prior week</span>
              </>
            ) : (
              <>
                <Minus className="w-3.5 h-3.5 text-[#64748B]" />
                <span>Same as prior week</span>
              </>
            )}
          </p>
        </div>

        <div className="p-5 space-y-1.5">
          <p className="text-xs font-medium text-[#64748B]">Quiz accuracy rate</p>
          <p className="font-mono text-2xl font-semibold text-[#0F172A] tabular-nums">
            {overallAccuracy !== null ? `${overallAccuracy}%` : '—'}
          </p>
          <p className="text-xs text-[#475569] tabular-nums">
            {totalAttempts > 0
              ? `${correctAttempts} correct of ${totalAttempts} attempted`
              : 'Attempt quizzes to measure accuracy'}
          </p>
        </div>

        <div className="p-5 space-y-1.5">
          <p className="text-xs font-medium text-[#64748B]">Weak topics flagged</p>
          <p className="font-mono text-2xl font-semibold text-[#0F172A] tabular-nums">
            {weakTopics.length}
          </p>
          <button
            type="button"
            onClick={() => onNavigate('weak-topics')}
            className="text-xs font-medium text-[#1D4ED8] hover:text-[#1E40AF] inline-flex items-center gap-1 transition-colors"
          >
            {weakTopics.length > 0 ? 'Review topics below 60%' : 'Open topic diagnostics'}
            <ArrowRight className="w-3 h-3" />
          </button>
        </div>
      </section>

      {/* Primary Charts Row */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Daily Study Hours Chart */}
        <div className="lg:col-span-7 bg-white border border-[#E2E8F0] rounded-xl p-5 flex flex-col gap-4">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-[#0F172A]">Daily study hours</h2>
              <p className="text-xs text-[#64748B]">Hours logged per day against your {profile.dailyTargetHours}h target</p>
            </div>
            <div className="flex items-center gap-1 p-1 bg-[#F1F5F9] rounded-lg shrink-0">
              {([7, 14] as const).map((days) => (
                <button
                  key={days}
                  type="button"
                  onClick={() => setRangeDays(days)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    rangeDays === days ? 'bg-white text-[#0F172A] shadow-xs' : 'text-[#475569] hover:text-[#0F172A]'
                  }`}
                >
                  {days} days
                </button>
              ))}
            </div>
          </div>

          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dailySeries} margin={{ top: 10, right: 8, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: '#64748B', fontSize: 11 }}
                  axisLine={{ stroke: '#E2E8F0' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: '#64748B', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  unit="h"
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    border: '1px solid #E2E8F0',
                    borderRadius: '8px',
                    fontSize: '12px',
                    color: '#0F172A',
                  }}
                />
                <ReferenceLine
                  y={profile.dailyTargetHours}
                  stroke="#94A3B8"
                  strokeDasharray="4 4"
                  label={{ value: 'Goal', position: 'right', fill: '#64748B', fontSize: 10 }}
                />
                {subjects.map((subject) => (
                  <Bar
                    key={subject}
                    dataKey={subject}
                    stackId="hours"
                    fill={SUBJECT_COLORS[subject]}
                    radius={[2, 2, 0, 0]}
                    maxBarSize={36}
                  />
                ))}
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#475569] pt-1 border-t border-[#F1F5F9]">
            {subjects.map((subject) => (
              <span key={subject} className="inline-flex items-center gap-1.5">
                <span
                  className="w-2.5 h-2.5 rounded-xs shrink-0"
                  style={{ backgroundColor: SUBJECT_COLORS[subject] }}
                  aria-hidden="true"
                />
                {subject}
              </span>
            ))}
          </div>
        </div>

        {/* Quiz Accuracy Trend Chart */}
        <div className="lg:col-span-5 bg-white border border-[#E2E8F0] rounded-xl p-5 flex flex-col gap-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-[#0F172A]">Quiz accuracy trend</h2>
              <p className="text-xs text-[#64748B]">Cumulative and 4-question rolling accuracy</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('quiz')}
              className="text-xs font-medium text-[#1D4ED8] hover:text-[#1E40AF] whitespace-nowrap shrink-0"
            >
              Take quiz
            </button>
          </div>

          {accuracySeries.length > 0 ? (
            <>
              <div className="h-[260px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={accuracySeries} margin={{ top: 10, right: 8, left: -18, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis
                      dataKey="label"
                      tick={{ fill: '#64748B', fontSize: 11 }}
                      axisLine={{ stroke: '#E2E8F0' }}
                      tickLine={false}
                    />
                    <YAxis
                      domain={[0, 100]}
                      tick={{ fill: '#64748B', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                      unit="%"
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#FFFFFF',
                        border: '1px solid #E2E8F0',
                        borderRadius: '8px',
                        fontSize: '12px',
                        color: '#0F172A',
                      }}
                    />
                    <ReferenceLine y={60} stroke="#FCA5A5" strokeDasharray="4 4" />
                    <Line
                      type="monotone"
                      dataKey="accuracy"
                      name="Cumulative %"
                      stroke="#1D4ED8"
                      strokeWidth={2}
                      dot={{ r: 3, fill: '#1D4ED8' }}
                    />
                    <Line
                      type="monotone"
                      dataKey="rollingAccuracy"
                      name="Recent 4-Q %"
                      stroke="#0F766E"
                      strokeWidth={1.75}
                      strokeDasharray="4 3"
                      dot={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#475569] pt-1 border-t border-[#F1F5F9]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-0.5 bg-[#1D4ED8]" aria-hidden="true" />
                  Cumulative accuracy
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-0.5 bg-[#0F766E]" aria-hidden="true" />
                  Rolling 4-question
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-0.5 bg-[#FCA5A5]" aria-hidden="true" />
                  60% weak threshold
                </span>
              </div>
            </>
          ) : (
            <div className="flex-1 min-h-[260px] flex flex-col items-center justify-center text-center px-6 space-y-3 border border-dashed border-[#E2E8F0] rounded-lg">
              <p className="text-sm font-medium text-[#0F172A]">No quiz attempts yet</p>
              <p className="text-xs text-[#64748B] max-w-xs">
                Answer a few MCQs in the Quiz Chatbot to chart your live accuracy curve.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('quiz')}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors"
              >
                Open Quiz Chatbot
              </button>
            </div>
          )}
        </div>
      </section>

      {/* 84-day Study Streak Calendar + Latest Mock Test Snapshot */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-[#0F172A]">12-week study consistency</h2>
              <p className="text-xs text-[#64748B]">Daily hours logged across the last 84 days</p>
            </div>
            <div className="flex items-center gap-5 text-xs tabular-nums">
              <div>
                <span className="text-[#64748B]">Current streak </span>
                <span className="font-mono font-semibold text-[#0F172A]">{streak.currentStreak}d</span>
              </div>
              <div>
                <span className="text-[#64748B]">Longest </span>
                <span className="font-mono font-semibold text-[#0F172A]">{streak.longestStreak}d</span>
              </div>
            </div>
          </div>

          <div className="overflow-x-auto pb-1">
            <div
              className="grid gap-1.5 w-max"
              style={{ gridTemplateColumns: 'repeat(12, 16px)', gridAutoRows: '16px' }}
            >
              {Array.from({ length: 7 }).map((_, rowIdx) =>
                Array.from({ length: 12 }).map((__, colIdx) => {
                  const cell = streak.cells[colIdx * 7 + rowIdx];
                  if (!cell) return null;
                  const bg =
                    cell.level === 0
                      ? '#F1F5F9'
                      : cell.level === 1
                      ? '#BFDBFE'
                      : cell.level === 2
                      ? '#60A5FA'
                      : cell.level === 3
                      ? '#2563EB'
                      : '#1E3A8A';
                  return (
                    <div
                      key={cell.date}
                      title={`${cell.date}: ${cell.hours.toFixed(1)}h`}
                      style={{ backgroundColor: bg }}
                      className="w-4 h-4 rounded-[3px] border border-black/5"
                    />
                  );
                })
              )}
            </div>
          </div>

          <div className="flex items-center justify-between text-[11px] text-[#64748B]">
            <span>12 weeks ago</span>
            <div className="inline-flex items-center gap-1.5">
              <span>Less</span>
              {['#F1F5F9', '#BFDBFE', '#60A5FA', '#2563EB', '#1E3A8A'].map((c) => (
                <span key={c} style={{ backgroundColor: c }} className="w-3 h-3 rounded-[2px] border border-black/5" />
              ))}
              <span>More</span>
            </div>
          </div>
        </div>

        <div className="lg:col-span-4 bg-white border border-[#E2E8F0] rounded-xl p-5 flex flex-col justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-[#0F172A]">Latest mock test</h2>
            <p className="text-xs text-[#64748B]">Official +4 / −1 negative marking</p>
          </div>
          {latestMock ? (
            <div className="space-y-2">
              <p className="font-mono text-3xl font-semibold text-[#0F172A] tabular-nums">
                {latestMock.score}
                <span className="text-base font-normal text-[#64748B]"> / {latestMock.maxScore}</span>
              </p>
              <p className="text-xs text-[#475569] truncate">{latestMock.title}</p>
              <p className="text-xs font-mono text-[#64748B] tabular-nums">
                <span className="text-[#15803D]">{latestMock.correctCount} right</span> ·{' '}
                <span className="text-[#B91C1C]">{latestMock.incorrectCount} wrong</span> ·{' '}
                {latestMock.unansweredCount} skipped
              </p>
            </div>
          ) : (
            <p className="text-sm text-[#64748B]">
              No timed mock tests completed yet. Take a 5-, 10-, or 15-question simulator test to track exam readiness.
            </p>
          )}
          <button
            type="button"
            onClick={() => onNavigate('mock-tests')}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#1D4ED8] hover:text-[#1E40AF] w-fit print:hidden"
          >
            Open Mock Tests <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </section>

      {/* Target Score Gap Tracker */}
      <section className="bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-[#0F172A] flex items-center gap-2">
              <Target className="w-4 h-4 text-[#1D4ED8]" />
              Target score gap tracker ({scoreScaleExam})
            </h2>
            <p className="text-xs text-[#64748B]">
              {mockProjection.source === 'mocks'
                ? `Projected from ${mockProjection.mockCount} mock test${mockProjection.mockCount === 1 ? '' : 's'} (${mockProjection.avgPct}% avg)`
                : mockProjection.source === 'quizzes'
                ? `Estimated from quiz accuracy (${mockProjection.avgPct}%) until you finish a mock`
                : 'Take a quiz or mock test to benchmark against your goal score'}
            </p>
          </div>

          <div className="flex items-center gap-2 print:hidden">
            {editingGoal ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const val = Number(goalDraft);
                  if (Number.isFinite(val)) saveTargetScore(val);
                }}
                className="flex items-center gap-1.5"
              >
                <input
                  type="number"
                  min={10}
                  max={maxExamMarks}
                  value={goalDraft}
                  onChange={(e) => setGoalDraft(e.target.value)}
                  className="w-20 h-8 px-2 text-xs font-mono border border-[#CBD5E1] rounded-md text-[#0F172A] tabular-nums"
                  aria-label={`Target ${scoreScaleExam} score`}
                />
                <span className="text-xs text-[#64748B] font-mono">/ {maxExamMarks}</span>
                <button
                  type="submit"
                  className="px-2.5 h-8 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-md"
                >
                  Save
                </button>
                <button
                  type="button"
                  onClick={() => setEditingGoal(false)}
                  className="px-2 h-8 text-xs text-[#64748B] hover:text-[#0F172A]"
                >
                  Cancel
                </button>
              </form>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setGoalDraft(String(targetScore));
                  setEditingGoal(true);
                }}
                className="px-3 py-1.5 text-xs font-medium text-[#334155] border border-[#E2E8F0] hover:bg-[#F8FAFC] rounded-md whitespace-nowrap shrink-0"
              >
                Edit goal ({targetScore}/{maxExamMarks})
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
          <div className="md:col-span-5 space-y-2.5">
            <div className="flex items-baseline justify-between gap-2 tabular-nums">
              <div>
                <span className="font-mono text-2xl font-semibold text-[#0F172A]">
                  {mockProjection.source === 'none' ? '—' : mockProjection.projectedMarks}
                </span>
                <span className="text-xs text-[#64748B] font-mono"> / {targetScore} goal</span>
              </div>
              <span
                className={`text-xs font-mono font-semibold ${
                  mockProjection.source === 'none'
                    ? 'text-[#64748B]'
                    : mockProjection.gap === 0
                    ? 'text-[#15803D]'
                    : 'text-[#B45309]'
                }`}
              >
                {mockProjection.source === 'none'
                  ? `Goal: ${mockProjection.targetPct}%`
                  : mockProjection.gap === 0
                  ? 'Goal reached'
                  : `${mockProjection.gap} marks to go`}
              </span>
            </div>

            <div className="relative h-2.5 bg-[#F1F5F9] rounded-full overflow-hidden">
              <div
                className="h-full rounded-full transition-all"
                style={{
                  width: `${Math.min(100, mockProjection.avgPct)}%`,
                  backgroundColor: mockProjection.gap === 0 && mockProjection.source !== 'none' ? '#15803D' : '#1D4ED8',
                }}
              />
              <div
                className="absolute top-0 bottom-0 w-0.5 bg-[#0F172A]"
                style={{ left: `${Math.min(99, mockProjection.targetPct)}%` }}
                title={`Target: ${targetScore}/${maxExamMarks}`}
              />
            </div>
            <div className="flex justify-between text-[11px] font-mono text-[#64748B] tabular-nums">
              <span>0</span>
              <span>Target {mockProjection.targetPct}%</span>
              <span>{maxExamMarks}</span>
            </div>
          </div>

          <div className="md:col-span-7 grid grid-cols-1 sm:grid-cols-3 gap-3">
            {mockProjection.subjectGaps.map((item) => (
              <div
                key={item.subject}
                className="px-3.5 py-2.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#0F172A] truncate">{item.subject}</p>
                  <p className="text-[11px] text-[#64748B] tabular-nums">
                    {item.accuracy !== null ? `${item.accuracy}% acc` : 'No quizzes'}
                  </p>
                </div>
                <span className="font-mono text-xs font-semibold text-[#1D4ED8] tabular-nums shrink-0">
                  {mockProjection.source === 'none' || mockProjection.gap === 0
                    ? '—'
                    : `+${item.marksNeeded}`}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Automated Data-Driven Study Optimization Insights */}
      {insights.length > 0 && (
        <section className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-[#0F172A]">Recommended study adjustments</h2>
              <p className="text-xs text-[#64748B]">Generated automatically from your accuracy rates, solve speed, and logged hours</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('doubt-solver')}
              className="text-xs font-medium text-[#1D4ED8] hover:text-[#1E40AF] whitespace-nowrap shrink-0"
            >
              Ask Doubt Solver
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-[#F1F5F9]">
            {insights.map((item) => (
              <div key={item.id} className="p-5 flex items-start justify-between gap-4 border-b border-[#F1F5F9] last:border-b-0 md:[&:nth-last-child(-n+2)]:border-b-0">
                <div className="space-y-1 min-w-0">
                  <p className="text-sm font-semibold text-[#0F172A] flex items-center gap-1.5">
                    {item.severity === 'priority' && (
                      <AlertCircle className="w-4 h-4 text-[#B91C1C] shrink-0" />
                    )}
                    {item.severity === 'caution' && (
                      <Minus className="w-4 h-4 text-[#B45309] shrink-0" />
                    )}
                    {item.severity === 'positive' && (
                      <CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0" />
                    )}
                    <span className="truncate">{item.title}</span>
                  </p>
                  <p className="text-xs text-[#475569] leading-relaxed">{item.detail}</p>
                </div>
                {item.actionLabel && item.actionType && (
                  <button
                    type="button"
                    onClick={() => {
                      if (item.actionType === 'practice' && item.exam && item.subject && item.topic) {
                        onPracticeTopic(item.exam, item.subject, item.topic);
                      } else if (item.actionType === 'schedule' && item.exam && item.subject && item.topic) {
                        onScheduleQuickRevision(item.exam, item.subject, item.topic, item.detail);
                      } else {
                        onNavigate('study-log');
                      }
                    }}
                    className="text-xs font-semibold text-[#1D4ED8] hover:text-[#1E40AF] whitespace-nowrap shrink-0 pt-0.5"
                  >
                    {item.actionLabel}
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Bottom Row: Subject Mastery Table + Priority Weak Topics & Today's Tasks */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 space-y-6">
          {/* Subject Mastery Breakdown */}
          <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-[#0F172A]">Subject mastery</h2>
                <p className="text-xs text-[#64748B]">Hours logged, quiz accuracy, and pending planner tasks</p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('study-log')}
                className="text-xs font-medium text-[#1D4ED8] hover:text-[#1E40AF] whitespace-nowrap shrink-0"
              >
                Log hours
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[#E2E8F0] text-left text-xs font-medium text-[#64748B] bg-[#F8FAFC]">
                    <th className="px-5 py-3">Subject</th>
                    <th className="px-4 py-3 text-right">Hours</th>
                    <th className="px-4 py-3 text-right">Solved</th>
                    <th className="px-4 py-3 text-right">Accuracy</th>
                    <th className="px-4 py-3 text-right">Tasks</th>
                    <th className="px-5 py-3 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  {subjectSummaries.map((row) => (
                    <tr key={row.subject} className="hover:bg-[#F8FAFC] transition-colors">
                      <td className="px-5 py-3 font-medium text-[#0F172A]">{row.subject}</td>
                      <td className="px-4 py-3 text-right font-mono text-[#334155] tabular-nums">
                        {row.hours.toFixed(1)}h
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-[#334155] tabular-nums">
                        {row.questions}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-medium text-[#0F172A] tabular-nums">
                        {row.accuracy !== null ? `${row.accuracy}%` : '—'}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-[#475569] tabular-nums">
                        {row.completedTasks}/{row.completedTasks + row.pendingTasks}
                      </td>
                      <td className="px-5 py-3 text-right">
                        {row.status === 'Strong' && (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-[#15803D]">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Strong
                          </span>
                        )}
                        {row.status === 'Steady' && (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-[#B45309]">
                            <Minus className="w-3.5 h-3.5" />
                            Steady
                          </span>
                        )}
                        {row.status === 'Needs Focus' && (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-[#B91C1C]">
                            <AlertCircle className="w-3.5 h-3.5" />
                            Needs focus
                          </span>
                        )}
                        {row.status === 'No Data' && (
                          <span className="text-xs text-[#64748B]">No quizzes</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Today's Study Plan */}
          <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-[#0F172A]">Today's study plan</h2>
                <p className="text-xs text-[#64748B]">Check off completed sessions from your planner</p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('planner')}
                className="text-xs font-medium text-[#1D4ED8] hover:text-[#1E40AF] whitespace-nowrap shrink-0"
              >
                Open planner
              </button>
            </div>
            {todayTasks.length > 0 ? (
              <ul className="divide-y divide-[#F1F5F9]">
                {todayTasks.map((task) => (
                  <li key={task.id} className="px-5 py-3.5 flex items-start gap-3 hover:bg-[#F8FAFC] transition-colors">
                    <button
                      type="button"
                      onClick={() => onToggleTask(task)}
                      aria-label={task.status === 'completed' ? `Reopen ${task.title}` : `Complete ${task.title}`}
                      className="mt-0.5 text-[#475569] hover:text-[#1D4ED8] shrink-0"
                    >
                      {task.status === 'completed' ? (
                        <CheckCircle2 className="w-4 h-4 text-[#15803D]" />
                      ) : (
                        <Circle className="w-4 h-4" />
                      )}
                    </button>
                    <div className="flex-1 min-w-0">
                      <p
                        className={`text-sm font-medium ${
                          task.status === 'completed' ? 'line-through text-[#64748B]' : 'text-[#0F172A]'
                        }`}
                      >
                        {task.title}
                      </p>
                      <p className="text-xs text-[#64748B] mt-0.5 tabular-nums">
                        {task.exam} · {task.subject} · {task.topic} · {task.durationMinutes} min · {task.priority} priority
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="p-6 text-center space-y-2">
                <p className="text-sm text-[#475569]">No study blocks scheduled for today.</p>
                <button
                  type="button"
                  onClick={() => onNavigate('planner')}
                  className="text-xs font-semibold text-[#1D4ED8] hover:text-[#1E40AF]"
                >
                  Create or generate a personalized plan
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Priority Weak Topics */}
        <div className="lg:col-span-5 bg-white border border-[#E2E8F0] rounded-xl overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-[#0F172A]">Priority weak topics</h2>
              <p className="text-xs text-[#64748B]">Lowest accuracy chapters needing targeted revision</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('weak-topics')}
              className="text-xs font-medium text-[#1D4ED8] hover:text-[#1E40AF] whitespace-nowrap shrink-0"
            >
              View all
            </button>
          </div>
          {filteredTopics.length > 0 ? (
            <ul className="divide-y divide-[#F1F5F9] flex-1">
              {filteredTopics.slice(0, 6).map((item) => (
                <li key={item.key} className="px-5 py-4 flex items-center justify-between gap-4 hover:bg-[#F8FAFC] transition-colors">
                  <div className="min-w-0 space-y-1 flex-1">
                    <p className="text-sm font-medium text-[#0F172A] truncate">{item.topic}</p>
                    <p className="text-xs text-[#64748B] tabular-nums">
                      {item.exam} · {item.subject} · {item.correct}/{item.total} correct
                    </p>
                    <div className="w-full h-1.5 bg-[#F1F5F9] rounded-full overflow-hidden mt-1.5">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${Math.max(4, item.accuracy)}%`,
                          backgroundColor:
                            item.status === 'Weak' ? '#B91C1C' : item.status === 'Improving' ? '#B45309' : '#15803D',
                        }}
                      />
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-1.5 shrink-0">
                    <span
                      className={`font-mono text-sm font-semibold tabular-nums ${
                        item.status === 'Weak'
                          ? 'text-[#B91C1C]'
                          : item.status === 'Improving'
                          ? 'text-[#B45309]'
                          : 'text-[#15803D]'
                      }`}
                    >
                      {item.accuracy}%
                    </span>
                    <button
                      type="button"
                      onClick={() => onPracticeTopic(item.exam, item.subject, item.topic)}
                      className="text-xs font-medium text-[#1D4ED8] hover:text-[#1E40AF] whitespace-nowrap shrink-0"
                    >
                      Practice
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <div className="flex-1 p-8 flex flex-col items-center justify-center text-center space-y-2">
              <p className="text-sm font-medium text-[#0F172A]">No weak topics flagged yet</p>
              <p className="text-xs text-[#64748B] max-w-xs">
                As you answer questions in the Quiz Chatbot, chapters below 60% accuracy appear here automatically.
              </p>
            </div>
          )}
        </div>
      </section>

      {/* Parent / Mentor Weekly Digest Modal */}
      {showDigest && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 print:static print:bg-white print:p-0">
          <div className="w-full max-w-lg bg-white border border-[#E2E8F0] rounded-xl p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-[#0F172A]">Weekly Progress Digest</h3>
                <p className="text-xs text-[#64748B]">Shareable summary for parents or mentors · {profile.examTrack} Track</p>
              </div>
              <button
                type="button"
                onClick={() => setShowDigest(false)}
                className="text-[#64748B] hover:text-[#0F172A] p-1 print:hidden"
                aria-label="Close weekly digest"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]">
                <p className="text-[#64748B]">Study hours (7d)</p>
                <p className="font-mono text-lg font-semibold text-[#0F172A] tabular-nums">{weekly.thisWeekHours.toFixed(1)}h</p>
              </div>
              <div className="p-3 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]">
                <p className="text-[#64748B]">Quiz accuracy</p>
                <p className="font-mono text-lg font-semibold text-[#0F172A] tabular-nums">
                  {overallAccuracy !== null ? `${overallAccuracy}%` : '—'}
                </p>
              </div>
              <div className="p-3 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]">
                <p className="text-[#64748B]">Current streak</p>
                <p className="font-mono text-lg font-semibold text-[#0F172A] tabular-nums">{streak.currentStreak} days</p>
              </div>
              <div className="p-3 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]">
                <p className="text-[#64748B]">Latest mock</p>
                <p className="font-mono text-lg font-semibold text-[#0F172A] tabular-nums">
                  {latestMock ? `${latestMock.score}/${latestMock.maxScore}` : '—'}
                </p>
              </div>
            </div>

            <div className="text-xs text-[#334155] space-y-1">
              <p className="font-semibold text-[#0F172A]">Focus areas for next week</p>
              {weakTopics.length > 0 ? (
                <ul className="list-disc list-inside space-y-0.5">
                  {weakTopics.slice(0, 4).map((t) => (
                    <li key={t.key}>{t.subject}: {t.topic} ({t.accuracy}% accuracy)</li>
                  ))}
                </ul>
              ) : (
                <p className="text-[#64748B]">No weak topics below 60% flagged right now.</p>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E2E8F0] print:hidden">
              <button
                type="button"
                onClick={async () => {
                  const summary = [
                    `Pravaah Prep — Weekly Study Digest (${profile.displayName}, ${profile.examTrack})`,
                    `• Hours studied (last 7 days): ${weekly.thisWeekHours.toFixed(1)}h (daily target: ${profile.dailyTargetHours}h)`,
                    `• Quiz accuracy: ${overallAccuracy !== null ? `${overallAccuracy}% (${correctAttempts}/${totalAttempts})` : 'No quizzes yet'}`,
                    `• Current study streak: ${streak.currentStreak} day(s)`,
                    `• Latest mock test: ${latestMock ? `${latestMock.score}/${latestMock.maxScore}` : 'None yet'}`,
                    weakTopics.length > 0
                      ? `• Weak topics to prioritize: ${weakTopics.slice(0, 4).map((w) => `${w.topic} (${w.accuracy}%)`).join(', ')}`
                      : '• Weak topics: None flagged below 60%',
                  ].join('\n');
                  await navigator.clipboard.writeText(summary);
                  setDigestCopied(true);
                  setTimeout(() => setDigestCopied(false), 2000);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg"
              >
                {digestCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {digestCopied ? 'Copied summary' : 'Copy for email / WhatsApp'}
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#334155] border border-[#CBD5E1] rounded-lg hover:bg-[#F8FAFC]"
              >
                <Printer className="w-3.5 h-3.5" />
                Print
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Daily 5-Minute Warm-Up Modal */}
      {showWarmup && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 print:hidden">
          <div className="w-full max-w-2xl max-h-[85vh] overflow-y-auto bg-white border border-[#E2E8F0] rounded-xl p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-[#0F172A]">Daily 5-minute warm-up ({scoreScaleExam})</h3>
                <p className="text-xs text-[#64748B]">Lock in your momentum with 2 conceptual MCQs + 1 numerical problem</p>
              </div>
              <button
                type="button"
                onClick={() => setShowWarmup(false)}
                className="text-[#64748B] hover:text-[#0F172A] p-1"
                aria-label="Close warm-up"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {warmupLoading && (
              <div className="py-10 flex items-center justify-center gap-2 text-xs text-[#64748B]">
                <Loader2 className="w-4 h-4 animate-spin text-[#1D4ED8]" />
                Preparing your personalized warm-up set...
              </div>
            )}

            {warmupError && (
              <div className="p-3 text-xs text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-lg flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{warmupError}</span>
              </div>
            )}

            <div className="space-y-4">
              {warmupQuestions.map((q, idx) => {
                const picked = warmupAnswers[idx];
                const answered = picked !== undefined;
                return (
                  <div key={idx} className="p-4 border border-[#E2E8F0] rounded-lg space-y-2.5 bg-[#F8FAFC]/60">
                    <p className="text-[11px] font-medium text-[#64748B]">
                      Q{idx + 1} · {q.subject} · {q.topic} · {q.format === 'numerical' ? 'Numerical' : 'MCQ'}
                    </p>
                    <p className="text-sm font-medium text-[#0F172A]">{q.question}</p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {q.options.map((opt, optIdx) => {
                        const isRight = optIdx === q.correctIndex;
                        const isSel = optIdx === picked;
                        let cls = 'bg-white border-[#CBD5E1] text-[#0F172A] hover:border-[#1D4ED8]';
                        if (answered) {
                          if (isRight) cls = 'bg-[#F0FDF4] border-[#86EFAC] text-[#14532D]';
                          else if (isSel) cls = 'bg-[#FEF2F2] border-[#FCA5A5] text-[#7F1D1D]';
                          else cls = 'bg-white border-[#E2E8F0] text-[#64748B]';
                        }
                        return (
                          <button
                            key={optIdx}
                            type="button"
                            disabled={answered}
                            onClick={() => setWarmupAnswers((prev) => ({ ...prev, [idx]: optIdx }))}
                            className={`text-left px-3 py-2 text-xs rounded-lg border transition-colors ${cls}`}
                          >
                            <span className="font-mono font-semibold mr-1.5">{String.fromCharCode(65 + optIdx)}.</span>
                            {opt}
                          </button>
                        );
                      })}
                    </div>
                    {answered && (
                      <p className="text-xs text-[#334155] flex items-start gap-1.5 pt-1">
                        {picked === q.correctIndex ? (
                          <CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0 mt-0.5" />
                        ) : (
                          <XCircle className="w-4 h-4 text-[#B91C1C] shrink-0 mt-0.5" />
                        )}
                        <span>{q.explanation}</span>
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
