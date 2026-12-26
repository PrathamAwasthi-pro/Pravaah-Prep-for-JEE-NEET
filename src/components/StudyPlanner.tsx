import { useMemo, useState } from 'react';
import {
  AlertCircle,
  Bell,
  CalendarPlus,
  CheckCircle2,
  Circle,
  Clock,
  Download,
  Loader2,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  addDays,
  formatShortDate,
  getDefaultExamForTrack,
  getSubjectsForTrack,
  SUBJECTS_BY_EXAM,
  TOPICS_BY_SUBJECT,
  toLocalDateKey,
  type ExamType,
  type Subject,
  type TaskPriority,
} from '../lib/curriculum';
import type { GeneratedPlanTask, StudyLog, StudyTask, TopicStat, UserProfile } from '../lib/types';

interface StudyPlannerProps {
  profile: UserProfile;
  tasks: StudyTask[];
  logs?: StudyLog[];
  weakTopics: TopicStat[];
  onCreateTask: (input: {
    title: string;
    exam: ExamType;
    subject: Subject;
    topic: string;
    plannedDate: string;
    durationMinutes: number;
    priority: TaskPriority;
    notes: string;
  }) => Promise<void>;
  onCreateTasksBatch: (
    items: Array<{
      title: string;
      exam: ExamType;
      subject: Subject;
      topic: string;
      plannedDate: string;
      durationMinutes: number;
      priority: TaskPriority;
      notes: string;
    }>
  ) => Promise<void>;
  onUpdateTask: (
    taskId: string,
    patch: {
      title: string;
      exam: ExamType;
      subject: Subject;
      topic: string;
      plannedDate: string;
      durationMinutes: number;
      priority: TaskPriority;
      notes: string;
    }
  ) => Promise<void>;
  onToggleTask: (task: StudyTask) => Promise<void>;
  onDeleteTask: (taskId: string) => Promise<void>;
  onLogTaskHours: (task: StudyTask) => Promise<void>;
  openNewTrigger: number;
}

export function StudyPlanner({
  profile,
  tasks,
  logs = [],
  weakTopics,
  onCreateTask,
  onCreateTasksBatch,
  onUpdateTask,
  onToggleTask,
  onDeleteTask,
  onLogTaskHours,
  openNewTrigger,
}: StudyPlannerProps) {
  const today = toLocalDateKey();
  const [statusFilter, setStatusFilter] = useState<'all' | 'today' | 'upcoming' | 'completed'>('all');
  const [subjectFilter, setSubjectFilter] = useState<'All' | Subject>('All');
  const [searchQuery, setSearchQuery] = useState('');

  // Form state
  const [showForm, setShowForm] = useState(false);
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const defaultExam = getDefaultExamForTrack(profile.examTrack);
  const defaultSubject = SUBJECTS_BY_EXAM[defaultExam][0];
  const [exam, setExam] = useState<ExamType>(defaultExam);
  const [subject, setSubject] = useState<Subject>(defaultSubject);
  const [topic, setTopic] = useState(TOPICS_BY_SUBJECT[defaultSubject][0]);
  const [plannedDate, setPlannedDate] = useState(today);
  const [durationMinutes, setDurationMinutes] = useState(60);
  const [priority, setPriority] = useState<TaskPriority>('High');
  const [notes, setNotes] = useState('');
  const [formSaving, setFormSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // AI plan generator state
  const [showGenerator, setShowGenerator] = useState(false);
  const [focusNote, setFocusNote] = useState('');
  const [planLoading, setPlanLoading] = useState(false);
  const [planError, setPlanError] = useState<string | null>(null);
  const [previewPlan, setPreviewPlan] = useState<GeneratedPlanTask[] | null>(null);
  const [committingPlan, setCommittingPlan] = useState(false);
  const [rescheduling, setRescheduling] = useState(false);
  const [remindersEnabled, setRemindersEnabled] = useState(false);
  const [reminderNotice, setReminderNotice] = useState<string | null>(null);
  const [loggedTaskIds, setLoggedTaskIds] = useState<Set<string>>(new Set());

  const [lastTrigger, setLastTrigger] = useState(openNewTrigger);
  if (openNewTrigger !== lastTrigger) {
    setLastTrigger(openNewTrigger);
    setEditingTaskId(null);
    setTitle('');
    setNotes('');
    setPlannedDate(today);
    setShowForm(true);
    setShowGenerator(false);
  }

  const subjects = getSubjectsForTrack(profile.examTrack);

  const filteredTasks = useMemo(() => {
    return tasks.filter((t) => {
      if (statusFilter === 'today' && t.plannedDate !== today) return false;
      if (statusFilter === 'upcoming' && (t.plannedDate <= today || t.status === 'completed')) return false;
      if (statusFilter === 'completed' && t.status !== 'completed') return false;
      if (subjectFilter !== 'All' && t.subject !== subjectFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        if (
          !t.title.toLowerCase().includes(q) &&
          !t.topic.toLowerCase().includes(q) &&
          !t.subject.toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [tasks, statusFilter, subjectFilter, searchQuery, today]);

  const startEdit = (task: StudyTask) => {
    if (task.status === 'completed') return;
    setEditingTaskId(task.id);
    setTitle(task.title);
    setExam(task.exam);
    setSubject(task.subject);
    setTopic(task.topic);
    setPlannedDate(task.plannedDate);
    setDurationMinutes(task.durationMinutes);
    setPriority(task.priority);
    setNotes(task.notes);
    setShowForm(true);
    setShowGenerator(false);
    setFormError(null);
  };

  const resetForm = () => {
    setEditingTaskId(null);
    setTitle('');
    setNotes('');
    setPlannedDate(today);
    setDurationMinutes(60);
    setPriority('Medium');
    setFormError(null);
    setShowForm(false);
  };

  const handleSaveTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setFormError('Please enter a study task title.');
      return;
    }
    setFormSaving(true);
    setFormError(null);
    try {
      const payload = {
        title: title.trim(),
        exam,
        subject,
        topic: topic.trim() || TOPICS_BY_SUBJECT[subject][0],
        plannedDate,
        durationMinutes: Math.max(10, Math.min(480, Math.round(durationMinutes))),
        priority,
        notes: notes.trim(),
      };
      if (editingTaskId) {
        await onUpdateTask(editingTaskId, payload);
      } else {
        await onCreateTask(payload);
      }
      resetForm();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save task.');
    } finally {
      setFormSaving(false);
    }
  };

  const handleGeneratePlan = async () => {
    setPlanLoading(true);
    setPlanError(null);
    setPreviewPlan(null);
    try {
      const res = await fetch('/api/planner/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          examTrack: profile.examTrack,
          dailyTargetHours: profile.dailyTargetHours,
          startDate: today,
          weakTopics: weakTopics.slice(0, 6).map((w) => ({
            exam: w.exam,
            subject: w.subject,
            topic: w.topic,
            accuracy: w.accuracy,
          })),
          focusNote: focusNote.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to generate personalized study plan.');
      }
      setPreviewPlan(data.tasks as GeneratedPlanTask[]);
    } catch (err) {
      setPlanError(err instanceof Error ? err.message : 'Could not reach planner service.');
    } finally {
      setPlanLoading(false);
    }
  };

  const commitPreviewPlan = async () => {
    if (!previewPlan || previewPlan.length === 0) return;
    setCommittingPlan(true);
    setPlanError(null);
    try {
      await onCreateTasksBatch(
        previewPlan.map((t) => ({
          title: t.title,
          exam: t.exam,
          subject: t.subject,
          topic: t.topic,
          plannedDate: addDays(today, t.dayOffset),
          durationMinutes: t.durationMinutes,
          priority: t.priority,
          notes: t.notes,
        }))
      );
      setPreviewPlan(null);
      setShowGenerator(false);
      setFocusNote('');
    } catch (err) {
      setPlanError(err instanceof Error ? err.message : 'Unable to save generated plan.');
    } finally {
      setCommittingPlan(false);
    }
  };

  const totalPendingMins = tasks
    .filter((t) => t.status === 'pending' && t.plannedDate === today)
    .reduce((sum, t) => sum + t.durationMinutes, 0);
  const completedCount = tasks.filter((t) => t.status === 'completed').length;

  const weekStart = addDays(today, -6);
  const weeklyTasks = useMemo(
    () => tasks.filter((t) => t.plannedDate >= weekStart && t.plannedDate <= today),
    [tasks, weekStart, today]
  );
  const weeklyPlannedHours = useMemo(
    () => weeklyTasks.reduce((sum, t) => sum + t.durationMinutes, 0) / 60,
    [weeklyTasks]
  );
  const weeklyLoggedHours = useMemo(
    () =>
      logs
        .filter((l) => l.date >= weekStart && l.date <= today)
        .reduce((sum, l) => sum + l.hours, 0),
    [logs, weekStart, today]
  );
  const weeklyCompletionRate = useMemo(() => {
    if (weeklyTasks.length === 0) return null;
    const done = weeklyTasks.filter((t) => t.status === 'completed').length;
    return Math.round((done / weeklyTasks.length) * 100);
  }, [weeklyTasks]);

  const overdueTasks = useMemo(
    () =>
      tasks
        .filter((t) => t.status === 'pending' && t.plannedDate < today)
        .sort((a, b) => a.plannedDate.localeCompare(b.plannedDate)),
    [tasks, today]
  );

  const handleRescheduleOverdue = async () => {
    if (overdueTasks.length === 0) return;
    setRescheduling(true);
    try {
      // Spread overdue tasks across upcoming days without overloading any single day
      const dailyCapMins = Math.max(60, Math.round(profile.dailyTargetHours * 60));
      const dayLoad: Record<string, number> = {};
      tasks
        .filter((t) => t.status === 'pending' && t.plannedDate >= today)
        .forEach((t) => {
          dayLoad[t.plannedDate] = (dayLoad[t.plannedDate] ?? 0) + t.durationMinutes;
        });

      for (const task of overdueTasks) {
        let offset = 0;
        let chosenDate = today;
        while (offset < 14) {
          const candidate = addDays(today, offset);
          const load = dayLoad[candidate] ?? 0;
          if (load + task.durationMinutes <= dailyCapMins || offset === 13) {
            chosenDate = candidate;
            break;
          }
          offset += 1;
        }
        dayLoad[chosenDate] = (dayLoad[chosenDate] ?? 0) + task.durationMinutes;
        await onUpdateTask(task.id, {
          title: task.title,
          exam: task.exam,
          subject: task.subject,
          topic: task.topic,
          plannedDate: chosenDate,
          durationMinutes: task.durationMinutes,
          priority: task.priority,
          notes: task.notes,
        });
      }
    } finally {
      setRescheduling(false);
    }
  };

  const handleExportIcs = () => {
    const pending = tasks.filter((t) => t.status === 'pending');
    if (pending.length === 0) return;
    const esc = (s: string) => s.replace(/[,;\\]/g, '\\$&').replace(/\n/g, '\\n');
    const lines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Pravaah Prep//Study Planner//EN',
      'CALSCALE:GREGORIAN',
    ];
    pending.forEach((t, idx) => {
      const compactDate = t.plannedDate.replace(/-/g, '');
      const startHour = 9 + (idx % 8);
      const endTotalMins = startHour * 60 + t.durationMinutes;
      const endH = Math.min(23, Math.floor(endTotalMins / 60));
      const endM = endTotalMins % 60;
      const dtStart = `${compactDate}T${String(startHour).padStart(2, '0')}0000`;
      const dtEnd = `${compactDate}T${String(endH).padStart(2, '0')}${String(endM).padStart(2, '0')}00`;
      lines.push(
        'BEGIN:VEVENT',
        `UID:${t.id}@pravaahprep.local`,
        `DTSTART:${dtStart}`,
        `DTEND:${dtEnd}`,
        `SUMMARY:${esc(`[${t.exam}] ${t.title}`)}`,
        `DESCRIPTION:${esc(`${t.subject} - ${t.topic}${t.notes ? ` | ${t.notes}` : ''}`)}`,
        'BEGIN:VALARM',
        'TRIGGER:-PT15M',
        'ACTION:DISPLAY',
        `DESCRIPTION:${esc(`Study block: ${t.title}`)}`,
        'END:VALARM',
        'END:VEVENT'
      );
    });
    lines.push('END:VCALENDAR');
    const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pravaah-study-plan-${today}.ics`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleToggleReminders = async () => {
    if (remindersEnabled) {
      setRemindersEnabled(false);
      setReminderNotice(null);
      return;
    }
    const todayPending = tasks.filter((t) => t.status === 'pending' && t.plannedDate === today).length;
    if (typeof window !== 'undefined' && 'Notification' in window) {
      const perm =
        Notification.permission === 'granted'
          ? 'granted'
          : await Notification.requestPermission();
      if (perm === 'granted') {
        setRemindersEnabled(true);
        setReminderNotice(`Reminders active (${todayPending} task${todayPending === 1 ? '' : 's'} due today).`);
        new Notification('Pravaah Prep Reminders Active', {
          body: todayPending > 0 ? `You have ${todayPending} pending study block(s) today.` : 'No pending tasks today.',
        });
        return;
      }
    }
    setRemindersEnabled(true);
    setReminderNotice(`In-app reminder active (${todayPending} pending today). Enable browser notifications for pop-ups.`);
  };

  return (
    <div className="space-y-6">
      {reminderNotice && (
        <div className="px-4 py-2 text-xs font-medium text-[#1E40AF] bg-[#EFF6FF] border border-[#BFDBFE] rounded-lg flex items-center justify-between gap-2">
          <span>{reminderNotice}</span>
          <button
            type="button"
            onClick={() => setReminderNotice(null)}
            className="text-[#1D4ED8] hover:text-[#1E3A8A]"
            aria-label="Dismiss reminder notice"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Header action bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="text-xs text-[#64748B] tabular-nums">
          Today remaining:{' '}
          <span className="font-mono font-semibold text-[#0F172A]">
            {(totalPendingMins / 60).toFixed(1)}h
          </span>
          <span aria-hidden="true" className="mx-2 text-[#CBD5E1]">·</span>
          Completed:{' '}
          <span className="font-mono font-semibold text-[#0F172A]">
            {completedCount}/{tasks.length}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void handleToggleReminders()}
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border rounded-lg transition-colors whitespace-nowrap shrink-0 ${
              remindersEnabled
                ? 'text-[#1D4ED8] bg-[#EFF6FF] border-[#BFDBFE]'
                : 'text-[#334155] bg-white border-[#CBD5E1] hover:bg-[#F8FAFC]'
            }`}
          >
            <Bell className="w-3.5 h-3.5" />
            {remindersEnabled ? 'Reminders on' : 'Reminders'}
          </button>
          <button
            type="button"
            onClick={handleExportIcs}
            disabled={tasks.filter((t) => t.status === 'pending').length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#334155] bg-white border border-[#CBD5E1] hover:bg-[#F8FAFC] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            Export .ics
          </button>
          <button
            type="button"
            onClick={() => {
              setShowGenerator((v) => !v);
              setShowForm(false);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#0F172A] bg-white border border-[#CBD5E1] hover:bg-[#F8FAFC] rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <CalendarPlus className="w-3.5 h-3.5" />
            Generate 7-day plan
          </button>
          <button
            type="button"
            onClick={() => {
              setEditingTaskId(null);
              setShowForm((v) => !v);
              setShowGenerator(false);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Add task
          </button>
        </div>
      </div>

      {/* Personalized AI Plan Generator */}
      {showGenerator && (
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-4">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1">
              <h2 className="text-base font-semibold text-[#0F172A]">Personalized 7-day study plan</h2>
              <p className="text-xs text-[#475569]">
                Builds a balanced {profile.examTrack} schedule around your {profile.dailyTargetHours}h daily target and{' '}
                {weakTopics.length > 0 ? `${weakTopics.length} flagged weak topics.` : 'high-weightage chapters.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowGenerator(false)}
              className="text-[#64748B] hover:text-[#0F172A] p-1"
              aria-label="Close generator"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              value={focusNote}
              onChange={(e) => setFocusNote(e.target.value)}
              maxLength={300}
              placeholder="Optional focus (e.g., prioritize Organic Chemistry & full-length Sunday mock)..."
              className="flex-1 h-10 px-3.5 text-sm bg-white border border-[#CBD5E1] rounded-lg text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8]"
            />
            <button
              type="button"
              onClick={handleGeneratePlan}
              disabled={planLoading}
              className="inline-flex items-center justify-center gap-2 h-10 px-5 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              {planLoading && <Loader2 className="w-4 h-4 animate-spin" />}
              {planLoading ? 'Building plan...' : 'Generate schedule'}
            </button>
          </div>

          {planError && (
            <div className="p-3 text-xs text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-lg flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{planError}</span>
            </div>
          )}

          {previewPlan && (
            <div className="space-y-3 pt-3 border-t border-[#E2E8F0]">
              <div className="flex items-center justify-between gap-4">
                <p className="text-xs font-medium text-[#334155]">
                  Preview: {previewPlan.length} study blocks starting {formatShortDate(today)}
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPreviewPlan(null)}
                    className="px-3 py-1.5 text-xs font-medium text-[#475569] hover:text-[#0F172A]"
                  >
                    Discard
                  </button>
                  <button
                    type="button"
                    onClick={commitPreviewPlan}
                    disabled={committingPlan}
                    className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold text-white bg-[#15803D] hover:bg-[#166534] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0"
                  >
                    {committingPlan && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    Save to planner
                  </button>
                </div>
              </div>

              <div className="max-h-72 overflow-y-auto divide-y divide-[#F1F5F9] border border-[#E2E8F0] rounded-lg">
                {previewPlan.map((item, idx) => (
                  <div key={idx} className="px-4 py-2.5 flex items-center justify-between gap-4 text-xs">
                    <div className="min-w-0">
                      <p className="font-medium text-[#0F172A] truncate">{item.title}</p>
                      <p className="text-[#64748B]">
                        {formatShortDate(addDays(today, item.dayOffset))} · {item.exam} · {item.subject} · {item.topic}
                      </p>
                    </div>
                    <span className="font-mono text-[#475569] shrink-0 tabular-nums">
                      {item.durationMinutes} min · {item.priority}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Create / Edit Task Form */}
      {showForm && (
        <form onSubmit={handleSaveTask} className="bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-[#0F172A]">
              {editingTaskId ? 'Edit study task' : 'Add study task'}
            </h2>
            <button
              type="button"
              onClick={resetForm}
              className="text-[#64748B] hover:text-[#0F172A] p-1"
              aria-label="Close form"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {formError && (
            <p className="text-xs text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] px-3 py-2 rounded-lg">
              {formError}
            </p>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <label className="md:col-span-2 space-y-1">
              <span className="block text-xs font-medium text-[#475569]">Task title</span>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={140}
                placeholder="e.g., Solve 25 Electrostatics numericals from PYQ set"
                className="w-full h-10 px-3 text-sm bg-white border border-[#CBD5E1] rounded-lg text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8]"
              />
            </label>

            <label className="space-y-1">
              <span className="block text-xs font-medium text-[#475569]">Exam</span>
              <select
                value={exam}
                onChange={(e) => {
                  const next = e.target.value as ExamType;
                  setExam(next);
                  const allowed = SUBJECTS_BY_EXAM[next];
                  if (!allowed.includes(subject)) {
                    setSubject(allowed[0]);
                    setTopic(TOPICS_BY_SUBJECT[allowed[0]][0]);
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

            <label className="space-y-1">
              <span className="block text-xs font-medium text-[#475569]">Topic</span>
              <select
                value={TOPICS_BY_SUBJECT[subject].includes(topic) ? topic : '__other__'}
                onChange={(e) => {
                  if (e.target.value !== '__other__') setTopic(e.target.value);
                }}
                className="w-full h-10 px-3 text-sm bg-white border border-[#CBD5E1] rounded-lg text-[#0F172A]"
              >
                {TOPICS_BY_SUBJECT[subject].map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </label>

            <div className="grid grid-cols-3 gap-2">
              <label className="space-y-1 col-span-1">
                <span className="block text-xs font-medium text-[#475569]">Date</span>
                <input
                  type="date"
                  value={plannedDate}
                  onChange={(e) => setPlannedDate(e.target.value)}
                  className="w-full h-10 px-2 text-xs bg-white border border-[#CBD5E1] rounded-lg text-[#0F172A]"
                />
              </label>
              <label className="space-y-1 col-span-1">
                <span className="block text-xs font-medium text-[#475569]">Minutes</span>
                <input
                  type="number"
                  min={10}
                  max={480}
                  step={5}
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(Number(e.target.value))}
                  className="w-full h-10 px-2.5 text-sm font-mono bg-white border border-[#CBD5E1] rounded-lg text-[#0F172A] tabular-nums"
                />
              </label>
              <label className="space-y-1 col-span-1">
                <span className="block text-xs font-medium text-[#475569]">Priority</span>
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as TaskPriority)}
                  className="w-full h-10 px-2 text-xs bg-white border border-[#CBD5E1] rounded-lg text-[#0F172A]"
                >
                  <option value="High">High</option>
                  <option value="Medium">Medium</option>
                  <option value="Low">Low</option>
                </select>
              </label>
            </div>

            <label className="md:col-span-2 space-y-1">
              <span className="block text-xs font-medium text-[#475569]">Notes (optional)</span>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                maxLength={500}
                placeholder="Key chapters, page numbers, or practice targets"
                className="w-full h-10 px-3 text-sm bg-white border border-[#CBD5E1] rounded-lg text-[#0F172A]"
              />
            </label>
          </div>

          <div className="flex justify-end gap-2.5 pt-1">
            <button
              type="button"
              onClick={resetForm}
              className="px-4 py-2 text-xs font-medium text-[#475569] hover:text-[#0F172A]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={formSaving}
              className="px-5 py-2 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-60 rounded-lg transition-colors"
            >
              {formSaving ? 'Saving...' : editingTaskId ? 'Update task' : 'Save task'}
            </button>
          </div>
        </form>
      )}

      {/* Adaptive Weekly Review & Overdue Rescheduler */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl px-5 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-6 gap-y-2 flex-1">
          <div>
            <p className="text-[11px] font-medium text-[#64748B]">7-day planned</p>
            <p className="font-mono text-sm font-semibold text-[#0F172A] tabular-nums">
              {weeklyPlannedHours.toFixed(1)}h
            </p>
          </div>
          <div>
            <p className="text-[11px] font-medium text-[#64748B]">7-day logged</p>
            <p className="font-mono text-sm font-semibold text-[#0F172A] tabular-nums">
              {weeklyLoggedHours.toFixed(1)}h
            </p>
          </div>
          <div>
            <p className="text-[11px] font-medium text-[#64748B]">Completion rate</p>
            <p className="font-mono text-sm font-semibold text-[#0F172A] tabular-nums">
              {weeklyCompletionRate !== null ? `${weeklyCompletionRate}%` : '—'}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-medium text-[#64748B]">Overdue pending</p>
            <p
              className={`font-mono text-sm font-semibold tabular-nums ${
                overdueTasks.length > 0 ? 'text-[#B91C1C]' : 'text-[#15803D]'
              }`}
            >
              {overdueTasks.length}
            </p>
          </div>
        </div>
        {overdueTasks.length > 0 && (
          <button
            type="button"
            onClick={handleRescheduleOverdue}
            disabled={rescheduling}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0F172A] bg-[#F1F5F9] hover:bg-[#E2E8F0] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            {rescheduling ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <RotateCcw className="w-3.5 h-3.5" />
            )}
            {rescheduling
              ? 'Rescheduling...'
              : `Reschedule ${overdueTasks.length} overdue`}
          </button>
        )}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-[#F1F5F9] rounded-lg">
          {([
            ['all', 'All'],
            ['today', 'Today'],
            ['upcoming', 'Upcoming'],
            ['completed', 'Completed'],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setStatusFilter(key)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                statusFilter === key ? 'bg-white text-[#0F172A] shadow-xs' : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <select
            value={subjectFilter}
            onChange={(e) => setSubjectFilter(e.target.value as 'All' | Subject)}
            aria-label="Filter by subject"
            className="h-9 px-3 text-xs font-medium bg-white border border-[#CBD5E1] rounded-lg text-[#0F172A]"
          >
            <option value="All">All subjects</option>
            {subjects.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search tasks..."
              className="h-9 pl-8 pr-3 text-xs bg-white border border-[#CBD5E1] rounded-lg text-[#0F172A] w-48 focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8]"
            />
          </div>
        </div>
      </div>

      {/* Task List */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
        {filteredTasks.length > 0 ? (
          <ul className="divide-y divide-[#F1F5F9]">
            {filteredTasks.map((task) => {
              const isOverdue = task.status === 'pending' && task.plannedDate < today;
              const isDone = task.status === 'completed';
              const isLogged = loggedTaskIds.has(task.id);

              return (
                <li
                  key={task.id}
                  className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#F8FAFC] transition-colors"
                >
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => onToggleTask(task)}
                      aria-label={isDone ? `Reopen ${task.title}` : `Complete ${task.title}`}
                      className="mt-0.5 text-[#64748B] hover:text-[#1D4ED8] shrink-0"
                    >
                      {isDone ? (
                        <CheckCircle2 className="w-5 h-5 text-[#15803D]" />
                      ) : (
                        <Circle className="w-5 h-5" />
                      )}
                    </button>
                    <div className="min-w-0 space-y-1">
                      <p
                        className={`text-sm font-medium ${
                          isDone ? 'line-through text-[#64748B]' : 'text-[#0F172A]'
                        }`}
                      >
                        {task.title}
                      </p>
                      <p className="text-xs text-[#64748B] tabular-nums">
                        <span className={isOverdue ? 'text-[#B91C1C] font-medium' : ''}>
                          {task.plannedDate === today ? 'Today' : formatShortDate(task.plannedDate)}
                          {isOverdue ? ' (Overdue)' : ''}
                        </span>
                        <span aria-hidden="true" className="mx-1.5 text-[#CBD5E1]">·</span>
                        {task.exam} · {task.subject} · {task.topic}
                        <span aria-hidden="true" className="mx-1.5 text-[#CBD5E1]">·</span>
                        {task.durationMinutes} min
                        <span aria-hidden="true" className="mx-1.5 text-[#CBD5E1]">·</span>
                        <span
                          className={
                            task.priority === 'High'
                              ? 'text-[#B91C1C] font-medium'
                              : task.priority === 'Medium'
                              ? 'text-[#B45309]'
                              : 'text-[#64748B]'
                          }
                        >
                          {task.priority} priority
                        </span>
                      </p>
                      {task.notes && <p className="text-xs text-[#475569]">{task.notes}</p>}
                    </div>
                  </div>

                  <div className="flex items-center gap-3 sm:shrink-0 pl-8 sm:pl-0">
                    {isDone && !isLogged && (
                      <button
                        type="button"
                        onClick={async () => {
                          await onLogTaskHours(task);
                          setLoggedTaskIds((prev) => new Set(prev).add(task.id));
                        }}
                        className="inline-flex items-center gap-1 text-xs font-medium text-[#1D4ED8] hover:text-[#1E40AF] whitespace-nowrap shrink-0"
                      >
                        <Clock className="w-3.5 h-3.5" />
                        Log {(task.durationMinutes / 60).toFixed(1)}h
                      </button>
                    )}
                    {isLogged && <span className="text-xs text-[#15803D] font-medium">Logged</span>}
                    {!isDone && (
                      <button
                        type="button"
                        onClick={() => startEdit(task)}
                        aria-label={`Edit ${task.title}`}
                        className="text-[#64748B] hover:text-[#0F172A] p-1"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onDeleteTask(task.id)}
                      aria-label={`Delete ${task.title}`}
                      className="text-[#64748B] hover:text-[#B91C1C] p-1"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="p-10 text-center space-y-3">
            <p className="text-sm font-medium text-[#0F172A]">No study tasks match this filter</p>
            <p className="text-xs text-[#64748B] max-w-sm mx-auto">
              Add a task manually or generate a personalized 7-day plan tailored to your weak topics and daily target hours.
            </p>
            <button
              type="button"
              onClick={() => setShowGenerator(true)}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors"
            >
              Generate 7-day plan
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
