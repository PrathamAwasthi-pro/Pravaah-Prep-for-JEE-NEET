import { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Circle,
  Minus,
  TrendingDown,
  TrendingUp,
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
  buildSubjectSummaries,
  computeWeeklyDelta,
} from '../lib/analytics';
import { getSubjectsForTrack, SUBJECT_COLORS, toLocalDateKey, type ExamType, type Subject } from '../lib/curriculum';
import type { AppView, QuizAttempt, StudyLog, StudyTask, TopicStat, UserProfile } from '../lib/types';

interface AnalyticsDashboardProps {
  profile: UserProfile;
  tasks: StudyTask[];
  logs: StudyLog[];
  attempts: QuizAttempt[];
  topicStats: TopicStat[];
  onNavigate: (view: AppView) => void;
  onPracticeTopic: (exam: ExamType, subject: Subject, topic: string) => void;
  onScheduleQuickRevision: (exam: ExamType, subject: Subject, topic: string, note: string) => Promise<void>;
  onToggleTask: (task: StudyTask) => Promise<void>;
  onLoadSampleData: () => Promise<void>;
  seeding: boolean;
}

export function AnalyticsDashboard({
  profile,
  tasks,
  logs,
  attempts,
  topicStats,
  onNavigate,
  onPracticeTopic,
  onScheduleQuickRevision,
  onToggleTask,
  onLoadSampleData,
  seeding,
}: AnalyticsDashboardProps) {
  const [rangeDays, setRangeDays] = useState<7 | 14>(7);
  const [examFilter, setExamFilter] = useState<'All' | ExamType>('All');
  const today = toLocalDateKey();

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

  const subjects = getSubjectsForTrack(profile.examTrack);
  const totalAttempts = filteredAttempts.length;
  const correctAttempts = filteredAttempts.filter((a) => a.isCorrect).length;
  const overallAccuracy = totalAttempts > 0 ? Math.round((correctAttempts / totalAttempts) * 100) : null;
  const weakTopics = filteredTopics.filter((t) => t.status === 'Weak');
  const todayTasks = tasks.filter((t) => t.plannedDate === today).slice(0, 5);
  const isEmpty = logs.length === 0 && attempts.length === 0 && tasks.length === 0;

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
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 bg-[#F1F5F9] rounded-lg">
          {(['All', 'JEE', 'NEET'] as const).map((option) => (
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

        <div className="text-xs text-[#64748B] tabular-nums">
          Daily target: <span className="font-mono font-medium text-[#0F172A]">{profile.dailyTargetHours}h</span>
          <span aria-hidden="true" className="mx-2 text-[#CBD5E1]">·</span>
          Track: <span className="font-medium text-[#0F172A]">{profile.examTrack}</span>
        </div>
      </div>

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
    </div>
  );
}
