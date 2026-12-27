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

export type QuestionFormat = 'mcq' | 'numerical' | 'assertion-reason' | 'match-column';

export interface GeneratedQuestion {
  exam: ExamType;
  subject: Subject;
  topic: string;
  difficulty: DifficultyLevel;
  format?: QuestionFormat;
  question: string;
  options: string[];
  correctIndex: number;
  numericAnswer?: number;
  tolerance?: number;
  explanation: string;
}

export interface NcertRecallItem {
  id: string;
  kind: 'true-false' | 'fill-blank';
  statement: string;
  answer: string;
  explanation: string;
  trapNote: string;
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

export type SyllabusStatus = 'not_started' | 'in_progress' | 'mastered';

export interface MockResult {
  id: string;
  ownerId: string;
  title: string;
  exam: ExamType;
  subjectScope: string;
  totalQuestions: number;
  correctCount: number;
  incorrectCount: number;
  unansweredCount: number;
  score: number;
  maxScore: number;
  durationSeconds: number;
  createdAt?: Timestamp | null;
}

export interface Flashcard {
  id: string;
  ownerId: string;
  exam: ExamType;
  subject: Subject;
  topic: string;
  front: string;
  back: string;
  intervalDays: number;
  nextReviewDate: string;
  reviewCount: number;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface SyllabusProgressRecord {
  id: string;
  ownerId: string;
  subject: Subject;
  topic: string;
  status: SyllabusStatus;
  updatedAt?: Timestamp | null;
}

export interface FormulaSheet {
  id: string;
  subject: Subject;
  topic: string;
  exam: ExamTrack;
  summary: string;
  entries: Array<{ label: string; formula: string; note: string }>;
}

export interface GroupMembership {
  id: string;
  ownerId: string;
  groupId: string;
  groupName: string;
  inviteCode: string;
  joinedAt?: Timestamp | null;
}

export interface StudyGroup {
  id: string;
  name: string;
  inviteCode: string;
  examTrack: ExamTrack;
  weeklyGoalHours: number;
  challengePrompt: string;
  creatorId: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface GroupMember {
  uid: string;
  displayLabel: string;
  weeklyHours: number;
  quizAccuracy: number;
  joinedAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface GroupNote {
  id: string;
  authorId: string;
  authorLabel: string;
  subject: Subject;
  text: string;
  createdAt?: Timestamp | null;
}

export type ErrorTag =
  | 'Conceptual gap'
  | 'Silly calculation'
  | 'Misread question'
  | 'Time pressure'
  | 'Guess';

export interface ScannedFlashcard {
  front: string;
  back: string;
  subject: Subject;
  topic: string;
}

export interface AudioSegment {
  heading: string;
  text: string;
}

export interface AudioScriptResponse {
  title: string;
  estimatedSeconds: number;
  segments: AudioSegment[];
}

export interface PyqSample {
  yearTag: string;
  concept: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  frequencyNote: string;
}

export type AppView =
  | 'dashboard'
  | 'todays-queue'
  | 'doubt-solver'
  | 'quiz'
  | 'mock-tests'
  | 'speed-drills'
  | 'challenge-rooms'
  | 'ncert-recall'
  | 'concept-lab'
  | 'visual-drills'
  | 'pyq-vault'
  | 'audio-revision'
  | 'voice-viva'
  | 'rank-predictor'
  | 'planner'
  | 'weak-topics'
  | 'mistakes'
  | 'error-scanner'
  | 'syllabus'
  | 'notes'
  | 'notes-importer'
  | 'mains-evaluator'
  | 'essay-studio'
  | 'current-affairs'
  | 'map-drills'
  | 'formulas'
  | 'study-log'
  | 'groups'
  | 'leaderboard';

