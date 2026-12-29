import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  AlertTriangle,
  Award,
  BarChart3,
  BookCheck,
  BookMarked,
  BookOpen,
  CalendarCheck2,
  Camera,
  ClipboardCheck,
  Clock,
  Compass,
  FileCheck2,
  FileText,
  FileUp,
  FlaskConical,
  Headphones,
  History,
  Layers,
  ListChecks,
  Loader2,
  LogOut,
  Menu,
  MessageSquareText,
  Mic,
  Microscope,
  Moon,
  Newspaper,
  NotebookText,
  PenLine,
  Search,
  Share2,
  Sun,
  Trophy,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { AnalyticsDashboard } from './components/AnalyticsDashboard';
import { AudioRevisionView } from './components/AudioRevisionView';
import { AuthScreen } from './components/AuthScreen';
import { ChallengeRoomsView } from './components/ChallengeRoomsView';
import { ChapterNotesView } from './components/ChapterNotesView';
import { CollegePredictorView } from './components/CollegePredictorView';
import { CommandPalette } from './components/CommandPalette';
import { ConceptLabView } from './components/ConceptLabView';
import { CurrentAffairsDigestView } from './components/CurrentAffairsDigestView';
import { DoubtSolverView } from './components/DoubtSolverView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ErrorScannerView } from './components/ErrorScannerView';
import { EssayStudioView } from './components/EssayStudioView';
import { FocusTimerToolbar } from './components/FocusTimerToolbar';
import { FormulaLibraryView } from './components/FormulaLibraryView';
import { MainsEvaluatorView } from './components/MainsEvaluatorView';
import { MapDiagramDrillsView } from './components/MapDiagramDrillsView';
import { MistakeNotebookView } from './components/MistakeNotebookView';
import { MockTestsView } from './components/MockTestsView';
import { NcertRecallView } from './components/NcertRecallView';
import { NotesImporterView } from './components/NotesImporterView';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PeerLeaderboardView } from './components/PeerLeaderboardView';
import { PWAInstallButton } from './components/PWAInstallButton';
import { PyqVaultView } from './components/PyqVaultView';
import { QuizChatbot } from './components/QuizChatbot';
import { SpeedDrillsView } from './components/SpeedDrillsView';
import { StudyGroupsView } from './components/StudyGroupsView';
import { StudyLogView } from './components/StudyLogView';
import { StudyPlanner } from './components/StudyPlanner';
import { SyllabusTrackerView } from './components/SyllabusTrackerView';
import { TodaysQueueView } from './components/TodaysQueueView';
import { VisualDrillsView } from './components/VisualDrillsView';
import { VoiceVivaView } from './components/VoiceVivaView';
import { WeakTopicsView } from './components/WeakTopicsView';
import {
  buildTopicDiagnostics,
  computePreparationProgressScore,
  computeWeeklyDelta,
} from './lib/analytics';
import {
  getDefaultExamForTrack,
  SUBJECTS_BY_EXAM,
  TOPICS_BY_SUBJECT,
  toLocalDateKey,
  type ExamTrack,
  type ExamType,
  type Subject,
} from './lib/curriculum';
import { exportStudyScheduleIcs } from './lib/icsExport';
import { useFocusTimer } from './lib/useFocusTimer';
import { useTheme } from './lib/useTheme';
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
import {
  createFlashcard,
  deleteFlashcard,
  fetchExtendedWorkspace,
  reviewFlashcard,
  saveMockResult,
  setSyllabusChapterStatus,
  toggleFormulaBookmark,
} from './lib/workspaceExtensions';
import type {
  AppView,
  ChatMessage,
  Flashcard,
  GroupMembership,
  LeaderboardPrivacyMode,
  MockResult,
  QuizAttempt,
  StudyLog,
  StudyTask,
  SyllabusProgressRecord,
  TopicStat,
  UserProfile,
} from './lib/types';

const NAV_SECTIONS: Array<{
  title: string;
  items: Array<{ id: AppView; label: string; icon: typeof BarChart3 }>;
}> = [
  {
    title: 'Core',
    items: [
      { id: 'dashboard', label: 'Dashboard', icon: BarChart3 },
      { id: 'todays-queue', label: "Today's Queue", icon: ListChecks },
      { id: 'planner', label: 'Study Planner', icon: CalendarCheck2 },
      { id: 'study-log', label: 'Study Log', icon: Clock },
    ],
  },
  {
    title: 'Practice & Mastery',
    items: [
      { id: 'doubt-solver', label: 'Doubt Solver', icon: BookOpen },
      { id: 'quiz', label: 'Quiz Chatbot', icon: MessageSquareText },
      { id: 'mock-tests', label: 'Mock Tests', icon: ClipboardCheck },
      { id: 'speed-drills', label: 'Speed Drills', icon: Zap },
      { id: 'challenge-rooms', label: 'Challenge Rooms', icon: Share2 },
      { id: 'pyq-vault', label: 'PYQ Vault', icon: History },
      { id: 'ncert-recall', label: 'NCERT Recall', icon: BookCheck },
      { id: 'visual-drills', label: 'Visual Drills', icon: Microscope },
      { id: 'concept-lab', label: 'Concept Lab', icon: FlaskConical },
      { id: 'audio-revision', label: 'Audio Revision', icon: Headphones },
      { id: 'voice-viva', label: 'Voice Viva / PT', icon: Mic },
      { id: 'weak-topics', label: 'Weak Topics', icon: AlertTriangle },
      { id: 'mistakes', label: 'Mistakes & Cards', icon: Layers },
      { id: 'error-scanner', label: 'Error Scanner', icon: Camera },
      { id: 'syllabus', label: 'Syllabus Tracker', icon: BookMarked },
      { id: 'notes', label: 'Chapter Notes', icon: NotebookText },
      { id: 'notes-importer', label: 'PDF / Notes Importer', icon: FileUp },
      { id: 'mains-evaluator', label: 'Mains Evaluator', icon: FileCheck2 },
      { id: 'essay-studio', label: 'Essay & Ethics Studio', icon: PenLine },
      { id: 'current-affairs', label: 'Daily Digest', icon: Newspaper },
      { id: 'map-drills', label: 'Map & Diagram Drills', icon: Compass },
      { id: 'formulas', label: 'Formula Sheets', icon: FileText },
      { id: 'rank-predictor', label: 'Rank Predictor', icon: Award },
    ],
  },
  {
    title: 'Community',
    items: [
      { id: 'groups', label: 'Study Groups', icon: Users },
      { id: 'leaderboard', label: 'Leaderboard', icon: Trophy },
    ],
  },
];

const VIEW_TITLES: Record<AppView, string> = {
  dashboard: 'Analytics Dashboard',
  'todays-queue': "Today's Revision Queue",
  'doubt-solver': 'AI Doubt Solver',
  quiz: 'Quiz Chatbot',
  'mock-tests': 'Mock Tests',
  'speed-drills': '3-Minute Speed Drills',
  'challenge-rooms': 'Peer Challenge Rooms',
  'pyq-vault': 'PYQ Trend & Vault',
  'ncert-recall': 'NCERT Active Recall',
  'visual-drills': 'Visual Drills & Timelines',
  'concept-lab': 'Concept Lab Simulators',
  'audio-revision': 'Audio Revision Podcasts',
  'voice-viva': 'Voice Viva & Mock Interview',
  'rank-predictor': 'College & Rank Predictor',
  planner: 'Study Planner',
  'weak-topics': 'Weak Topics',
  mistakes: 'Mistake Notebook & Flashcards',
  'error-scanner': 'Solution & OMR Error Scanner',
  syllabus: 'Syllabus & Weightage Tracker',
  notes: 'All Chapter Notes',
  'notes-importer': 'PDF & Notes Importer',
  'mains-evaluator': 'UPSC Mains Evaluator',
  'essay-studio': 'UPSC Essay & Ethics Studio',
  'current-affairs': 'Daily Current Affairs Digest',
  'map-drills': 'Interactive Map & Diagram Drills',
  formulas: 'Formula & Revision Sheets',
  'study-log': 'Study Log',
  groups: 'Study Groups',
  leaderboard: 'Peer Leaderboard',
};

function AppContent() {
  const [authReady, setAuthReady] = useState(false);
  const { isDark, toggleTheme } = useTheme();
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [tasks, setTasks] = useState<StudyTask[]>([]);
  const [logs, setLogs] = useState<StudyLog[]>([]);
  const [attempts, setAttempts] = useState<QuizAttempt[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [mockResults, setMockResults] = useState<MockResult[]>([]);
  const [flashcards, setFlashcards] = useState<Flashcard[]>([]);
  const [syllabusRecords, setSyllabusRecords] = useState<SyllabusProgressRecord[]>([]);
  const [bookmarkedIds, setBookmarkedIds] = useState<string[]>([]);
  const [memberships, setMemberships] = useState<GroupMembership[]>([]);
  const [dataLoading, setDataLoading] = useState(false);
  const [seeding, setSeeding] = useState(false);

  const [activeView, setActiveView] = useState<AppView>(() => {
    if (typeof window === 'undefined') return 'dashboard';
    const requested = new URLSearchParams(window.location.search).get('view') as AppView | null;
    return requested && requested in VIEW_TITLES ? requested : 'dashboard';
  });
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [quizTarget, setQuizTarget] = useState<{ exam: ExamType; subject: Subject; topic: string } | null>(null);
  const [noteTarget, setNoteTarget] = useState<{ subject: Subject; topic: string } | null>(null);
  const [newTaskTrigger, setNewTaskTrigger] = useState(0);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((o) => !o);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 2800);
  }, []);

  const focusTimer = useFocusTimer(
    useCallback(
      (completed, next) => {
        if (completed === 'focus') {
          showToast(
            next === 'long_break'
              ? 'Focus session complete — enjoy a long break'
              : 'Focus session complete — short break started'
          );
        } else {
          showToast('Break complete — ready for your next focus block');
        }
      },
      [showToast]
    )
  );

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
      const cacheKey = `pravaah_offline_cache_${uid}`;
      try {
        const [data, ext] = await Promise.all([
          fetchUserWorkspace(uid),
          fetchExtendedWorkspace(uid),
        ]);
        setTasks(data.tasks);
        setLogs(data.logs);
        setAttempts(data.attempts);
        setMessages(data.messages);
        setMockResults(ext.mockResults);
        setFlashcards(ext.flashcards);
        setSyllabusRecords(ext.syllabusRecords);
        setBookmarkedIds(ext.bookmarkedIds);
        setMemberships(ext.memberships);
        try {
          window.localStorage.setItem(
            cacheKey,
            JSON.stringify({
              attempts: data.attempts,
              flashcards: ext.flashcards,
              bookmarkedIds: ext.bookmarkedIds,
            })
          );
        } catch {
          // Ignore quota errors
        }
        if (syncProfile) {
          void syncBoardIfOptedIn(syncProfile, data.tasks, data.logs, data.attempts);
        }
      } catch (err) {
        if (typeof navigator !== 'undefined' && !navigator.onLine) {
          try {
            const raw = window.localStorage.getItem(cacheKey);
            if (raw) {
              const cached = JSON.parse(raw) as {
                attempts?: QuizAttempt[];
                flashcards?: Flashcard[];
                bookmarkedIds?: string[];
              };
              if (Array.isArray(cached.attempts)) setAttempts(cached.attempts);
              if (Array.isArray(cached.flashcards)) setFlashcards(cached.flashcards);
              if (Array.isArray(cached.bookmarkedIds)) setBookmarkedIds(cached.bookmarkedIds);
              return;
            }
          } catch {
            // Fall through to rethrow
          }
        }
        throw err;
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
        setMockResults([]);
        setFlashcards([]);
        setSyllabusRecords([]);
        setBookmarkedIds([]);
        setMemberships([]);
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

  const handleUpdateTargetExamDate = async (date: string) => {
    if (!user || !profile) return;
    await updateUserProfile(user.uid, { targetExamDate: date });
    setProfile({ ...profile, targetExamDate: date });
    showToast('Target exam date saved');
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
  const dueFlashcardsCount = useMemo(() => {
    const todayKey = toLocalDateKey();
    return flashcards.filter((c) => c.nextReviewDate <= todayKey).length;
  }, [flashcards]);
  const groupWeeklyHours = useMemo(() => computeWeeklyDelta(logs).thisWeekHours, [logs]);
  const groupQuizAccuracy = useMemo(
    () =>
      attempts.length > 0
        ? Math.round((attempts.filter((a) => a.isCorrect).length / attempts.length) * 100)
        : 0,
    [attempts]
  );
  const groupDisplayLabel = useMemo(() => {
    if (!profile) return 'Aspirant';
    const mode = profile.leaderboardMode ?? 'anonymous';
    const publicMode = mode === 'hidden' ? 'anonymous' : mode;
    return buildDisplayLabelForPrivacy(
      profile.uid,
      profile.displayName,
      publicMode,
      profile.leaderboardAlias
    );
  }, [profile]);

  const handlePracticeTopic = useCallback((exam: ExamType, subject: Subject, topic: string) => {
    setQuizTarget({ exam, subject, topic });
    setActiveView('quiz');
  }, []);

  const handleConsumeQuizTarget = useCallback(() => setQuizTarget(null), []);

  const handleOpenChapterNote = useCallback((subject: Subject, topic: string) => {
    setNoteTarget({ subject, topic });
    setActiveView('notes');
  }, []);

  const handleConsumeNoteTarget = useCallback(() => setNoteTarget(null), []);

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
    return (
      <AuthScreen
        onSignIn={handleSignIn}
        error={authError}
        loading={authLoading}
        isDark={isDark}
        onToggleTheme={toggleTheme}
      />
    );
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
    if (activeView === 'mock-tests') {
      return (
        <button
          type="button"
          onClick={() => setActiveView('mistakes')}
          className="px-4 py-2 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          Review mistakes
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
              <div className="grid grid-cols-2 gap-1 p-1 bg-[#F1F5F9] rounded-lg">
                {(['JEE', 'NEET', 'UPSC', 'Both'] as const).map((track) => (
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
                    {track === 'Both' ? 'All exams' : track}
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

        <nav className="space-y-4" aria-label="Primary navigation">
          {NAV_SECTIONS.map((section) => (
            <div key={section.title} className="space-y-1">
              <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8]">
                {section.title}
              </p>
              {section.items.map(({ id, label, icon: Icon }) => {
                const active = activeView === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      setActiveView(id);
                      setMobileNavOpen(false);
                    }}
                    className={`w-full flex items-center justify-between px-3 py-2 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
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
                    {id === 'mistakes' && dueFlashcardsCount > 0 && (
                      <span className="font-mono text-xs font-semibold text-[#1D4ED8] tabular-nums">
                        {dueFlashcardsCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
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
        <PWAInstallButton />
        <button
          type="button"
          onClick={toggleTheme}
          aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
          className="w-full flex items-center justify-between px-3 py-2 text-xs font-medium text-[#475569] hover:text-[#0F172A] hover:bg-[#F1F5F9] rounded-lg transition-colors"
        >
          <span className="inline-flex items-center gap-2">
            {isDark ? <Sun className="w-3.5 h-3.5 text-[#FBBF24]" /> : <Moon className="w-3.5 h-3.5" />}
            {isDark ? 'Light mode' : 'Dark mode'}
          </span>
          <span
            className={`relative inline-flex h-4 w-7 items-center rounded-full transition-colors ${
              isDark ? 'bg-[#3B82F6]' : 'bg-[#CBD5E1]'
            }`}
          >
            <span
              className={`inline-block h-3 w-3 transform rounded-full bg-white transition-transform ${
                isDark ? 'translate-x-3.5' : 'translate-x-0.5'
              }`}
            />
          </span>
        </button>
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
      <aside className="hidden lg:flex lg:w-[248px] lg:flex-col lg:fixed lg:inset-y-0 bg-white border-r border-[#E2E8F0] print:hidden">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex print:hidden">
          <div className="fixed inset-0 bg-black/30" onClick={() => setMobileNavOpen(false)} />
          <aside className="relative w-[264px] max-w-[82vw] bg-white h-full border-r border-[#E2E8F0] z-10">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-[248px] print:pl-0 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 h-16 bg-white/95 backdrop-blur-sm border-b border-[#E2E8F0] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 print:hidden">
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

          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setCommandOpen(true)}
              aria-label="Open command palette"
              className="inline-flex items-center gap-1.5 h-8 px-2.5 text-xs text-[#64748B] bg-[#F8FAFC] hover:bg-[#F1F5F9] border border-[#E2E8F0] rounded-lg transition-colors whitespace-nowrap"
            >
              <Search className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">Search</span>
              <kbd className="hidden xl:inline-block font-mono text-[10px] text-[#94A3B8] ml-0.5">⌘K</kbd>
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              className="inline-flex items-center justify-center w-8 h-8 text-[#475569] bg-[#F8FAFC] hover:bg-[#F1F5F9] border border-[#E2E8F0] rounded-lg transition-colors shrink-0"
            >
              {isDark ? <Sun className="w-3.5 h-3.5 text-[#FBBF24]" /> : <Moon className="w-3.5 h-3.5" />}
            </button>
            <span className="hidden xl:block text-xs text-[#64748B] whitespace-nowrap shrink-0">
              {todayFormatted}
            </span>
            <FocusTimerToolbar
              timer={focusTimer}
              onQuickLogFocus={async (hours, cycles) => {
                if (!user || !profile) return;
                const exam = getDefaultExamForTrack(profile.examTrack);
                const subject = SUBJECTS_BY_EXAM[exam][0];
                const topic = TOPICS_BY_SUBJECT[subject][0];
                await createStudyLog(user.uid, {
                  date: toLocalDateKey(),
                  exam,
                  subject,
                  topic,
                  hours,
                  notes: `Pomodoro focus session (${cycles} cycle${cycles === 1 ? '' : 's'} today)`,
                });
                await refreshWorkspace(user.uid, profile);
                showToast(`Logged ${hours.toFixed(2)}h focus session`);
              }}
            />
            {renderPrimaryAction()}
          </div>
        </header>

        <main className="flex-1 max-w-[1200px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 print:max-w-none print:px-0 print:py-2">
          {toastMessage && (
            <div className="mb-4 px-4 py-2.5 text-xs font-medium text-[#14532D] bg-[#F0FDF4] border border-[#BBF7D0] rounded-lg print:hidden">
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
              mockResults={mockResults}
              topicStats={topicStats}
              dueFlashcardsCount={dueFlashcardsCount}
              syllabusMasteredCount={syllabusRecords.filter((r) => r.status === 'mastered').length}
              syllabusTotalCount={
                profile.examTrack === 'UPSC'
                  ? 73
                  : profile.examTrack === 'JEE'
                  ? 31
                  : profile.examTrack === 'NEET'
                  ? 32
                  : 115
              }
              onNavigate={setActiveView}
              onPracticeTopic={handlePracticeTopic}
              onScheduleQuickRevision={handleScheduleQuickRevision}
              onToggleTask={handleToggleTask}
              onUpdateTargetExamDate={handleUpdateTargetExamDate}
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
              logs={logs}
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
          ) : activeView === 'mock-tests' ? (
            <MockTestsView
              examTrack={profile.examTrack}
              mockResults={mockResults}
              onRecordAttempt={async (input) => {
                await recordQuizAttempt(user.uid, input);
                await refreshWorkspace(user.uid, profile);
              }}
              onSaveMockResult={async (input) => {
                await saveMockResult(user.uid, input);
                await refreshWorkspace(user.uid, profile);
                showToast('Mock test score saved');
              }}
            />
          ) : activeView === 'ncert-recall' ? (
            <NcertRecallView
              examTrack={profile.examTrack}
              onSaveAsFlashcard={async (input) => {
                await createFlashcard(user.uid, input);
                await refreshWorkspace(user.uid);
                showToast('Saved to spaced-repetition flashcards');
              }}
            />
          ) : activeView === 'concept-lab' ? (
            <ConceptLabView examTrack={profile.examTrack} />
          ) : activeView === 'visual-drills' ? (
            <VisualDrillsView
              examTrack={profile.examTrack}
              onSaveAsFlashcard={async (input) => {
                await createFlashcard(user.uid, input);
                await refreshWorkspace(user.uid);
                showToast('Saved to flashcards');
              }}
            />
          ) : activeView === 'pyq-vault' ? (
            <PyqVaultView
              examTrack={profile.examTrack}
              onPracticeTopic={handlePracticeTopic}
            />
          ) : activeView === 'audio-revision' ? (
            <AudioRevisionView
              examTrack={profile.examTrack}
              weakTopics={weakTopics}
            />
          ) : activeView === 'rank-predictor' ? (
            <CollegePredictorView
              examTrack={profile.examTrack}
              mockResults={mockResults}
            />
          ) : activeView === 'mistakes' ? (
            <MistakeNotebookView
              uid={user.uid}
              examTrack={profile.examTrack}
              attempts={attempts}
              flashcards={flashcards}
              onCreateFlashcard={async (input) => {
                await createFlashcard(user.uid, input);
                await refreshWorkspace(user.uid);
                showToast('Flashcard added to review queue');
              }}
              onReviewFlashcard={async (card, days) => {
                await reviewFlashcard(user.uid, card, days);
                await refreshWorkspace(user.uid);
                showToast(`Next review scheduled in ${days} day${days === 1 ? '' : 's'}`);
              }}
              onDeleteFlashcard={async (cardId) => {
                setFlashcards((prev) => prev.filter((c) => c.id !== cardId));
                await deleteFlashcard(user.uid, cardId);
                showToast('Flashcard removed');
              }}
              onPracticeTopic={handlePracticeTopic}
            />
          ) : activeView === 'syllabus' ? (
            <SyllabusTrackerView
              examTrack={profile.examTrack}
              syllabusRecords={syllabusRecords}
              onSetStatus={async (subject, topic, status) => {
                await setSyllabusChapterStatus(user.uid, subject, topic, status);
                await refreshWorkspace(user.uid);
              }}
              onPracticeTopic={handlePracticeTopic}
              onOpenNotes={handleOpenChapterNote}
            />
          ) : activeView === 'todays-queue' ? (
            <TodaysQueueView
              uid={user.uid}
              tasks={tasks}
              flashcards={flashcards}
              topicStats={topicStats}
              onToggleTask={async (task) => {
                await toggleStudyTaskStatus(user.uid, task.id, task.status === 'pending' ? 'completed' : 'pending');
                await refreshWorkspace(user.uid, profile);
              }}
              onReviewFlashcard={async (card, quality) => {
                const days = quality === 'again' ? 1 : quality === 'good' ? 3 : 7;
                await reviewFlashcard(user.uid, card, days);
                await refreshWorkspace(user.uid, profile);
              }}
              onPracticeTopic={handlePracticeTopic}
              onOpenNote={handleOpenChapterNote}
              onNavigate={setActiveView}
            />
          ) : activeView === 'speed-drills' ? (
            <SpeedDrillsView
              examTrack={profile.examTrack}
              onRecordAttempt={async (attempt) => {
                await recordQuizAttempt(user.uid, attempt);
                await refreshWorkspace(user.uid, profile);
              }}
            />
          ) : activeView === 'challenge-rooms' ? (
            <ChallengeRoomsView
              examTrack={profile.examTrack}
              displayName={profile.displayName || user.displayName || 'Student'}
            />
          ) : activeView === 'voice-viva' ? (
            <VoiceVivaView examTrack={profile.examTrack} />
          ) : activeView === 'essay-studio' ? (
            <EssayStudioView />
          ) : activeView === 'error-scanner' ? (
            <ErrorScannerView
              examTrack={profile.examTrack}
              onSaveFlashcard={async (card) => {
                await createFlashcard(user.uid, card);
                await refreshWorkspace(user.uid, profile);
                showToast('Saved scanned mistake to Flashcards');
              }}
            />
          ) : activeView === 'notes' ? (
            <ChapterNotesView
              uid={user.uid}
              examTrack={profile.examTrack}
              initialTarget={noteTarget}
              onConsumeTarget={handleConsumeNoteTarget}
              bookmarkedIds={bookmarkedIds}
              onToggleBookmark={async (id, nextBookmarked) => {
                setBookmarkedIds((prev) =>
                  nextBookmarked
                    ? Array.from(new Set([...prev, id]))
                    : prev.filter((item) => item !== id)
                );
                await toggleFormulaBookmark(user.uid, id, nextBookmarked);
              }}
              onPracticeTopic={handlePracticeTopic}
              onScheduleRevisionPlan={async (exam, subject, topic) => {
                const intervals = [1, 3, 7, 21];
                const now = new Date();
                const batch = intervals.map((day) => {
                  const dt = new Date(now.getFullYear(), now.getMonth(), now.getDate() + day);
                  const dateKey = toLocalDateKey(dt);
                  return {
                    title: `Revise ${topic} (Day ${day})`,
                    exam,
                    subject,
                    topic,
                    plannedDate: dateKey,
                    durationMinutes: day <= 3 ? 25 : 20,
                    priority: (day === 1 ? 'High' : 'Medium') as 'High' | 'Medium',
                    notes: `Spaced repetition reminder (Day ${day} of 1-3-7-21 cycle) for chapter notes.`,
                  };
                });
                await createStudyTasksBatch(user.uid, batch);
                await refreshWorkspace(user.uid);
                showToast('Added 1-3-7-21 day revision alerts to Study Planner');
              }}
            />
          ) : activeView === 'notes-importer' ? (
            <NotesImporterView
              examTrack={profile.examTrack}
              onSaveFlashcardsBatch={async (cards) => {
                for (const card of cards) {
                  await createFlashcard(user.uid, card);
                }
                await refreshWorkspace(user.uid);
                showToast(`Saved ${cards.length} flashcards from your notes`);
              }}
            />
          ) : activeView === 'mains-evaluator' ? (
            <MainsEvaluatorView uid={user.uid} />
          ) : activeView === 'current-affairs' ? (
            <CurrentAffairsDigestView onOpenNotes={handleOpenChapterNote} />
          ) : activeView === 'map-drills' ? (
            <MapDiagramDrillsView />
          ) : activeView === 'formulas' ? (
            <FormulaLibraryView
              uid={user.uid}
              examTrack={profile.examTrack}
              bookmarkedIds={bookmarkedIds}
              onToggleBookmark={async (sheetId, nextBookmarked) => {
                setBookmarkedIds((prev) =>
                  nextBookmarked
                    ? Array.from(new Set([...prev, sheetId]))
                    : prev.filter((id) => id !== sheetId)
                );
                await toggleFormulaBookmark(user.uid, sheetId, nextBookmarked);
              }}
            />
          ) : activeView === 'groups' ? (
            <StudyGroupsView
              uid={user.uid}
              examTrack={profile.examTrack}
              displayLabel={groupDisplayLabel}
              weeklyHours={groupWeeklyHours}
              quizAccuracy={groupQuizAccuracy}
              memberships={memberships}
              onMembershipsChanged={() => refreshWorkspace(user.uid)}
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
              focusTimer={focusTimer}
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
      <CommandPalette
        open={commandOpen}
        onClose={() => setCommandOpen(false)}
        views={NAV_SECTIONS.flatMap((s) => s.items.map(({ id, label }) => ({ id, label })))}
        onNavigate={setActiveView}
        onOpenNote={handleOpenChapterNote}
        onToggleTimer={focusTimer.toggleRunning}
        timerRunning={focusTimer.running}
        onExportIcs={() => {
          const { exportedCount } = exportStudyScheduleIcs(tasks, user.uid);
          showToast(
            exportedCount > 0
              ? `Exported ${exportedCount} schedule event(s) to .ics`
              : 'No pending tasks or due note revisions to export'
          );
        }}
        onEnableNotifications={() => {
          void focusTimer.toggleNotifications().then((ok) => {
            showToast(ok ? 'Pomodoro browser alerts enabled' : 'Pomodoro browser alerts disabled');
          });
        }}
        isDark={isDark}
        onToggleTheme={toggleTheme}
      />
      <OfflineIndicator />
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
