import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  AlertTriangle,
  BarChart3,
  BookOpen,
  CalendarCheck2,
  Clock,
  Loader2,
  LogOut,
  Menu,
  MessageSquareText,
  Trophy,
  X,
} from 'lucide-react';
import { AnalyticsDashboard } from './components/AnalyticsDashboard';
import { AuthScreen } from './components/AuthScreen';
import { DoubtSolverView } from './components/DoubtSolverView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { PeerLeaderboardView } from './components/PeerLeaderboardView';
import { QuizChatbot } from './components/QuizChatbot';
import { StudyLogView } from './components/StudyLogView';
import { StudyPlanner } from './components/StudyPlanner';
import { WeakTopicsView } from './components/WeakTopicsView';
import {
  buildTopicDiagnostics,
  computePreparationProgressScore,
  computeWeeklyDelta,
} from './lib/analytics';
import { toLocalDateKey, type ExamTrack, type ExamType, type Subject } from './lib/curriculum';
import { auth, googleProvider } from './lib/firebase';
import {
  buildDisplayLabelForPrivacy,
  clearChatMessages,
  createStudyLog,
  createStudyTask,
  createStudyTasksBatch,
  deleteStudyLog,
  deleteStudyTask,
  ensureUserProfile,
  fetchUserWorkspace,
  loadSamplePrepData,
  recordQuizAttempt,
  saveChatMessage,
  syncLeaderboardEntry,
  toggleStudyTaskStatus,
  updateStudyTaskDetails,
  updateUserProfile,
} from './lib/firestoreService';
import type {
  AppView,
  ChatMessage,
  LeaderboardPrivacyMode,
  QuizAttempt,
  StudyLog,
  StudyTask,
  TopicStat,
  UserProfile,
} from './lib/types';

const NAV_ITEMS: Array<{ id: AppView; label: string; icon: typeof BarChart3 }> = [
  { id: 'dashboard', label: 'Dashboard', icon: BarChart3 },
  { id: 'doubt-solver', label: 'Doubt Solver', icon: BookOpen },
  { id: 'quiz', label: 'Quiz Chatbot', icon: MessageSquareText },
  { id: 'planner', label: 'Study Planner', icon: CalendarCheck2 },
  { id: 'weak-topics', label: 'Weak Topics', icon: AlertTriangle },
  { id: 'study-log', label: 'Study Log', icon: Clock },
  { id: 'leaderboard', label: 'Leaderboard', icon: Trophy },
];

const VIEW_TITLES: Record<AppView, string> = {
  dashboard: 'Analytics Dashboard',
  'doubt-solver': 'AI Doubt Solver',
  quiz: 'Quiz Chatbot',
  planner: 'Study Planner',
  'weak-topics': 'Weak Topics',
  'study-log': 'Study Log',
  leaderboard: 'Peer Leaderboard',
};

function AppContent() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [tasks, setTasks] = useState<StudyTask[]>([]);
  const [logs, setLogs] = useState<StudyLog[]>([]);
  const [attempts, setAttempts] = useState<QuizAttempt[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [dataLoading, setDataLoading] = useState(false);
  const [seeding, setSeeding] = useState(false);

  const [activeView, setActiveView] = useState<AppView>('dashboard');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [quizTarget, setQuizTarget] = useState<{ exam: ExamType; subject: Subject; topic: string } | null>(null);
  const [newTaskTrigger, setNewTaskTrigger] = useState(0);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 2800);
  }, []);

  const syncBoardIfOptedIn = useCallback(
    async (
      prof: UserProfile,
      nextTasks: StudyTask[],
      nextLogs: StudyLog[],
      nextAttempts: QuizAttempt[]
    ) => {
      const mode = prof.leaderboardMode ?? 'hidden';
      if (mode === 'hidden') return;
      const today = toLocalDateKey();
      const weekly = computeWeeklyDelta(nextLogs);
      const todayHours = Number(
        nextLogs.filter((l) => l.date === today).reduce((s, l) => s + l.hours, 0).toFixed(1)
      );
      const quizAccuracy =
        nextAttempts.length > 0
          ? Math.round((nextAttempts.filter((a) => a.isCorrect).length / nextAttempts.length) * 100)
          : 0;
      const tasksCompleted = nextTasks.filter((t) => t.status === 'completed').length;
      const progressScore = computePreparationProgressScore(
        weekly.thisWeekHours,
        prof.dailyTargetHours,
        nextAttempts.length > 0 ? quizAccuracy : null,
        tasksCompleted,
        nextTasks.length
      );
      try {
        await syncLeaderboardEntry(prof.uid, {
          displayLabel: buildDisplayLabelForPrivacy(
            prof.uid,
            prof.displayName,
            mode,
            prof.leaderboardAlias
          ),
          privacyMode: mode,
          examTrack: prof.examTrack,
          dailyHours: todayHours,
          weeklyHours: weekly.thisWeekHours,
          quizAccuracy,
          questionsSolved: nextAttempts.length,
          tasksCompleted,
          progressScore,
        });
      } catch {
        // Non-blocking background sync
      }
    },
    []
  );

  const refreshWorkspace = useCallback(
    async (uid: string, syncProfile?: UserProfile | null) => {
      const data = await fetchUserWorkspace(uid);
      setTasks(data.tasks);
      setLogs(data.logs);
      setAttempts(data.attempts);
      setMessages(data.messages);
      if (syncProfile) {
        void syncBoardIfOptedIn(syncProfile, data.tasks, data.logs, data.attempts);
      }
    },
    [syncBoardIfOptedIn]
  );

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (nextUser) {
        setDataLoading(true);
        try {
          const userProf = await ensureUserProfile(nextUser.uid, nextUser.displayName || 'Student');
          setProfile(userProf);
          await refreshWorkspace(nextUser.uid);
        } catch (err) {
          setAuthError(err instanceof Error ? err.message : 'Unable to load your workspace.');
        } finally {
          setDataLoading(false);
        }
      } else {
        setProfile(null);
        setTasks([]);
        setLogs([]);
        setAttempts([]);
        setMessages([]);
      }
      setAuthReady(true);
    });
    return unsubscribe;
  }, [refreshWorkspace]);

  const handleSignIn = async () => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google sign-in failed.';
      if (!msg.includes('popup-closed-by-user')) {
        setAuthError(msg);
      }
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setActiveView('dashboard');
  };

  const handleUpdateTrack = async (nextTrack: ExamTrack) => {
    if (!user || !profile || profile.examTrack === nextTrack) return;
    const updated = { ...profile, examTrack: nextTrack };
    setProfile(updated);
    await updateUserProfile(user.uid, { examTrack: nextTrack });
    void syncBoardIfOptedIn(updated, tasks, logs, attempts);
    showToast(`Switched exam track to ${nextTrack}`);
  };

  const handleUpdateTarget = async (delta: number) => {
    if (!user || !profile) return;
    const nextHours = Math.max(1, Math.min(14, Number((profile.dailyTargetHours + delta).toFixed(1))));
    if (nextHours === profile.dailyTargetHours) return;
    const updated = { ...profile, dailyTargetHours: nextHours };
    setProfile(updated);
    await updateUserProfile(user.uid, { dailyTargetHours: nextHours });
    void syncBoardIfOptedIn(updated, tasks, logs, attempts);
  };

  const handleSavePrivacy = async (mode: LeaderboardPrivacyMode, alias: string) => {
    if (!user || !profile) return;
    await updateUserProfile(user.uid, { leaderboardMode: mode, leaderboardAlias: alias });
    setProfile({ ...profile, leaderboardMode: mode, leaderboardAlias: alias });
  };

  const handleLoadSampleData = async () => {
    if (!user || !profile || profile.sampleDataLoaded) return;
    setSeeding(true);
    try {
      await loadSamplePrepData(user.uid, profile.examTrack);
      const updated = { ...profile, sampleDataLoaded: true };
      setProfile(updated);
      await refreshWorkspace(user.uid, updated);
      showToast('Sample study schedule, logs, and quizzes loaded');
    } finally {
      setSeeding(false);
    }
  };

  const topicStats = useMemo(() => buildTopicDiagnostics(attempts), [attempts]);
  const weakTopics = useMemo(() => topicStats.filter((t) => t.status === 'Weak'), [topicStats]);

  const handlePracticeTopic = useCallback((exam: ExamType, subject: Subject, topic: string) => {
    setQuizTarget({ exam, subject, topic });
    setActiveView('quiz');
  }, []);

  const handleConsumeQuizTarget = useCallback(() => setQuizTarget(null), []);

  const handleToggleTask = async (task: StudyTask) => {
    if (!user) return;
    const nextStatus: StudyTask['status'] = task.status === 'completed' ? 'pending' : 'completed';
    const nextTasks = tasks.map((t) => (t.id === task.id ? { ...t, status: nextStatus } : t));
    setTasks(nextTasks);
    await toggleStudyTaskStatus(user.uid, task.id, nextStatus);
    if (profile) void syncBoardIfOptedIn(profile, nextTasks, logs, attempts);
  };

  const handleScheduleQuickRevision = async (
    exam: ExamType,
    subject: Subject,
    topic: string,
    note: string
  ) => {
    if (!user) return;
    await createStudyTask(user.uid, {
      title: `Targeted revision: ${topic}`,
      exam,
      subject,
      topic,
      plannedDate: toLocalDateKey(),
      durationMinutes: 60,
      priority: 'High',
      notes: note,
    });
    await refreshWorkspace(user.uid, profile);
    showToast(`Added revision task for ${topic}`);
  };

  const handleScheduleRevision = async (stat: TopicStat) => {
    await handleScheduleQuickRevision(
      stat.exam,
      stat.subject,
      stat.topic,
      `Accuracy currently ${stat.accuracy}% (${stat.correct}/${stat.total}). Review formulas and retry missed concepts.`
    );
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center">
        <div className="flex items-center gap-2.5 text-sm text-[#475569]">
          <Loader2 className="w-4 h-4 animate-spin text-[#1D4ED8]" />
          Loading Pravaah Prep...
        </div>
      </div>
    );
  }

  if (!user) {
    return <AuthScreen onSignIn={handleSignIn} error={authError} loading={authLoading} />;
  }

  const todayFormatted = new Date().toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  const renderPrimaryAction = () => {
    if (activeView === 'planner') {
      return (
        <button
          type="button"
          onClick={() => setNewTaskTrigger((n) => n + 1)}
          className="px-4 py-2 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          Add task
        </button>
      );
    }
    if (activeView === 'study-log') {
      return (
        <button
          type="button"
          onClick={() => setActiveView('planner')}
          className="px-4 py-2 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          Open planner
        </button>
      );
    }
    if (activeView === 'quiz') {
      return (
        <button
          type="button"
          onClick={() => setActiveView('doubt-solver')}
          className="px-4 py-2 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          Ask doubt
        </button>
      );
    }
    return (
      <button
        type="button"
        onClick={() => setActiveView('quiz')}
        className="px-4 py-2 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors whitespace-nowrap shrink-0"
      >
        Start quiz
      </button>
    );
  };

  const sidebarContent = (
    <div className="flex flex-col h-full">
      <div className="h-16 px-5 flex items-center justify-between border-b border-[#E2E8F0]">
        <button
          type="button"
          onClick={() => {
            setActiveView('dashboard');
            setMobileNavOpen(false);
          }}
          className="font-display text-lg font-bold tracking-tight text-[#0F172A] whitespace-nowrap shrink-0"
        >
          Pravaah Prep
        </button>
        <button
          type="button"
          onClick={() => setMobileNavOpen(false)}
          className="lg:hidden text-[#64748B] hover:text-[#0F172A] p-1"
          aria-label="Close navigation"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="px-4 py-4 space-y-5 flex-1 overflow-y-auto">
        {profile && (
          <div className="space-y-3 pb-4 border-b border-[#E2E8F0]">
            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-[#64748B] px-1">Exam track</span>
              <div className="grid grid-cols-3 gap-1 p-1 bg-[#F1F5F9] rounded-lg">
                {(['JEE', 'NEET', 'Both'] as const).map((track) => (
                  <button
                    key={track}
                    type="button"
                    onClick={() => handleUpdateTrack(track)}
                    className={`py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                      profile.examTrack === track
                        ? 'bg-white text-[#0F172A] shadow-xs'
                        : 'text-[#475569] hover:text-[#0F172A]'
                    }`}
                  >
                    {track}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between px-1">
              <span className="text-xs font-medium text-[#64748B]">Daily goal</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleUpdateTarget(-0.5)}
                  aria-label="Decrease daily target"
                  className="w-6 h-6 rounded border border-[#CBD5E1] text-xs font-semibold text-[#334155] hover:bg-[#F1F5F9]"
                >
                  −
                </button>
                <span className="font-mono text-xs font-semibold text-[#0F172A] w-9 text-center tabular-nums">
                  {profile.dailyTargetHours}h
                </span>
                <button
                  type="button"
                  onClick={() => handleUpdateTarget(0.5)}
                  aria-label="Increase daily target"
                  className="w-6 h-6 rounded border border-[#CBD5E1] text-xs font-semibold text-[#334155] hover:bg-[#F1F5F9]"
                >
                  +
                </button>
              </div>
            </div>
          </div>
        )}

        <nav className="space-y-1" aria-label="Primary navigation">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const active = activeView === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setActiveView(id);
                  setMobileNavOpen(false);
                }}
                className={`w-full flex items-center justify-between px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#EFF6FF] text-[#1D4ED8]'
                    : 'text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A]'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="w-4 h-4 shrink-0" />
                  {label}
                </span>
                {id === 'weak-topics' && weakTopics.length > 0 && (
                  <span className="font-mono text-xs font-semibold text-[#B91C1C] tabular-nums">
                    {weakTopics.length}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      <div className="p-4 border-t border-[#E2E8F0] space-y-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-full bg-[#1D4ED8]/10 text-[#1D4ED8] flex items-center justify-center text-xs font-bold shrink-0">
            {(profile?.displayName || user.displayName || 'S').charAt(0).toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-[#0F172A] truncate">
              {profile?.displayName || user.displayName || 'Student'}
            </p>
            <p className="text-[11px] text-[#64748B] truncate">{user.email}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleSignOut}
          className="w-full flex items-center justify-center gap-1.5 py-2 text-xs font-medium text-[#475569] hover:text-[#0F172A] hover:bg-[#F1F5F9] rounded-lg transition-colors"
        >
          <LogOut className="w-3.5 h-3.5" />
          Sign out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-[248px] lg:flex-col lg:fixed lg:inset-y-0 bg-white border-r border-[#E2E8F0]">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/30" onClick={() => setMobileNavOpen(false)} />
          <aside className="relative w-[264px] max-w-[82vw] bg-white h-full border-r border-[#E2E8F0] z-10">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-[248px] flex flex-col min-w-0">
        <header className="sticky top-0 z-30 h-16 bg-white/95 backdrop-blur-sm border-b border-[#E2E8F0] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden text-[#475569] hover:text-[#0F172A] p-1"
              aria-label="Open navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="font-display text-lg font-semibold text-[#0F172A] truncate">
              {VIEW_TITLES[activeView]}
            </h1>
          </div>

          <span className="hidden md:block text-xs text-[#64748B] whitespace-nowrap shrink-0">
            {todayFormatted}
          </span>

          <div className="shrink-0">{renderPrimaryAction()}</div>
        </header>

        <main className="flex-1 max-w-[1200px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
          {toastMessage && (
            <div className="mb-4 px-4 py-2.5 text-xs font-medium text-[#14532D] bg-[#F0FDF4] border border-[#BBF7D0] rounded-lg">
              {toastMessage}
            </div>
          )}

          {dataLoading || !profile ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="h-28 bg-white border border-[#E2E8F0] rounded-xl animate-pulse" />
              ))}
            </div>
          ) : activeView === 'dashboard' ? (
            <AnalyticsDashboard
              profile={profile}
              tasks={tasks}
              logs={logs}
              attempts={attempts}
              topicStats={topicStats}
              onNavigate={setActiveView}
              onPracticeTopic={handlePracticeTopic}
              onScheduleQuickRevision={handleScheduleQuickRevision}
              onToggleTask={handleToggleTask}
              onLoadSampleData={handleLoadSampleData}
              seeding={seeding}
            />
          ) : activeView === 'doubt-solver' ? (
            <DoubtSolverView
              topicStats={topicStats}
              onPracticeTopic={handlePracticeTopic}
              onScheduleRevision={handleScheduleQuickRevision}
              onSaveDoubtSummary={async (input) => {
                await saveChatMessage(user.uid, input);
                await refreshWorkspace(user.uid);
              }}
            />
          ) : activeView === 'quiz' ? (
            <QuizChatbot
              initialTarget={quizTarget}
              onConsumeTarget={handleConsumeQuizTarget}
              attempts={attempts}
              messages={messages}
              weakTopics={weakTopics}
              onRecordAttempt={async (input) => {
                await recordQuizAttempt(user.uid, input);
                await refreshWorkspace(user.uid, profile);
              }}
              onSaveChatMessage={async (input) => {
                await saveChatMessage(user.uid, input);
                await refreshWorkspace(user.uid);
              }}
              onClearChat={async () => {
                await clearChatMessages(
                  user.uid,
                  messages.map((m) => m.id)
                );
                setMessages([]);
                showToast('Chat history cleared');
              }}
            />
          ) : activeView === 'planner' ? (
            <StudyPlanner
              profile={profile}
              tasks={tasks}
              weakTopics={weakTopics}
              openNewTrigger={newTaskTrigger}
              onCreateTask={async (input) => {
                await createStudyTask(user.uid, input);
                await refreshWorkspace(user.uid, profile);
                showToast('Study task saved');
              }}
              onCreateTasksBatch={async (items) => {
                await createStudyTasksBatch(user.uid, items);
                await refreshWorkspace(user.uid, profile);
                showToast(`Saved ${items.length} study blocks to planner`);
              }}
              onUpdateTask={async (taskId, patch) => {
                await updateStudyTaskDetails(user.uid, taskId, patch);
                await refreshWorkspace(user.uid, profile);
                showToast('Study task updated');
              }}
              onToggleTask={handleToggleTask}
              onDeleteTask={async (taskId) => {
                setTasks((prev) => prev.filter((t) => t.id !== taskId));
                await deleteStudyTask(user.uid, taskId);
                showToast('Task removed');
              }}
              onLogTaskHours={async (task) => {
                await createStudyLog(user.uid, {
                  date: toLocalDateKey(),
                  exam: task.exam,
                  subject: task.subject,
                  topic: task.topic,
                  hours: Number((task.durationMinutes / 60).toFixed(2)),
                  notes: `Completed task: ${task.title}`,
                });
                await refreshWorkspace(user.uid, profile);
                showToast(`Logged ${(task.durationMinutes / 60).toFixed(1)}h to study log`);
              }}
            />
          ) : activeView === 'weak-topics' ? (
            <WeakTopicsView
              profile={profile}
              topicStats={topicStats}
              onPracticeTopic={handlePracticeTopic}
              onScheduleRevision={handleScheduleRevision}
              onOpenQuiz={() => setActiveView('quiz')}
            />
          ) : activeView === 'leaderboard' ? (
            <PeerLeaderboardView
              profile={profile}
              logs={logs}
              attempts={attempts}
              tasks={tasks}
              onSavePrivacy={handleSavePrivacy}
            />
          ) : (
            <StudyLogView
              profile={profile}
              logs={logs}
              onCreateLog={async (input) => {
                await createStudyLog(user.uid, input);
                await refreshWorkspace(user.uid, profile);
                showToast(`Logged ${input.hours.toFixed(1)}h of ${input.subject}`);
              }}
              onDeleteLog={async (logId) => {
                setLogs((prev) => prev.filter((l) => l.id !== logId));
                await deleteStudyLog(user.uid, logId);
                showToast('Study log removed');
              }}
            />
          )}
        </main>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppContent />
    </ErrorBoundary>
  );
}
