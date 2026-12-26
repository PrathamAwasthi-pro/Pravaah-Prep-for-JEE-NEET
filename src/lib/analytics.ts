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
    { exam: 'JEE' | 'NEET'; subject: Subject; topic: string; total: number; correct: number; timeSum: number }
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
