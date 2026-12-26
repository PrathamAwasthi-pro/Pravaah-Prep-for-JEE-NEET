export type ExamTrack = 'JEE' | 'NEET' | 'UPSC' | 'Both';
export type ExamType = 'JEE' | 'NEET' | 'UPSC';
export type Subject =
  | 'Physics'
  | 'Chemistry'
  | 'Mathematics'
  | 'Biology'
  | 'Polity'
  | 'History'
  | 'Geography'
  | 'Economy'
  | 'Environment'
  | 'Science & Tech'
  | 'Ethics'
  | 'CSAT'
  | 'Current Affairs';
export type TaskPriority = 'High' | 'Medium' | 'Low';
export type TaskStatus = 'pending' | 'completed';
export type DifficultyLevel = 'Foundation' | 'Moderate' | 'Exam Level';

export const SUBJECTS_BY_EXAM: Record<ExamType, Subject[]> = {
  JEE: ['Physics', 'Chemistry', 'Mathematics'],
  NEET: ['Physics', 'Chemistry', 'Biology'],
  UPSC: [
    'Polity',
    'History',
    'Geography',
    'Economy',
    'Environment',
    'Science & Tech',
    'Ethics',
    'CSAT',
    'Current Affairs',
  ],
};

export const ALL_SUBJECTS: Subject[] = [
  'Physics',
  'Chemistry',
  'Mathematics',
  'Biology',
  'Polity',
  'History',
  'Geography',
  'Economy',
  'Environment',
  'Science & Tech',
  'Ethics',
  'CSAT',
  'Current Affairs',
];

export function getSubjectsForTrack(track: ExamTrack): Subject[] {
  if (track === 'JEE') return SUBJECTS_BY_EXAM.JEE;
  if (track === 'NEET') return SUBJECTS_BY_EXAM.NEET;
  if (track === 'UPSC') return SUBJECTS_BY_EXAM.UPSC;
  return ALL_SUBJECTS;
}

export function getDefaultExamForTrack(track: ExamTrack): ExamType {
  if (track === 'NEET') return 'NEET';
  if (track === 'UPSC') return 'UPSC';
  return 'JEE';
}

export function getExamForSubject(subject: Subject, fallback: ExamType = 'JEE'): ExamType {
  if (subject === 'Biology') return 'NEET';
  if (subject === 'Mathematics') return 'JEE';
  if (SUBJECTS_BY_EXAM.UPSC.includes(subject)) return 'UPSC';
  return fallback === 'UPSC' ? 'JEE' : fallback;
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
  Polity: [
    'Constitutional Framework & Preamble',
    'Fundamental Rights & Duties',
    'DPSP & Basic Structure',
    'Parliament & State Legislatures',
    'President, PM & Council of Ministers',
    'Judiciary & Judicial Review',
    'Federalism & Centre-State Relations',
    'Panchayati Raj & Local Bodies',
    'Constitutional & Statutory Bodies',
    'Amendments & Schedules',
  ],
  History: [
    'Indus Valley, Vedic & Mauryan Period',
    'Gupta, Sangam & Post-Mauryan Era',
    'Bhakti, Sufi & Medieval Dynasties',
    'British Expansion & 1857 Revolt',
    'Socio-Religious Reform Movements',
    'Indian National Movement (1885–1929)',
    'Gandhian Era & Freedom Struggle',
    'Indian Art, Architecture & Culture',
    'Post-Independence Consolidation',
  ],
  Geography: [
    'Geomorphology & Earth Interior',
    'Climatology & Monsoon Mechanism',
    'Oceanography & Currents',
    'Indian Physiography & Drainage',
    'Soils, Vegetation & Agriculture',
    'Mineral & Energy Resources',
    'World Physical & Economic Geography',
    'Mapping, Straits & Biosphere Regions',
  ],
  Economy: [
    'National Income & GDP Accounting',
    'Inflation, CPI/WPI & Monetary Policy',
    'RBI, Banking & Financial Markets',
    'Fiscal Policy, Budget & FRBM',
    'Taxation, GST & Subsidies',
    'Balance of Payments & Exchange Rate',
    'Agriculture, MSP & Food Security',
    'Inclusive Growth, Poverty & Employment',
    'International Bodies (WTO, IMF, WB)',
  ],
  Environment: [
    'Ecology, Food Webs & Biomes',
    'Biodiversity, Hotspots & Conservation',
    'Protected Areas & Biosphere Reserves',
    'Climate Change, UNFCCC & COP Summits',
    'Environmental Laws (EPA, WPA, EIA)',
    'Pollution, Air Quality & Waste Rules',
    'Renewable Energy & Sustainable Goals',
    'Disaster Management Frameworks',
  ],
  'Science & Tech': [
    'Space Missions, ISRO & Orbits',
    'Biotechnology, CRISPR & Vaccines',
    'AI, Quantum Computing & Cyber Tech',
    'Defence Missiles & Nuclear Tech',
    'IT, Telecom (5G/6G) & Semiconductors',
    'Intellectual Property Rights & Patents',
    'Health, Diseases & Public Pharma',
  ],
  Ethics: [
    'Ethics & Human Interface',
    'Attitude & Foundational Values',
    'Emotional Intelligence in Governance',
    'Moral Thinkers & Philosophers',
    'Public Service Values & Probity',
    'Citizen Charters & Right to Information',
    'Case Studies: Dilemmas & Integrity',
  ],
  CSAT: [
    'Reading Comprehension & Inference',
    'Number System & Divisibility',
    'Percentages, Ratios & Profit-Loss',
    'Time, Speed, Distance & Work',
    'Permutations, Combinations & Probability',
    'Logical Reasoning & Syllogisms',
    'Blood Relations, Coding & Directions',
    'Data Interpretation & Sufficiency',
  ],
  'Current Affairs': [
    'Government Schemes & Welfare Missions',
    'India & Bilateral Foreign Policy',
    'Indices, Reports & Global Rankings',
    'Bills, Acts & Supreme Court Judgments',
    'Economic Survey & Union Budget Highlights',
    'Summits, Treaties & Geopolitics',
    'Sports, Awards & Places in News',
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
  Polity: '#1E40AF',
  History: '#B45309',
  Geography: '#0369A1',
  Economy: '#047857',
  Environment: '#166534',
  'Science & Tech': '#6D28D9',
  Ethics: '#9D174D',
  CSAT: '#334155',
  'Current Affairs': '#C2410C',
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
