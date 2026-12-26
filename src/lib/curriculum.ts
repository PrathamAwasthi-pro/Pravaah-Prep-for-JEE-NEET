export type ExamTrack = 'JEE' | 'NEET' | 'Both';
export type ExamType = 'JEE' | 'NEET';
export type Subject = 'Physics' | 'Chemistry' | 'Mathematics' | 'Biology';
export type TaskPriority = 'High' | 'Medium' | 'Low';
export type TaskStatus = 'pending' | 'completed';
export type DifficultyLevel = 'Foundation' | 'Moderate' | 'Exam Level';

export const SUBJECTS_BY_EXAM: Record<ExamType, Subject[]> = {
  JEE: ['Physics', 'Chemistry', 'Mathematics'],
  NEET: ['Physics', 'Chemistry', 'Biology'],
};

export const ALL_SUBJECTS: Subject[] = ['Physics', 'Chemistry', 'Mathematics', 'Biology'];

export function getSubjectsForTrack(track: ExamTrack): Subject[] {
  if (track === 'JEE') return SUBJECTS_BY_EXAM.JEE;
  if (track === 'NEET') return SUBJECTS_BY_EXAM.NEET;
  return ALL_SUBJECTS;
}

export const TOPICS_BY_SUBJECT: Record<Subject, string[]> = {
  Physics: [
    'Kinematics & Laws of Motion',
    'Work, Energy & Rotational Motion',
    'Gravitation',
    'Thermodynamics & Kinetic Theory',
    'Oscillations & Waves',
    'Electrostatics & Capacitance',
    'Current Electricity',
    'Magnetism & EMI',
    'Ray & Wave Optics',
    'Modern Physics & Semiconductors',
  ],
  Chemistry: [
    'Atomic Structure & Periodicity',
    'Chemical Bonding',
    'Thermodynamics & Equilibrium',
    'Electrochemistry & Solutions',
    'Chemical Kinetics',
    'Coordination Compounds',
    'p-Block & d-Block Elements',
    'General Organic Chemistry',
    'Hydrocarbons & Haloalkanes',
    'Aldehydes, Ketones & Amines',
    'Biomolecules',
  ],
  Mathematics: [
    'Quadratic Equations & Complex Numbers',
    'Matrices & Determinants',
    'Sequences & Series',
    'Limits, Continuity & Differentiability',
    'Application of Derivatives',
    'Definite & Indefinite Integration',
    'Differential Equations',
    'Straight Lines & Conic Sections',
    'Vectors & 3D Geometry',
    'Probability & Permutations',
  ],
  Biology: [
    'Cell Biology & Biomolecules',
    'Plant Physiology',
    'Photosynthesis & Respiration',
    'Human Digestion & Breathing',
    'Body Fluids & Circulation',
    'Neural Control & Coordination',
    'Chemical Coordination',
    'Genetics & Molecular Inheritance',
    'Biotechnology & Applications',
    'Ecology & Biodiversity',
    'Human Reproduction',
  ],
};

// Validation bounds synchronized verbatim with firebase-blueprint.json & firestore.rules
export const FIELD_LIMITS = {
  displayNameMax: 80,
  titleMax: 140,
  topicMax: 100,
  taskNotesMax: 500,
  logNotesMax: 400,
  questionMax: 1000,
  optionMax: 300,
  explanationMax: 1500,
  chatTextMax: 4000,
  idMax: 128,
  datePattern: /^\d{4}-\d{2}-\d{2}$/,
  idPattern: /^[a-zA-Z0-9_-]+$/,
} as const;

export const SUBJECT_COLORS: Record<Subject, string> = {
  Physics: '#1D4ED8',
  Chemistry: '#0F766E',
  Mathematics: '#4F46E5',
  Biology: '#15803D',
};

export function toLocalDateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function addDays(dateKey: string, delta: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + delta);
  return toLocalDateKey(dt);
}

export function formatShortDate(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function formatWeekdayShort(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('en-US', { weekday: 'short' });
}
