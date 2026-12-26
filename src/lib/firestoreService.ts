import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  addDays,
  FIELD_LIMITS,
  toLocalDateKey,
  type DifficultyLevel,
  type ExamTrack,
  type ExamType,
  type Subject,
  type TaskPriority,
  type TaskStatus,
} from './curriculum';
import { db, handleFirestoreError, OperationType } from './firebase';
import type {
  ChatMessage,
  LeaderboardEntry,
  LeaderboardPublicPrivacy,
  QuizAttempt,
  StudyLog,
  StudyTask,
  UserProfile,
} from './types';

function sanitizeString(value: string, maxLen: number): string {
  return value.trim().slice(0, maxLen);
}

function makeSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, FIELD_LIMITS.idMax);
}

export async function ensureUserProfile(
  uid: string,
  displayName: string
): Promise<UserProfile> {
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as UserProfile;
    }
    const cleanName = sanitizeString(displayName || 'Student', FIELD_LIMITS.displayNameMax) || 'Student';
    const payload = {
      uid,
      displayName: cleanName,
      examTrack: 'Both' as ExamTrack,
      dailyTargetHours: 6,
      sampleDataLoaded: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, payload);
    const created = await getDoc(ref);
    return created.data() as UserProfile;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function updateUserProfile(
  uid: string,
  patch: Partial<
    Pick<
      UserProfile,
      'displayName' | 'examTrack' | 'dailyTargetHours' | 'targetExamDate' | 'leaderboardMode' | 'leaderboardAlias'
    >
  >
): Promise<void> {
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  const updatePayload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (patch.displayName !== undefined) {
    updatePayload.displayName = sanitizeString(patch.displayName, FIELD_LIMITS.displayNameMax) || 'Student';
  }
  if (patch.examTrack !== undefined) {
    updatePayload.examTrack = patch.examTrack;
  }
  if (patch.dailyTargetHours !== undefined) {
    updatePayload.dailyTargetHours = Math.max(0.5, Math.min(16, Number(patch.dailyTargetHours) || 6));
  }
  if (patch.targetExamDate !== undefined && FIELD_LIMITS.datePattern.test(patch.targetExamDate)) {
    updatePayload.targetExamDate = patch.targetExamDate;
  }
  if (patch.leaderboardMode !== undefined) {
    updatePayload.leaderboardMode = patch.leaderboardMode;
  }
  if (patch.leaderboardAlias !== undefined) {
    updatePayload.leaderboardAlias = sanitizeString(patch.leaderboardAlias, 40);
  }
  try {
    await updateDoc(ref, updatePayload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function fetchUserWorkspace(uid: string): Promise<{
  tasks: StudyTask[];
  logs: StudyLog[];
  attempts: QuizAttempt[];
  messages: ChatMessage[];
}> {
  const basePath = `users/${uid}`;
  try {
    const [tasksSnap, logsSnap, attemptsSnap, msgsSnap] = await Promise.all([
      getDocs(
        query(collection(db, 'users', uid, 'studyTasks'), where('ownerId', '==', uid), limit(100))
      ),
      getDocs(
        query(collection(db, 'users', uid, 'studyLogs'), where('ownerId', '==', uid), limit(120))
      ),
      getDocs(
        query(collection(db, 'users', uid, 'quizAttempts'), where('ownerId', '==', uid), limit(150))
      ),
      getDocs(
        query(collection(db, 'users', uid, 'chatMessages'), where('ownerId', '==', uid), limit(60))
      ),
    ]);

    const toMillis = (ts: { toMillis?: () => number } | null | undefined): number =>
      ts && typeof ts.toMillis === 'function' ? ts.toMillis() : 0;

    const tasks: StudyTask[] = tasksSnap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<StudyTask, 'id'>) }))
      .sort((a, b) => a.plannedDate.localeCompare(b.plannedDate) || toMillis(b.createdAt) - toMillis(a.createdAt));

    const logs: StudyLog[] = logsSnap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<StudyLog, 'id'>) }))
      .sort((a, b) => b.date.localeCompare(a.date) || toMillis(b.createdAt) - toMillis(a.createdAt));

    const attempts: QuizAttempt[] = attemptsSnap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<QuizAttempt, 'id'>) }))
      .sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));

    const messages: ChatMessage[] = msgsSnap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<ChatMessage, 'id'>) }))
      .sort((a, b) => toMillis(a.createdAt) - toMillis(b.createdAt));

    return { tasks, logs, attempts, messages };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, basePath);
  }
}

export async function createStudyTask(
  uid: string,
  input: {
    title: string;
    exam: ExamType;
    subject: Subject;
    topic: string;
    plannedDate: string;
    durationMinutes: number;
    priority: TaskPriority;
    notes: string;
  }
): Promise<string> {
  const id = makeSafeId('task');
  const path = `users/${uid}/studyTasks/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'studyTasks', id), {
      ownerId: uid,
      title: sanitizeString(input.title, FIELD_LIMITS.titleMax) || 'Study session',
      exam: input.exam,
      subject: input.subject,
      topic: sanitizeString(input.topic, FIELD_LIMITS.topicMax) || 'Core revision',
      plannedDate: FIELD_LIMITS.datePattern.test(input.plannedDate) ? input.plannedDate : toLocalDateKey(),
      durationMinutes: Math.max(10, Math.min(480, Math.round(Number(input.durationMinutes) || 60))),
      priority: input.priority,
      status: 'pending' as TaskStatus,
      notes: sanitizeString(input.notes, FIELD_LIMITS.taskNotesMax),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function createStudyTasksBatch(
  uid: string,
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
): Promise<void> {
  const path = `users/${uid}/studyTasks`;
  try {
    const batch = writeBatch(db);
    items.slice(0, 14).forEach((input, idx) => {
      const id = makeSafeId(`plan${idx}`);
      const ref = doc(db, 'users', uid, 'studyTasks', id);
      batch.set(ref, {
        ownerId: uid,
        title: sanitizeString(input.title, FIELD_LIMITS.titleMax) || 'Study session',
        exam: input.exam,
        subject: input.subject,
        topic: sanitizeString(input.topic, FIELD_LIMITS.topicMax) || 'Core revision',
        plannedDate: FIELD_LIMITS.datePattern.test(input.plannedDate) ? input.plannedDate : toLocalDateKey(),
        durationMinutes: Math.max(10, Math.min(480, Math.round(Number(input.durationMinutes) || 60))),
        priority: input.priority,
        status: 'pending' as TaskStatus,
        notes: sanitizeString(input.notes, FIELD_LIMITS.taskNotesMax),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function updateStudyTaskDetails(
  uid: string,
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
): Promise<void> {
  const path = `users/${uid}/studyTasks/${taskId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'studyTasks', taskId), {
      title: sanitizeString(patch.title, FIELD_LIMITS.titleMax) || 'Study session',
      exam: patch.exam,
      subject: patch.subject,
      topic: sanitizeString(patch.topic, FIELD_LIMITS.topicMax) || 'Core revision',
      plannedDate: FIELD_LIMITS.datePattern.test(patch.plannedDate) ? patch.plannedDate : toLocalDateKey(),
      durationMinutes: Math.max(10, Math.min(480, Math.round(Number(patch.durationMinutes) || 60))),
      priority: patch.priority,
      notes: sanitizeString(patch.notes, FIELD_LIMITS.taskNotesMax),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function toggleStudyTaskStatus(
  uid: string,
  taskId: string,
  nextStatus: TaskStatus
): Promise<void> {
  const path = `users/${uid}/studyTasks/${taskId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'studyTasks', taskId), {
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteStudyTask(uid: string, taskId: string): Promise<void> {
  const path = `users/${uid}/studyTasks/${taskId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'studyTasks', taskId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function createStudyLog(
  uid: string,
  input: {
    date: string;
    exam: ExamType;
    subject: Subject;
    topic: string;
    hours: number;
    notes: string;
  }
): Promise<string> {
  const id = makeSafeId('log');
  const path = `users/${uid}/studyLogs/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'studyLogs', id), {
      ownerId: uid,
      date: FIELD_LIMITS.datePattern.test(input.date) ? input.date : toLocalDateKey(),
      exam: input.exam,
      subject: input.subject,
      topic: sanitizeString(input.topic, FIELD_LIMITS.topicMax) || 'General revision',
      hours: Math.max(0.1, Math.min(16, Number(Number(input.hours).toFixed(2)) || 0.5)),
      notes: sanitizeString(input.notes, FIELD_LIMITS.logNotesMax),
      createdAt: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteStudyLog(uid: string, logId: string): Promise<void> {
  const path = `users/${uid}/studyLogs/${logId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'studyLogs', logId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function recordQuizAttempt(
  uid: string,
  input: {
    exam: ExamType;
    subject: Subject;
    topic: string;
    difficulty: DifficultyLevel;
    question: string;
    options: string[];
    selectedIndex: number;
    correctIndex: number;
    explanation: string;
    timeSeconds: number;
  }
): Promise<string> {
  const id = makeSafeId('quiz');
  const path = `users/${uid}/quizAttempts/${id}`;
  const selectedIndex = Math.max(0, Math.min(3, Math.round(input.selectedIndex)));
  const correctIndex = Math.max(0, Math.min(3, Math.round(input.correctIndex)));
  const options = input.options.slice(0, 4).map((opt) => sanitizeString(opt, FIELD_LIMITS.optionMax) || 'Option');
  while (options.length < 4) options.push('—');

  try {
    await setDoc(doc(db, 'users', uid, 'quizAttempts', id), {
      ownerId: uid,
      exam: input.exam,
      subject: input.subject,
      topic: sanitizeString(input.topic, FIELD_LIMITS.topicMax) || 'General',
      difficulty: input.difficulty,
      question: sanitizeString(input.question, FIELD_LIMITS.questionMax) || 'Question',
      options,
      selectedIndex,
      correctIndex,
      isCorrect: selectedIndex === correctIndex,
      explanation: sanitizeString(input.explanation, FIELD_LIMITS.explanationMax),
      timeSeconds: Math.max(1, Math.min(3600, Math.round(input.timeSeconds || 30))),
      createdAt: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function saveChatMessage(
  uid: string,
  input: {
    role: 'user' | 'assistant';
    exam: ExamType;
    subject: Subject;
    topic: string;
    text: string;
  }
): Promise<string> {
  const id = makeSafeId('msg');
  const path = `users/${uid}/chatMessages/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'chatMessages', id), {
      ownerId: uid,
      role: input.role,
      exam: input.exam,
      subject: input.subject,
      topic: sanitizeString(input.topic, FIELD_LIMITS.topicMax),
      text: sanitizeString(input.text, FIELD_LIMITS.chatTextMax) || ' ',
      createdAt: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function clearChatMessages(uid: string, messageIds: string[]): Promise<void> {
  if (messageIds.length === 0) return;
  const path = `users/${uid}/chatMessages`;
  try {
    const batch = writeBatch(db);
    messageIds.slice(0, 60).forEach((id) => {
      batch.delete(doc(db, 'users', uid, 'chatMessages', id));
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// Explicit user-triggered sample data loader (10 documents max, guarded by one-way profile flag)
export async function loadSamplePrepData(uid: string, track: ExamTrack): Promise<void> {
  const path = `users/${uid}`;
  const today = toLocalDateKey();
  const isNeetOnly = track === 'NEET';
  const isUpscOnly = track === 'UPSC';
  const batch = writeBatch(db);

  try {
    batch.update(doc(db, 'users', uid), {
      sampleDataLoaded: true,
      updatedAt: serverTimestamp(),
    });

    const sampleTasks = isUpscOnly
      ? [
          {
            title: 'Revise Fundamental Rights & Constitutional Writs (Art 12–35)',
            exam: 'UPSC' as ExamType,
            subject: 'Polity' as Subject,
            topic: 'Fundamental Rights & Duties',
            plannedDate: today,
            durationMinutes: 90,
            priority: 'High' as TaskPriority,
            notes: 'Compare Art 32 vs Art 226 writ scope and FRs restricted to citizens.',
          },
          {
            title: 'Practice RBI Monetary Policy & Inflation MCQs',
            exam: 'UPSC' as ExamType,
            subject: 'Economy' as Subject,
            topic: 'Inflation, CPI/WPI & Monetary Policy',
            plannedDate: today,
            durationMinutes: 60,
            priority: 'High' as TaskPriority,
            notes: 'Map Repo, SDF, CRR/SLR transmission and CPI vs GDP deflator traps.',
          },
          {
            title: 'Modern History timeline drill: 1919–1947 milestones',
            exam: 'UPSC' as ExamType,
            subject: 'History' as Subject,
            topic: 'Gandhian Era & Freedom Struggle',
            plannedDate: addDays(today, 1),
            durationMinutes: 75,
            priority: 'Medium' as TaskPriority,
            notes: 'Sequence Acts, pacts, round table conferences, and Quit India features.',
          },
        ]
      : [
          {
            title: 'Revise Electrostatic Potential & Gauss Law PYQs',
            exam: (isNeetOnly ? 'NEET' : 'JEE') as ExamType,
            subject: 'Physics' as Subject,
            topic: 'Electrostatics & Capacitance',
            plannedDate: today,
            durationMinutes: 90,
            priority: 'High' as TaskPriority,
            notes: 'Solve 20 mixed conceptual and numerical problems focusing on conductor cavities.',
          },
          {
            title: 'Reaction mechanisms recap: GOC & Inductive Effects',
            exam: (isNeetOnly ? 'NEET' : 'JEE') as ExamType,
            subject: 'Chemistry' as Subject,
            topic: 'General Organic Chemistry',
            plannedDate: today,
            durationMinutes: 60,
            priority: 'High' as TaskPriority,
            notes: 'Compare acidity/basicity orders and resonance stability edge cases.',
          },
          isNeetOnly
            ? {
                title: 'NCERT line-by-line review: Lac Operon & Transcription',
                exam: 'NEET' as ExamType,
                subject: 'Biology' as Subject,
                topic: 'Genetics & Molecular Inheritance',
                plannedDate: addDays(today, 1),
                durationMinutes: 75,
                priority: 'Medium' as TaskPriority,
                notes: 'Annotate enzyme roles and prokaryotic vs eukaryotic differences.',
              }
            : {
                title: 'Timed drill: Definite Integration properties',
                exam: 'JEE' as ExamType,
                subject: 'Mathematics' as Subject,
                topic: 'Definite & Indefinite Integration',
                plannedDate: addDays(today, 1),
                durationMinutes: 75,
                priority: 'Medium' as TaskPriority,
                notes: 'Practice King property and symmetry reductions under 3 minutes per problem.',
              },
        ];

    sampleTasks.forEach((task, i) => {
      const id = makeSafeId(`seed_task_${i}`);
      batch.set(doc(db, 'users', uid, 'studyTasks', id), {
        ownerId: uid,
        ...task,
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });

    const sampleLogs = isUpscOnly
      ? [
          {
            date: addDays(today, -3),
            exam: 'UPSC' as ExamType,
            subject: 'Polity' as Subject,
            topic: 'Fundamental Rights & Duties',
            hours: 2.5,
            notes: 'Revised Laxmikanth Part III and landmark SC cases.',
          },
          {
            date: addDays(today, -2),
            exam: 'UPSC' as ExamType,
            subject: 'Economy' as Subject,
            topic: 'Inflation, CPI/WPI & Monetary Policy',
            hours: 3.0,
            notes: 'Practiced RBI policy tools and budget deficit formulas.',
          },
          {
            date: addDays(today, -1),
            exam: 'UPSC' as ExamType,
            subject: 'Geography' as Subject,
            topic: 'Climatology & Monsoon Mechanism',
            hours: 3.0,
            notes: 'Reviewed jet streams, El Niño, and Indian Ocean Dipole.',
          },
          {
            date: today,
            exam: 'UPSC' as ExamType,
            subject: 'Current Affairs' as Subject,
            topic: 'Government Schemes & Welfare Missions',
            hours: 1.5,
            notes: 'Daily newspaper synthesis and PIB scheme highlights.',
          },
        ]
      : [
          {
            date: addDays(today, -3),
            exam: (isNeetOnly ? 'NEET' : 'JEE') as ExamType,
            subject: 'Physics' as Subject,
            topic: 'Electrostatics & Capacitance',
            hours: 2.5,
            notes: 'Worked through electric flux and dipole torque problems.',
          },
          {
            date: addDays(today, -2),
            exam: (isNeetOnly ? 'NEET' : 'JEE') as ExamType,
            subject: 'Chemistry' as Subject,
            topic: 'General Organic Chemistry',
            hours: 3.0,
            notes: 'Mapped carbocation rearrangement rules and aromaticity.',
          },
          {
            date: addDays(today, -1),
            exam: (isNeetOnly ? 'NEET' : 'JEE') as ExamType,
            subject: (isNeetOnly ? 'Biology' : 'Mathematics') as Subject,
            topic: isNeetOnly ? 'Genetics & Molecular Inheritance' : 'Definite & Indefinite Integration',
            hours: 3.5,
            notes: isNeetOnly ? 'Completed NCERT chapter summary & diagrams.' : 'Solved 25 integration exercises.',
          },
          {
            date: today,
            exam: (isNeetOnly ? 'NEET' : 'JEE') as ExamType,
            subject: 'Physics' as Subject,
            topic: 'Current Electricity',
            hours: 2.0,
            notes: 'Kirchhoff loop problems and Wheatstone bridge practice.',
          },
        ];

    sampleLogs.forEach((log, i) => {
      const id = makeSafeId(`seed_log_${i}`);
      batch.set(doc(db, 'users', uid, 'studyLogs', id), {
        ownerId: uid,
        ...log,
        createdAt: serverTimestamp(),
      });
    });

    const sampleAttempts = isUpscOnly
      ? [
          {
            exam: 'UPSC' as ExamType,
            subject: 'Polity' as Subject,
            topic: 'Fundamental Rights & Duties',
            difficulty: 'Moderate' as DifficultyLevel,
            question: 'Which of the following Fundamental Rights is available ONLY to citizens of India and NOT to foreigners?',
            options: ['Article 14 (Equality before law)', 'Article 19 (Six fundamental freedoms)', 'Article 21 (Protection of life & personal liberty)', 'Article 25 (Freedom of conscience)'],
            selectedIndex: 1,
            correctIndex: 1,
            explanation: 'Articles 15, 16, 19, 29, and 30 are exclusively guaranteed to citizens of India; Articles 14, 20, 21, 21A, 22, 23, 24, 25–28 apply to both citizens and foreigners.',
            timeSeconds: 52,
          },
          {
            exam: 'UPSC' as ExamType,
            subject: 'Economy' as Subject,
            topic: 'Inflation, CPI/WPI & Monetary Policy',
            difficulty: 'Exam Level' as DifficultyLevel,
            question: 'If the Reserve Bank of India raises the Cash Reserve Ratio (CRR), what is the immediate likely effect on commercial banks?',
            options: ['Lending capacity increases', 'Available lendable funds decrease', 'Government bond yields collapse to zero', 'Interest rates automatically fall'],
            selectedIndex: 0,
            correctIndex: 1,
            explanation: 'Higher CRR requires commercial banks to park a larger share of NDTL with the RBI in cash, immediately reducing liquidity available for lending and tightening money supply.',
            timeSeconds: 61,
          },
          {
            exam: 'UPSC' as ExamType,
            subject: 'Environment' as Subject,
            topic: 'Environmental Laws (EPA, WPA, EIA)',
            difficulty: 'Moderate' as DifficultyLevel,
            question: 'The Environment (Protection) Act, 1986 was enacted under which constitutional provision?',
            options: ['Article 252 (Consent of states)', 'Article 253 (Implementing international agreements)', 'Article 249 (Rajya Sabha resolution)', 'Article 352 (National Emergency)'],
            selectedIndex: 1,
            correctIndex: 1,
            explanation: 'EPA 1986 was enacted under Article 253 to give effect to decisions taken at the 1972 UN Stockholm Conference on the Human Environment.',
            timeSeconds: 45,
          },
        ]
      : [
          {
            exam: (isNeetOnly ? 'NEET' : 'JEE') as ExamType,
            subject: 'Physics' as Subject,
            topic: 'Electrostatics & Capacitance',
            difficulty: 'Moderate' as DifficultyLevel,
            question: 'A parallel plate capacitor with air has capacitance C. When half the distance is filled with a dielectric of constant K = 4, the new capacitance becomes:',
            options: ['8C / 5', '5C / 2', '2C', '4C / 3'],
            selectedIndex: 1,
            correctIndex: 0,
            explanation: 'Treat it as two capacitors in series: C₁ = 2C (air) and C₂ = 2KC = 8C (dielectric). 1/Ceq = 1/2C + 1/8C = 5/8C → Ceq = 8C/5.',
            timeSeconds: 74,
          },
          {
            exam: (isNeetOnly ? 'NEET' : 'JEE') as ExamType,
            subject: 'Chemistry' as Subject,
            topic: 'General Organic Chemistry',
            difficulty: 'Foundation' as DifficultyLevel,
            question: 'Which of the following intermediates is stabilized by both resonance and hyperconjugation?',
            options: ['CH₃⁺', 'CH₂=CH−CH₂⁺', 'CH₃−CH=CH−CH₂⁺', 'CF₃⁺'],
            selectedIndex: 2,
            correctIndex: 2,
            explanation: 'In CH₃−CH=CH−CH₂⁺, the allylic carbocation is resonance-stabilized and the terminal CH₃ group adds hyperconjugation.',
            timeSeconds: 48,
          },
          isNeetOnly
            ? {
                exam: 'NEET' as ExamType,
                subject: 'Biology' as Subject,
                topic: 'Genetics & Molecular Inheritance',
                difficulty: 'Exam Level' as DifficultyLevel,
                question: 'During DNA replication in prokaryotes, which enzyme removes RNA primers and fills the gaps with DNA nucleotides?',
                options: ['DNA Polymerase I', 'DNA Polymerase III', 'DNA Helicase', 'RNA Primase'],
                selectedIndex: 1,
                correctIndex: 0,
                explanation: 'DNA Polymerase I possesses 5′→3′ exonuclease activity to excise RNA primers and 5′→3′ polymerase activity to replace them with DNA.',
                timeSeconds: 56,
              }
            : {
                exam: 'JEE' as ExamType,
                subject: 'Mathematics' as Subject,
                topic: 'Definite & Indefinite Integration',
                difficulty: 'Exam Level' as DifficultyLevel,
                question: 'Evaluate the definite integral ∫₀^(π/2) [sin x / (sin x + cos x)] dx.',
                options: ['π / 2', 'π / 4', 'π / 8', '1'],
                selectedIndex: 1,
                correctIndex: 1,
                explanation: 'Applying King property x → π/2 − x swaps sin x and cos x. Adding both integrals yields 2I = ∫₀^(π/2) 1 dx = π/2, so I = π/4.',
                timeSeconds: 62,
              },
        ];

    sampleAttempts.forEach((a, i) => {
      const id = makeSafeId(`seed_quiz_${i}`);
      batch.set(doc(db, 'users', uid, 'quizAttempts', id), {
        ownerId: uid,
        ...a,
        isCorrect: a.selectedIndex === a.correctIndex,
        createdAt: serverTimestamp(),
      });
    });

    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

// ------------------------------------------------------------------
// Opt-in PII-free Peer Leaderboard helpers (/leaderboard/{uid})
// ------------------------------------------------------------------
export async function fetchLeaderboard(): Promise<LeaderboardEntry[]> {
  const path = 'leaderboard';
  try {
    const snap = await getDocs(
      query(
        collection(db, 'leaderboard'),
        where('privacyMode', 'in', ['anonymous', 'pseudonym', 'public']),
        limit(50)
      )
    );
    return snap.docs
      .map((d) => d.data() as LeaderboardEntry)
      .sort((a, b) => b.progressScore - a.progressScore || b.weeklyHours - a.weeklyHours);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export function buildDisplayLabelForPrivacy(
  uid: string,
  displayName: string,
  mode: LeaderboardPublicPrivacy,
  alias?: string
): string {
  if (mode === 'anonymous') {
    const suffix = uid.slice(-4).toUpperCase().replace(/[^A-Z0-9]/g, 'X');
    return `Aspirant #${suffix}`;
  }
  if (mode === 'pseudonym') {
    const cleanAlias = (alias || '').trim().slice(0, 40);
    if (cleanAlias) return cleanAlias;
    return `Scholar ${uid.slice(-3).toUpperCase()}`;
  }
  const firstWord = (displayName || 'Student').trim().split(/\s+/)[0] || 'Student';
  return firstWord.slice(0, 40);
}

export async function syncLeaderboardEntry(
  uid: string,
  input: {
    displayLabel: string;
    privacyMode: LeaderboardPublicPrivacy;
    examTrack: ExamTrack;
    dailyHours: number;
    weeklyHours: number;
    quizAccuracy: number;
    questionsSolved: number;
    tasksCompleted: number;
    progressScore: number;
  }
): Promise<void> {
  const path = `leaderboard/${uid}`;
  const ref = doc(db, 'leaderboard', uid);
  const cleanPayload = {
    uid,
    displayLabel: sanitizeString(input.displayLabel, 40) || 'Aspirant',
    privacyMode: input.privacyMode,
    examTrack: input.examTrack,
    dailyHours: Number(Math.max(0, Math.min(24, input.dailyHours)).toFixed(1)),
    weeklyHours: Number(Math.max(0, Math.min(168, input.weeklyHours)).toFixed(1)),
    quizAccuracy: Number(Math.max(0, Math.min(100, input.quizAccuracy)).toFixed(1)),
    questionsSolved: Math.max(0, Math.min(100000, Math.round(input.questionsSolved))),
    tasksCompleted: Math.max(0, Math.min(100000, Math.round(input.tasksCompleted))),
    progressScore: Number(Math.max(0, Math.min(100, input.progressScore)).toFixed(1)),
    updatedAt: serverTimestamp(),
  };

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        displayLabel: cleanPayload.displayLabel,
        privacyMode: cleanPayload.privacyMode,
        examTrack: cleanPayload.examTrack,
        dailyHours: cleanPayload.dailyHours,
        weeklyHours: cleanPayload.weeklyHours,
        quizAccuracy: cleanPayload.quizAccuracy,
        questionsSolved: cleanPayload.questionsSolved,
        tasksCompleted: cleanPayload.tasksCompleted,
        progressScore: cleanPayload.progressScore,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ...cleanPayload,
        createdAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function removeLeaderboardEntry(uid: string): Promise<void> {
  const path = `leaderboard/${uid}`;
  try {
    const ref = doc(db, 'leaderboard', uid);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await deleteDoc(ref);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

