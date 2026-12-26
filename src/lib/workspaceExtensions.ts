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
  type ExamTrack,
  type ExamType,
  type Subject,
} from './curriculum';
import { db, handleFirestoreError, OperationType } from './firebase';
import type {
  Flashcard,
  GroupMember,
  GroupMembership,
  GroupNote,
  MockResult,
  StudyGroup,
  SyllabusProgressRecord,
  SyllabusStatus,
} from './types';

function makeSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, FIELD_LIMITS.idMax);
}

export function makeChapterId(subject: Subject, topic: string): string {
  return `${subject}_${topic}`.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 100);
}

function toMillis(ts: { toMillis?: () => number } | null | undefined): number {
  return ts && typeof ts.toMillis === 'function' ? ts.toMillis() : 0;
}

export async function fetchExtendedWorkspace(uid: string): Promise<{
  mockResults: MockResult[];
  flashcards: Flashcard[];
  syllabusRecords: SyllabusProgressRecord[];
  bookmarkedIds: string[];
  memberships: GroupMembership[];
}> {
  const basePath = `users/${uid}`;
  try {
    const [mockSnap, cardSnap, sylSnap, bmSnap, memSnap] = await Promise.all([
      getDocs(query(collection(db, 'users', uid, 'mockResults'), where('ownerId', '==', uid), limit(50))),
      getDocs(query(collection(db, 'users', uid, 'flashcards'), where('ownerId', '==', uid), limit(100))),
      getDocs(query(collection(db, 'users', uid, 'syllabusProgress'), where('ownerId', '==', uid), limit(80))),
      getDocs(query(collection(db, 'users', uid, 'bookmarks'), where('ownerId', '==', uid), limit(100))),
      getDocs(query(collection(db, 'users', uid, 'groupMemberships'), where('ownerId', '==', uid), limit(20))),
    ]);

    return {
      mockResults: mockSnap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<MockResult, 'id'>) }))
        .sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt)),
      flashcards: cardSnap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<Flashcard, 'id'>) }))
        .sort((a, b) => a.nextReviewDate.localeCompare(b.nextReviewDate)),
      syllabusRecords: sylSnap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<SyllabusProgressRecord, 'id'>),
      })),
      bookmarkedIds: bmSnap.docs.map((d) => d.id),
      memberships: memSnap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<GroupMembership, 'id'>),
      })),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, basePath);
  }
}

// ------------------------------------------------------------------
// Mock Test Results
// ------------------------------------------------------------------
export async function saveMockResult(
  uid: string,
  input: {
    title: string;
    exam: ExamType;
    subjectScope: string;
    totalQuestions: number;
    correctCount: number;
    incorrectCount: number;
    unansweredCount: number;
    durationSeconds: number;
  }
): Promise<string> {
  const id = makeSafeId('mock');
  const path = `users/${uid}/mockResults/${id}`;
  const totalQuestions = Math.max(1, Math.round(input.totalQuestions));
  const correctCount = Math.max(0, Math.min(totalQuestions, Math.round(input.correctCount)));
  const incorrectCount = Math.max(0, Math.min(totalQuestions - correctCount, Math.round(input.incorrectCount)));
  const unansweredCount = totalQuestions - correctCount - incorrectCount;
  const maxScore = totalQuestions * 4;
  const score = correctCount * 4 - incorrectCount;

  try {
    await setDoc(doc(db, 'users', uid, 'mockResults', id), {
      ownerId: uid,
      title: input.title.trim().slice(0, 120) || `${input.exam} Mock Test`,
      exam: input.exam,
      subjectScope: input.subjectScope.slice(0, 40),
      totalQuestions,
      correctCount,
      incorrectCount,
      unansweredCount,
      score,
      maxScore,
      durationSeconds: Math.max(1, Math.min(14400, Math.round(input.durationSeconds))),
      createdAt: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

// ------------------------------------------------------------------
// Spaced-Repetition Flashcards
// ------------------------------------------------------------------
export async function createFlashcard(
  uid: string,
  input: {
    exam: ExamType;
    subject: Subject;
    topic: string;
    front: string;
    back: string;
  }
): Promise<string> {
  const id = makeSafeId('card');
  const path = `users/${uid}/flashcards/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'flashcards', id), {
      ownerId: uid,
      exam: input.exam,
      subject: input.subject,
      topic: input.topic.trim().slice(0, 100) || 'General',
      front: input.front.trim().slice(0, 800),
      back: input.back.trim().slice(0, 1400),
      intervalDays: 1,
      nextReviewDate: toLocalDateKey(),
      reviewCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function reviewFlashcard(
  uid: string,
  card: Flashcard,
  ratingDays: 1 | 3 | 7 | 14
): Promise<void> {
  const path = `users/${uid}/flashcards/${card.id}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'flashcards', card.id), {
      intervalDays: ratingDays,
      nextReviewDate: addDays(toLocalDateKey(), ratingDays),
      reviewCount: card.reviewCount + 1,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteFlashcard(uid: string, cardId: string): Promise<void> {
  const path = `users/${uid}/flashcards/${cardId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'flashcards', cardId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// ------------------------------------------------------------------
// Syllabus Chapter Progress
// ------------------------------------------------------------------
export async function setSyllabusChapterStatus(
  uid: string,
  subject: Subject,
  topic: string,
  status: SyllabusStatus
): Promise<void> {
  const id = makeChapterId(subject, topic);
  const path = `users/${uid}/syllabusProgress/${id}`;
  const ref = doc(db, 'users', uid, 'syllabusProgress', id);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, { status, updatedAt: serverTimestamp() });
    } else {
      await setDoc(ref, {
        ownerId: uid,
        subject,
        topic: topic.slice(0, 100),
        status,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

// ------------------------------------------------------------------
// Formula Sheet Bookmarks
// ------------------------------------------------------------------
export async function toggleFormulaBookmark(
  uid: string,
  sheetId: string,
  shouldBookmark: boolean
): Promise<void> {
  const safeId = sheetId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 100);
  const path = `users/${uid}/bookmarks/${safeId}`;
  const ref = doc(db, 'users', uid, 'bookmarks', safeId);
  try {
    if (shouldBookmark) {
      await setDoc(ref, { ownerId: uid, sheetId: safeId, createdAt: serverTimestamp() });
    } else {
      await deleteDoc(ref);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

// ------------------------------------------------------------------
// Private Invite-Code Study Groups
// ------------------------------------------------------------------
function generateInviteCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export async function createStudyGroupRoom(
  uid: string,
  input: {
    name: string;
    examTrack: ExamTrack;
    weeklyGoalHours: number;
    challengePrompt: string;
    displayLabel: string;
    weeklyHours: number;
    quizAccuracy: number;
  }
): Promise<GroupMembership> {
  const groupId = makeSafeId('grp');
  const inviteCode = generateInviteCode();
  const groupName = input.name.trim().slice(0, 80) || 'Study Squad';
  const path = `studyGroups/${groupId}`;

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'studyGroups', groupId), {
      name: groupName,
      inviteCode,
      examTrack: input.examTrack,
      weeklyGoalHours: Math.max(1, Math.min(100, Number(input.weeklyGoalHours) || 35)),
      challengePrompt: input.challengePrompt.trim().slice(0, 200),
      creatorId: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();

    // Add member & personal membership index after parent exists (rules check exists(parent))
    await setDoc(doc(db, 'studyGroups', groupId, 'members', uid), {
      uid,
      displayLabel: input.displayLabel.trim().slice(0, 40) || 'Aspirant',
      weeklyHours: Number(Math.max(0, Math.min(168, input.weeklyHours)).toFixed(1)),
      quizAccuracy: Number(Math.max(0, Math.min(100, input.quizAccuracy)).toFixed(1)),
      joinedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await setDoc(doc(db, 'users', uid, 'groupMemberships', groupId), {
      ownerId: uid,
      groupId,
      groupName,
      inviteCode,
      joinedAt: serverTimestamp(),
    });

    return { id: groupId, ownerId: uid, groupId, groupName, inviteCode };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function joinStudyGroupByCode(
  uid: string,
  code: string,
  displayLabel: string,
  weeklyHours: number,
  quizAccuracy: number
): Promise<GroupMembership | null> {
  const normalized = code.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
  if (normalized.length !== 6) return null;

  try {
    const q = query(
      collection(db, 'studyGroups'),
      where('inviteCode', '==', normalized),
      limit(1)
    );
    const snap = await getDocs(q);
    if (snap.empty) return null;

    const groupDoc = snap.docs[0];
    const data = groupDoc.data() as Omit<StudyGroup, 'id'>;
    const groupId = groupDoc.id;

    const memberRef = doc(db, 'studyGroups', groupId, 'members', uid);
    const memberSnap = await getDoc(memberRef);
    if (memberSnap.exists()) {
      await updateDoc(memberRef, {
        displayLabel: displayLabel.trim().slice(0, 40) || 'Aspirant',
        weeklyHours: Number(Math.max(0, Math.min(168, weeklyHours)).toFixed(1)),
        quizAccuracy: Number(Math.max(0, Math.min(100, quizAccuracy)).toFixed(1)),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(memberRef, {
        uid,
        displayLabel: displayLabel.trim().slice(0, 40) || 'Aspirant',
        weeklyHours: Number(Math.max(0, Math.min(168, weeklyHours)).toFixed(1)),
        quizAccuracy: Number(Math.max(0, Math.min(100, quizAccuracy)).toFixed(1)),
        joinedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await setDoc(doc(db, 'users', uid, 'groupMemberships', groupId), {
      ownerId: uid,
      groupId,
      groupName: data.name,
      inviteCode: data.inviteCode,
      joinedAt: serverTimestamp(),
    });

    return { id: groupId, ownerId: uid, groupId, groupName: data.name, inviteCode: data.inviteCode };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'studyGroups');
  }
}

export async function fetchGroupDetails(groupId: string): Promise<{
  group: StudyGroup | null;
  members: GroupMember[];
  notes: GroupNote[];
}> {
  try {
    const groupSnap = await getDoc(doc(db, 'studyGroups', groupId));
    if (!groupSnap.exists()) {
      return { group: null, members: [], notes: [] };
    }
    const [membersSnap, notesSnap] = await Promise.all([
      getDocs(query(collection(db, 'studyGroups', groupId, 'members'), limit(30))),
      getDocs(query(collection(db, 'studyGroups', groupId, 'notes'), limit(50))),
    ]);

    return {
      group: { id: groupSnap.id, ...(groupSnap.data() as Omit<StudyGroup, 'id'>) },
      members: membersSnap.docs
        .map((d) => d.data() as GroupMember)
        .sort((a, b) => b.weeklyHours - a.weeklyHours),
      notes: notesSnap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<GroupNote, 'id'>) }))
        .sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt)),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `studyGroups/${groupId}`);
  }
}

export async function postGroupNote(
  groupId: string,
  uid: string,
  authorLabel: string,
  subject: Subject,
  text: string
): Promise<void> {
  const id = makeSafeId('note');
  const path = `studyGroups/${groupId}/notes/${id}`;
  try {
    await setDoc(doc(db, 'studyGroups', groupId, 'notes', id), {
      authorId: uid,
      authorLabel: authorLabel.trim().slice(0, 40) || 'Aspirant',
      subject,
      text: text.trim().slice(0, 600),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function leaveStudyGroup(uid: string, groupId: string): Promise<void> {
  try {
    await Promise.all([
      deleteDoc(doc(db, 'studyGroups', groupId, 'members', uid)),
      deleteDoc(doc(db, 'users', uid, 'groupMemberships', groupId)),
    ]);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `studyGroups/${groupId}`);
  }
}
