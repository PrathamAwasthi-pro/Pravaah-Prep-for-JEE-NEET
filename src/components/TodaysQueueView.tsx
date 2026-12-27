import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CalendarCheck2,
  CheckCircle2,
  Circle,
  Layers,
  NotebookText,
  Sparkles,
} from 'lucide-react';
import { ALL_CHAPTER_NOTES } from '../lib/chapterNotes';
import { toLocalDateKey, type ExamType, type Subject } from '../lib/curriculum';
import { loadNoteRevisions, markNoteRevised } from '../lib/prepExtensionsStore';
import { makeChapterId } from '../lib/workspaceExtensions';
import type { AppView, Flashcard, StudyTask, TopicStat } from '../lib/types';

interface TodaysQueueViewProps {
  uid: string;
  tasks: StudyTask[];
  flashcards: Flashcard[];
  topicStats: TopicStat[];
  onToggleTask: (task: StudyTask) => Promise<void>;
  onReviewFlashcard: (card: Flashcard, quality: 'again' | 'good' | 'easy') => Promise<void>;
  onPracticeTopic: (exam: ExamType, subject: Subject, topic: string) => void;
  onOpenNote: (subject: Subject, topic: string) => void;
  onNavigate: (view: AppView) => void;
}

export function TodaysQueueView({
  uid,
  tasks,
  flashcards,
  topicStats,
  onToggleTask,
  onReviewFlashcard,
  onPracticeTopic,
  onOpenNote,
  onNavigate,
}: TodaysQueueViewProps) {
  const today = toLocalDateKey();
  const [revVersion, setRevVersion] = useState(0);
  const [flippedCardId, setFlippedCardId] = useState<string | null>(null);
  const [reviewingId, setReviewingId] = useState<string | null>(null);

  const dueNotes = useMemo(() => {
    void revVersion;
    const revMap = loadNoteRevisions(uid);
    return ALL_CHAPTER_NOTES.filter((n) => {
      const key = makeChapterId(n.subject, n.topic);
      const entry = revMap[key];
      return entry && entry.nextReviewAt && entry.nextReviewAt <= today;
    }).slice(0, 8);
  }, [uid, today, revVersion]);

  const dueFlashcards = useMemo(
    () => flashcards.filter((c) => c.nextReviewDate <= today).slice(0, 10),
    [flashcards, today]
  );

  const todayTasks = useMemo(
    () => tasks.filter((t) => t.plannedDate === today).slice(0, 8),
    [tasks, today]
  );

  const weakTopics = useMemo(
    () => topicStats.filter((t) => t.status === 'Weak').slice(0, 6),
    [topicStats]
  );

  const totalPendingCount =
    dueNotes.length +
    dueFlashcards.length +
    todayTasks.filter((t) => t.status === 'pending').length +
    weakTopics.length;

  const handleMarkRevised = (subject: Subject, topic: string) => {
    markNoteRevised(uid, makeChapterId(subject, topic), today);
    setRevVersion((v) => v + 1);
  };

  const handleRateCard = async (card: Flashcard, quality: 'again' | 'good' | 'easy') => {
    setReviewingId(card.id);
    try {
      await onReviewFlashcard(card, quality);
      setFlippedCardId(null);
    } finally {
      setReviewingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top summary bar */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-semibold text-[#0F172A]">Today’s Revision Queue</h2>
          <p className="text-xs text-[#64748B] mt-0.5">
            One unified daily feed combining due 1-3-7-21 notes, flashcards, planned blocks, and weak topics.
          </p>
        </div>
        <div className="flex items-center gap-4 font-mono text-xs tabular-nums">
          <div className="text-right">
            <p className="text-2xl font-semibold text-[#1D4ED8] leading-none">{totalPendingCount}</p>
            <p className="text-[11px] text-[#64748B] mt-1 font-sans">items left</p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('speed-drills')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5" />
            3-min speed drill
          </button>
        </div>
      </div>

      {/* Quick stat strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 border border-[#E2E8F0] bg-white rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-[#E2E8F0]">
        <div className="p-4">
          <p className="text-xs text-[#64748B]">Due chapter notes</p>
          <p className="font-mono text-2xl font-semibold text-[#0F172A] mt-1 tabular-nums">{dueNotes.length}</p>
        </div>
        <div className="p-4">
          <p className="text-xs text-[#64748B]">Flashcards due</p>
          <p className="font-mono text-2xl font-semibold text-[#1D4ED8] mt-1 tabular-nums">{dueFlashcards.length}</p>
        </div>
        <div className="p-4">
          <p className="text-xs text-[#64748B]">Today’s tasks left</p>
          <p className="font-mono text-2xl font-semibold text-[#15803D] mt-1 tabular-nums">
            {todayTasks.filter((t) => t.status === 'pending').length}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-[#64748B]">Weak topics flagged</p>
          <p className="font-mono text-2xl font-semibold text-[#B91C1C] mt-1 tabular-nums">{weakTopics.length}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Flashcard Review Stack */}
        <section className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden flex flex-col">
          <div className="px-5 py-3.5 border-b border-[#E2E8F0] flex items-center justify-between">
            <span className="inline-flex items-center gap-2 text-sm font-semibold text-[#0F172A]">
              <Layers className="w-4 h-4 text-[#1D4ED8]" />
              Due Flashcards ({dueFlashcards.length})
            </span>
            <button
              type="button"
              onClick={() => onNavigate('mistakes')}
              className="text-xs font-medium text-[#1D4ED8] hover:underline"
            >
              Open deck
            </button>
          </div>
          <div className="p-5 flex-1">
            {dueFlashcards.length === 0 ? (
              <p className="text-xs text-[#64748B] py-8 text-center">All caught up on spaced-repetition flashcards today.</p>
            ) : (
              (() => {
                const card = dueFlashcards[0];
                const flipped = flippedCardId === card.id;
                return (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between text-[11px] text-[#64748B]">
                      <span>{card.exam} · {card.subject} · {card.topic}</span>
                      <span className="font-mono tabular-nums">1 of {dueFlashcards.length}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setFlippedCardId(flipped ? null : card.id)}
                      className="w-full min-h-[140px] rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] hover:border-[#CBD5E1] p-5 text-left transition-colors"
                    >
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B] mb-2">
                        {flipped ? 'Answer' : 'Question (click to reveal)'}
                      </p>
                      <p className="text-sm text-[#0F172A] leading-relaxed whitespace-pre-wrap">
                        {flipped ? card.back : card.front}
                      </p>
                    </button>
                    {flipped ? (
                      <div className="grid grid-cols-3 gap-2">
                        <button
                          type="button"
                          disabled={reviewingId === card.id}
                          onClick={() => void handleRateCard(card, 'again')}
                          className="py-2 text-xs font-semibold text-[#B91C1C] bg-[#FEF2F2] hover:bg-[#FEE2E2] rounded-lg"
                        >
                          Again
                        </button>
                        <button
                          type="button"
                          disabled={reviewingId === card.id}
                          onClick={() => void handleRateCard(card, 'good')}
                          className="py-2 text-xs font-semibold text-[#1D4ED8] bg-[#EFF6FF] hover:bg-[#DBEAFE] rounded-lg"
                        >
                          Good
                        </button>
                        <button
                          type="button"
                          disabled={reviewingId === card.id}
                          onClick={() => void handleRateCard(card, 'easy')}
                          className="py-2 text-xs font-semibold text-[#15803D] bg-[#F0FDF4] hover:bg-[#DCFCE7] rounded-lg"
                        >
                          Easy
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setFlippedCardId(card.id)}
                        className="w-full py-2 text-xs font-semibold text-white bg-[#0F172A] hover:bg-[#1E293B] rounded-lg"
                      >
                        Show answer
                      </button>
                    )}
                  </div>
                );
              })()
            )}
          </div>
        </section>

        {/* Today's Planned Tasks */}
        <section className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#E2E8F0] flex items-center justify-between">
            <span className="inline-flex items-center gap-2 text-sm font-semibold text-[#0F172A]">
              <CalendarCheck2 className="w-4 h-4 text-[#15803D]" />
              Today’s Study Blocks ({todayTasks.length})
            </span>
            <button
              type="button"
              onClick={() => onNavigate('planner')}
              className="text-xs font-medium text-[#1D4ED8] hover:underline"
            >
              Planner
            </button>
          </div>
          <div className="divide-y divide-[#F1F5F9]">
            {todayTasks.length === 0 ? (
              <p className="text-xs text-[#64748B] px-5 py-10 text-center">
                No study blocks scheduled for today yet. Add one in the Study Planner.
              </p>
            ) : (
              todayTasks.map((task) => {
                const done = task.status === 'completed';
                return (
                  <button
                    key={task.id}
                    type="button"
                    onClick={() => void onToggleTask(task)}
                    className="w-full px-5 py-3 flex items-start gap-3 text-left hover:bg-[#F8FAFC] transition-colors"
                  >
                    {done ? (
                      <CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0 mt-0.5" />
                    ) : (
                      <Circle className="w-4 h-4 text-[#94A3B8] shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className={`text-sm font-medium ${done ? 'line-through text-[#94A3B8]' : 'text-[#0F172A]'}`}>
                        {task.title}
                      </p>
                      <p className="text-xs text-[#64748B] mt-0.5">
                        {task.exam} · {task.subject} · {task.durationMinutes}m
                      </p>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </section>

        {/* Due 1-3-7-21 Chapter Notes */}
        <section className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#E2E8F0] flex items-center justify-between">
            <span className="inline-flex items-center gap-2 text-sm font-semibold text-[#0F172A]">
              <NotebookText className="w-4 h-4 text-[#0F766E]" />
              1-3-7-21 Notes Due ({dueNotes.length})
            </span>
            <button
              type="button"
              onClick={() => onNavigate('notes')}
              className="text-xs font-medium text-[#1D4ED8] hover:underline"
            >
              All 115 notes
            </button>
          </div>
          <div className="divide-y divide-[#F1F5F9]">
            {dueNotes.length === 0 ? (
              <p className="text-xs text-[#64748B] px-5 py-10 text-center">
                No chapter notes overdue right now. Mark notes as revised in Chapter Notes to start the 1-3-7-21 cycle.
              </p>
            ) : (
              dueNotes.map((note) => (
                <div key={makeChapterId(note.subject, note.topic)} className="px-5 py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#0F172A] truncate">{note.topic}</p>
                    <p className="text-xs text-[#64748B]">{note.exam === 'Both' ? 'JEE & NEET' : note.exam} · {note.subject}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onOpenNote(note.subject, note.topic)}
                      className="px-2.5 py-1 text-xs font-medium text-[#1D4ED8] bg-[#EFF6FF] hover:bg-[#DBEAFE] rounded-md"
                    >
                      Read
                    </button>
                    <button
                      type="button"
                      onClick={() => handleMarkRevised(note.subject, note.topic)}
                      className="px-2.5 py-1 text-xs font-semibold text-[#15803D] bg-[#F0FDF4] hover:bg-[#DCFCE7] rounded-md"
                    >
                      Done
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        {/* Weak Topics Quick Drills */}
        <section className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#E2E8F0] flex items-center justify-between">
            <span className="inline-flex items-center gap-2 text-sm font-semibold text-[#0F172A]">
              <AlertTriangle className="w-4 h-4 text-[#B91C1C]" />
              Weak Topics to Repair ({weakTopics.length})
            </span>
            <button
              type="button"
              onClick={() => onNavigate('weak-topics')}
              className="text-xs font-medium text-[#1D4ED8] hover:underline"
            >
              View all
            </button>
          </div>
          <div className="divide-y divide-[#F1F5F9]">
            {weakTopics.length === 0 ? (
              <p className="text-xs text-[#64748B] px-5 py-10 text-center">
                No weak topics flagged yet — keep practicing quizzes or mocks to detect gaps automatically.
              </p>
            ) : (
              weakTopics.map((wt) => (
                <div key={wt.key} className="px-5 py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#0F172A] truncate">{wt.topic}</p>
                    <p className="text-xs text-[#64748B] tabular-nums">
                      {wt.exam} · {wt.subject} · <span className="text-[#B91C1C] font-mono font-semibold">{wt.accuracy}%</span> accuracy
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onPracticeTopic(wt.exam, wt.subject, wt.topic)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#0F172A] border border-[#CBD5E1] hover:bg-[#F8FAFC] rounded-md shrink-0"
                  >
                    Drill
                    <ArrowRight className="w-3 h-3" />
                  </button>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
