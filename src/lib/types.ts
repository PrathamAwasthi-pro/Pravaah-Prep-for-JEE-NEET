import type { Timestamp } from 'firebase/firestore';
import type {
  DifficultyLevel,
  ExamTrack,
  ExamType,
  Subject,
  TaskPriority,
  TaskStatus,
} from './curriculum';

export type LeaderboardPrivacyMode = 'hidden' | 'anonymous' | 'pseudonym' | 'public';
export type LeaderboardPublicPrivacy = 'anonymous' | 'pseudonym' | 'public';
export type ProficiencyLevel = 'Foundation' | 'Intermediate' | 'Advanced';

export interface UserProfile {
  uid: string;
  displayName: string;
  examTrack: ExamTrack;
  dailyTargetHours: number;
  targetExamDate?: string;
  sampleDataLoaded: boolean;
  leaderboardMode?: LeaderboardPrivacyMode;
  leaderboardAlias?: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface LeaderboardEntry {
  uid: string;
  displayLabel: string;
  privacyMode: LeaderboardPublicPrivacy;
  examTrack: ExamTrack;
  dailyHours: number;
  weeklyHours: number;
  quizAccuracy: number;
  questionsSolved: number;
  tasksCompleted: number;
  progressScore: number;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface DoubtBreakdown {
  parsedQuestion: string;
  concept: string;
  givenAndGoal: string;
  steps: string[];
  finalAnswer: string;
  commonTrap: string;
  keyTakeaway: string;
  proficiencyLevel: ProficiencyLevel;
}

export interface StudyTask {
  id: string;
  ownerId: string;
  title: string;
  exam: ExamType;
  subject: Subject;
  topic: string;
  plannedDate: string;
  durationMinutes: number;
  priority: TaskPriority;
  status: TaskStatus;
  notes: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface StudyLog {
  id: string;
  ownerId: string;
  date: string;
  exam: ExamType;
  subject: Subject;
  topic: string;
  hours: number;
  notes: string;
  createdAt?: Timestamp | null;
}

export interface QuizAttempt {
  id: string;
  ownerId: string;
  exam: ExamType;
  subject: Subject;
  topic: string;
  difficulty: DifficultyLevel;
  question: string;
  options: string[];
  selectedIndex: number;
  correctIndex: number;
  isCorrect: boolean;
  explanation: string;
  timeSeconds: number;
  createdAt?: Timestamp | null;
}

export interface ChatMessage {
  id: string;
  ownerId: string;
  role: 'user' | 'assistant';
  exam: ExamType;
  subject: Subject;
  topic: string;
  text: string;
  createdAt?: Timestamp | null;
}

export interface TopicStat {
  key: string;
  exam: ExamType;
  subject: Subject;
  topic: string;
  total: number;
  correct: number;
  accuracy: number;
  avgTimeSeconds: number;
  status: 'Weak' | 'Improving' | 'Strong';
}

export interface GeneratedQuestion {
  exam: ExamType;
  subject: Subject;
  topic: string;
  difficulty: DifficultyLevel;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface GeneratedPlanTask {
  title: string;
  exam: ExamType;
  subject: Subject;
  topic: string;
  dayOffset: number;
  durationMinutes: number;
  priority: TaskPriority;
  notes: string;
}

export type AppView = 'dashboard' | 'doubt-solver' | 'quiz' | 'planner' | 'weak-topics' | 'study-log' | 'leaderboard';
