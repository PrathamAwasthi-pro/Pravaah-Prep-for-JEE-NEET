import {
  addDays,
  formatShortDate,
  formatWeekdayShort,
  getSubjectsForTrack,
  toLocalDateKey,
  type ExamTrack,
  type Subject,
} from './curriculum';
import type { QuizAttempt, StudyLog, StudyTask, TopicStat } from './types';

export interface DailyStudyPoint {
  date: string;
  label: string;
  shortDate: string;
  total: number;
  Physics: number;
  Chemistry: number;
  Mathematics: number;
  Biology: number;
  Polity: number;
  History: number;
  Geography: number;
  Economy: number;
  Environment: number;
  'Science & Tech': number;
  Ethics: number;
  CSAT: number;
  'Current Affairs': number;
}

export interface AccuracyTrendPoint {
  index: number;
  label: string;
  accuracy: number;
  rollingAccuracy: number;
  subject: Subject;
  topic: string;
  isCorrect: boolean;
}

export interface SubjectSummary {
  subject: Subject;
  hours: number;
  questions: number;
  correct: number;
  accuracy: number | null;
  pendingTasks: number;
  completedTasks: number;
  status: 'Strong' | 'Steady' | 'Needs Focus' | 'No Data';
}

export function buildDailyStudySeries(logs: StudyLog[], days: number): DailyStudyPoint[] {
  const today = toLocalDateKey();
  const map = new Map<string, DailyStudyPoint>();

  for (let i = days - 1; i >= 0; i--) {
    const date = addDays(today, -i);
    map.set(date, {
      date,
      label: days <= 7 ? formatWeekdayShort(date) : formatShortDate(date),
      shortDate: formatShortDate(date),
      total: 0,
      Physics: 0,
      Chemistry: 0,
      Mathematics: 0,
      Biology: 0,
      Polity: 0,
      History: 0,
      Geography: 0,
      Economy: 0,
      Environment: 0,
      'Science & Tech': 0,
      Ethics: 0,
      CSAT: 0,
      'Current Affairs': 0,
    });
  }

  for (const log of logs) {
    const bucket = map.get(log.date);
    if (!bucket) continue;
    bucket[log.subject] = Number((bucket[log.subject] + log.hours).toFixed(2));
    bucket.total = Number((bucket.total + log.hours).toFixed(2));
  }

  return Array.from(map.values());
}

export function buildAccuracyTrend(attempts: QuizAttempt[], maxPoints = 14): AccuracyTrendPoint[] {
  // attempts arrive newest-first; reverse to plot chronologically
  const recent = [...attempts].slice(0, maxPoints).reverse();
  let runningCorrect = 0;

  return recent.map((a, idx) => {
    if (a.isCorrect) runningCorrect += 1;
    const windowStart = Math.max(0, idx - 3);
    const windowSlice = recent.slice(windowStart, idx + 1);
    const windowCorrect = windowSlice.filter((item) => item.isCorrect).length;
    return {
      index: idx + 1,
      label: `Q${idx + 1}`,
      accuracy: Math.round((runningCorrect / (idx + 1)) * 100),
      rollingAccuracy: Math.round((windowCorrect / windowSlice.length) * 100),
      subject: a.subject,
      topic: a.topic,
      isCorrect: a.isCorrect,
    };
  });
}

export function buildTopicDiagnostics(attempts: QuizAttempt[]): TopicStat[] {
  const grouped = new Map<
    string,
    { exam: 'JEE' | 'NEET' | 'UPSC'; subject: Subject; topic: string; total: number; correct: number; timeSum: number }
  >();

  for (const a of attempts) {
    const key = `${a.exam}::${a.subject}::${a.topic}`;
    const existing = grouped.get(key);
    if (existing) {
      existing.total += 1;
      if (a.isCorrect) existing.correct += 1;
      existing.timeSum += a.timeSeconds;
    } else {
      grouped.set(key, {
        exam: a.exam,
        subject: a.subject,
        topic: a.topic,
        total: 1,
        correct: a.isCorrect ? 1 : 0,
        timeSum: a.timeSeconds,
      });
    }
  }

  return Array.from(grouped.entries())
    .map(([key, g]) => {
      const accuracy = Math.round((g.correct / g.total) * 100);
      const status: TopicStat['status'] = accuracy < 60 ? 'Weak' : accuracy < 80 ? 'Improving' : 'Strong';
      return {
        key,
        exam: g.exam,
        subject: g.subject,
        topic: g.topic,
        total: g.total,
        correct: g.correct,
        accuracy,
        avgTimeSeconds: Math.round(g.timeSum / g.total),
        status,
      };
    })
    .sort((a, b) => a.accuracy - b.accuracy || b.total - a.total);
}

export function buildSubjectSummaries(
  track: ExamTrack,
  logs: StudyLog[],
  attempts: QuizAttempt[],
  tasks: StudyTask[]
): SubjectSummary[] {
  const subjects = getSubjectsForTrack(track);
  return subjects.map((subject) => {
    const hours = Number(
      logs
        .filter((l) => l.subject === subject)
        .reduce((sum, l) => sum + l.hours, 0)
        .toFixed(1)
    );
    const subjAttempts = attempts.filter((a) => a.subject === subject);
    const questions = subjAttempts.length;
    const correct = subjAttempts.filter((a) => a.isCorrect).length;
    const accuracy = questions > 0 ? Math.round((correct / questions) * 100) : null;
    const pendingTasks = tasks.filter((t) => t.subject === subject && t.status === 'pending').length;
    const completedTasks = tasks.filter((t) => t.subject === subject && t.status === 'completed').length;

    let status: SubjectSummary['status'] = 'No Data';
    if (accuracy !== null) {
      status = accuracy >= 80 ? 'Strong' : accuracy >= 60 ? 'Steady' : 'Needs Focus';
    }

    return {
      subject,
      hours,
      questions,
      correct,
      accuracy,
      pendingTasks,
      completedTasks,
      status,
    };
  });
}

export function computeWeeklyDelta(logs: StudyLog[]): {
  thisWeekHours: number;
  prevWeekHours: number;
  dailyAvg: number;
  deltaPct: number | null;
} {
  const today = toLocalDateKey();
  const weekStart = addDays(today, -6);
  const prevStart = addDays(today, -13);
  const prevEnd = addDays(today, -7);

  let thisWeek = 0;
  let prevWeek = 0;
  for (const log of logs) {
    if (log.date >= weekStart && log.date <= today) thisWeek += log.hours;
    else if (log.date >= prevStart && log.date <= prevEnd) prevWeek += log.hours;
  }

  thisWeek = Number(thisWeek.toFixed(1));
  prevWeek = Number(prevWeek.toFixed(1));
  const dailyAvg = Number((thisWeek / 7).toFixed(1));
  const deltaPct = prevWeek > 0 ? Math.round(((thisWeek - prevWeek) / prevWeek) * 100) : null;

  return { thisWeekHours: thisWeek, prevWeekHours: prevWeek, dailyAvg, deltaPct };
}

export function computePreparationProgressScore(
  weeklyHours: number,
  dailyTargetHours: number,
  quizAccuracy: number | null,
  tasksCompleted: number,
  totalTasks: number
): number {
  const targetWeekly = Math.max(7, dailyTargetHours * 7);
  const consistencyScore = Math.min(100, (weeklyHours / targetWeekly) * 100);
  const accuracyScore = quizAccuracy ?? 0;
  const taskScore = totalTasks > 0 ? Math.min(100, (tasksCompleted / totalTasks) * 100) : Math.min(100, tasksCompleted * 10);
  const weighted = consistencyScore * 0.4 + accuracyScore * 0.4 + taskScore * 0.2;
  return Number(Math.max(0, Math.min(100, weighted)).toFixed(1));
}

export interface OptimizationInsight {
  id: string;
  severity: 'priority' | 'caution' | 'positive';
  title: string;
  detail: string;
  actionLabel?: string;
  actionType?: 'practice' | 'schedule' | 'log';
  exam?: 'JEE' | 'NEET' | 'UPSC';
  subject?: Subject;
  topic?: string;
}

export function buildOptimizationInsights(
  track: ExamTrack,
  dailyTargetHours: number,
  logs: StudyLog[],
  attempts: QuizAttempt[],
  topicStats: TopicStat[]
): OptimizationInsight[] {
  const insights: OptimizationInsight[] = [];
  const today = toLocalDateKey();
  const subjects = getSubjectsForTrack(track);
  const weekly = computeWeeklyDelta(logs);

  const weakTopics = topicStats.filter((t) => t.status === 'Weak');
  if (weakTopics.length > 0) {
    const worst = weakTopics[0];
    insights.push({
      id: `weak-${worst.key}`,
      severity: 'priority',
      title: `Priority gap: ${worst.topic} (${worst.accuracy}% accuracy)`,
      detail: `You answered ${worst.correct}/${worst.total} correctly in ${worst.exam} ${worst.subject}. Schedule a 60-min focused revision block and drill 5 concept MCQs before moving ahead.`,
      actionLabel: 'Drill topic',
      actionType: 'practice',
      exam: worst.exam,
      subject: worst.subject,
      topic: worst.topic,
    });
  }

  // Slowest topic warning (avg solve time > 90s)
  const slowTopics = [...topicStats]
    .filter((t) => t.total >= 2 && t.avgTimeSeconds >= 90)
    .sort((a, b) => b.avgTimeSeconds - a.avgTimeSeconds);
  if (slowTopics.length > 0) {
    const slow = slowTopics[0];
    insights.push({
      id: `slow-${slow.key}`,
      severity: 'caution',
      title: `Pacing alert: ${slow.topic} (${slow.avgTimeSeconds}s avg/question)`,
      detail: `Average solve time exceeds 90s in ${slow.subject}. Practice shortcut methods and timed sets to protect exam speed.`,
      actionLabel: 'Schedule drill',
      actionType: 'schedule',
      exam: slow.exam,
      subject: slow.subject,
      topic: slow.topic,
    });
  }

  // Neglected subject over last 7 days
  const weekStart = addDays(today, -6);
  const weekLogs = logs.filter((l) => l.date >= weekStart && l.date <= today);
  if (weekLogs.length > 0) {
    const hoursBySubj = subjects.map((s) => ({
      subject: s,
      hours: weekLogs.filter((l) => l.subject === s).reduce((sum, l) => sum + l.hours, 0),
    }));
    const neglected = hoursBySubj.sort((a, b) => a.hours - b.hours)[0];
    if (neglected && neglected.hours < dailyTargetHours * 0.6) {
      insights.push({
        id: `balance-${neglected.subject}`,
        severity: 'caution',
        title: `Subject balance: ${neglected.subject} has ${neglected.hours.toFixed(1)}h this week`,
        detail: `Allocate at least one dedicated block to ${neglected.subject} in the next 48 hours to avoid last-week backlogs.`,
        actionLabel: 'Log hours',
        actionType: 'log',
      });
    }
  }

  // Positive momentum check
  if (weekly.dailyAvg >= dailyTargetHours && logs.length > 0) {
    insights.push({
      id: 'pace-positive',
      severity: 'positive',
      title: `Target pace met: ${weekly.dailyAvg.toFixed(1)}h/day average`,
      detail: `Your 7-day rolling average meets or beats your ${dailyTargetHours}h daily goal. Keep consolidating strong chapters with spaced mock reviews.`,
    });
  } else if (attempts.length >= 4 && topicStats.some((t) => t.status === 'Strong')) {
    const strongest = [...topicStats].sort((a, b) => b.accuracy - a.accuracy)[0];
    insights.push({
      id: `strong-${strongest.key}`,
      severity: 'positive',
      title: `Stronghold: ${strongest.topic} (${strongest.accuracy}%)`,
      detail: `Maintain accuracy in ${strongest.subject} with a quick weekly mixed quiz while redirecting study hours toward weak areas.`,
    });
  }

  return insights.slice(0, 4);
}

export interface HeatmapCell {
  date: string;
  hours: number;
  level: 0 | 1 | 2 | 3 | 4;
}

export function buildStreakHeatmap(logs: StudyLog[], days = 84): {
  cells: HeatmapCell[];
  currentStreak: number;
  longestStreak: number;
} {
  const today = toLocalDateKey();
  const hoursByDate = new Map<string, number>();
  for (const log of logs) {
    hoursByDate.set(log.date, Number(((hoursByDate.get(log.date) || 0) + log.hours).toFixed(2)));
  }

  const cells: HeatmapCell[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const date = addDays(today, -i);
    const hours = hoursByDate.get(date) || 0;
    const level: 0 | 1 | 2 | 3 | 4 =
      hours === 0 ? 0 : hours < 1.5 ? 1 : hours < 3 ? 2 : hours < 5 ? 3 : 4;
    cells.push({ date, hours, level });
  }

  let currentStreak = 0;
  for (let i = cells.length - 1; i >= 0; i--) {
    if (cells[i].hours > 0) currentStreak += 1;
    else if (i === cells.length - 1) continue; // Allow today not yet logged
    else break;
  }

  let longestStreak = 0;
  let running = 0;
  for (const c of cells) {
    if (c.hours > 0) {
      running += 1;
      if (running > longestStreak) longestStreak = running;
    } else {
      running = 0;
    }
  }

  return { cells, currentStreak, longestStreak };
}

export function daysUntilDate(targetDate?: string): number | null {
  if (!targetDate || !/^\d{4}-\d{2}-\d{2}$/.test(targetDate)) return null;
  const [y, m, d] = targetDate.split('-').map(Number);
  const target = new Date(y, m - 1, d);
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.ceil((target.getTime() - todayStart.getTime()) / (1000 * 60 * 60 * 24));
}

export function downloadStudyAnalyticsCsv(
  logs: StudyLog[],
  topicStats: TopicStat[],
  filename = 'pravaah-prep-report.csv'
): void {
  const escape = (val: string | number) => `"${String(val).replace(/"/g, '""')}"`;
  const lines: string[] = [
    'Section,Date/Exam,Subject,Topic,Metric A,Metric B,Notes',
    ...logs.map((l) =>
      [
        'StudyLog',
        l.date,
        l.subject,
        l.topic,
        `${l.hours}h`,
        l.exam,
        l.notes,
      ]
        .map(escape)
        .join(',')
    ),
    ...topicStats.map((t) =>
      [
        'TopicAccuracy',
        t.exam,
        t.subject,
        t.topic,
        `${t.accuracy}%`,
        `${t.correct}/${t.total}`,
        `${t.status} · avg ${t.avgTimeSeconds}s`,
      ]
        .map(escape)
        .join(',')
    ),
  ];

  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
