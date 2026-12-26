import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const app = express();
app.use(express.json({ limit: '8mb' }));

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please add a valid Gemini API key in Settings > Secrets.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function mapGeminiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('GEMINI_API_KEY is not configured')) {
    return { status: 503, message: raw };
  }
  if (raw.includes('429') || raw.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      message: 'API rate limit reached. Please wait a moment and try again.',
    };
  }
  if (raw.includes('403') || raw.includes('PERMISSION_DENIED') || raw.includes('API_KEY_INVALID')) {
    return {
      status: 403,
      message: 'Please check your Gemini API key in Settings > Secrets.',
    };
  }
  return { status: 500, message: raw || 'Failed to reach Gemini API.' };
}

const ALL_EXAMS = ['JEE', 'NEET', 'UPSC'] as const;
const ALL_TRACKS = ['JEE', 'NEET', 'UPSC', 'Both'] as const;
const ALL_SUBJECTS = [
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
] as const;
const UPSC_SUBJECTS: readonly string[] = [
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

const ExamEnum = z.enum(ALL_EXAMS);
const TrackEnum = z.enum(ALL_TRACKS);
const SubjectEnum = z.enum(ALL_SUBJECTS);

const QuizGenerateSchema = z.object({
  exam: ExamEnum,
  subject: SubjectEnum,
  topic: z.string().min(1).max(100),
  difficulty: z.enum(['Foundation', 'Moderate', 'Exam Level']),
  questionFormat: z.enum(['mcq', 'numerical', 'assertion-reason', 'match-column']).optional(),
  avoidQuestions: z.array(z.string().max(200)).max(8).optional(),
});

const QuizChatSchema = z.object({
  exam: ExamEnum,
  subject: SubjectEnum,
  topic: z.string().max(100).default('General'),
  message: z.string().min(1).max(1500),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        text: z.string().max(2000),
      })
    )
    .max(12)
    .optional(),
});

const PlannerGenerateSchema = z.object({
  examTrack: TrackEnum,
  dailyTargetHours: z.number().min(1).max(14),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  weakTopics: z
    .array(
      z.object({
        exam: ExamEnum,
        subject: SubjectEnum,
        topic: z.string().max(100),
        accuracy: z.number().min(0).max(100),
      })
    )
    .max(10)
    .optional(),
  focusNote: z.string().max(300).optional(),
});

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok' });
});

app.post('/api/quiz/generate', async (req, res) => {
  const parsed = QuizGenerateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid quiz request parameters.' });
    return;
  }

  const {
    exam,
    subject,
    topic,
    difficulty,
    questionFormat = 'mcq',
    avoidQuestions = [],
  } = parsed.data;
  const avoidText =
    avoidQuestions.length > 0
      ? `\nAvoid repeating these recent questions:\n- ${avoidQuestions.join('\n- ')}`
      : '';

  const formatPrompt =
    questionFormat === 'numerical'
      ? `Generate ONE original ${exam === 'UPSC' ? 'UPSC CSAT Paper II quantitative/data' : `${exam} Section-B`} NUMERICAL VALUE question (integer or up to 1 decimal place answer).\nAlso provide 4 plausible distractor choices in options[] (one must match the exact numericAnswer), set correctIndex to that option, and include numericAnswer as a number.`
      : questionFormat === 'assertion-reason'
      ? exam === 'UPSC'
        ? `Generate ONE original UPSC CSE Prelims statement-analysis / assertion-reason question using "Statement I: ..." and "Statement II: ..." on separate lines.\nUse the classic 4 options:\n0: Both Statement-I and Statement-II are correct and Statement-II is the correct explanation for Statement-I\n1: Both Statement-I and Statement-II are correct and Statement-II is not the correct explanation for Statement-I\n2: Statement-I is correct but Statement-II is incorrect\n3: Statement-I is incorrect but Statement-II is correct`
        : `Generate ONE original ${exam} ASSERTION-REASON question formatted with "Assertion (A): ..." and "Reason (R): ..." on separate lines.\nUse the classic 4 options:\n0: Both A and R are true and R is the correct explanation of A\n1: Both A and R are true but R is not the correct explanation of A\n2: A is true but R is false\n3: A is false but R is true`
      : questionFormat === 'match-column'
      ? `Generate ONE original ${exam} MATCH-THE-COLUMN / PAIRS question with List-I (A, B, C, D) and List-II (i, ii, iii, iv) clearly laid out on lines.\nProvide 4 distinct matching-code options (e.g., "A-ii, B-iv, C-i, D-iii").`
      : exam === 'UPSC'
      ? `Generate ONE original UPSC CSE Prelims GS / CSAT single-choice MCQ (may use 2–3 numbered statements "Consider the following statements..." where appropriate).`
      : `Generate ONE original ${exam} single-choice multiple-choice question.`;

  try {
    const ai = getGeminiClient();
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction:
        'You are an experienced JEE, NEET, and UPSC Civil Services (Prelims/CSAT/Mains) question author and examiner. Create accurate, unambiguous, syllabus-aligned questions. For UPSC, maintain crisp analytical elimination-resistant wording reflecting recent UPSC trends (Polity, Economy, History, Geography, Environment, S&T, Ethics, CSAT, Current Affairs). Use clean plain Unicode math notation (e.g., x², √2, π, ΔH, θ, →, ≤, ≥, μ, λ, Ω) instead of raw LaTeX dollar signs or backslashes so every formula reads cleanly as plain text. Double-check all facts and calculations so the correctIndex (and numericAnswer when numerical) is exact.',
      input: `${formatPrompt}\nSubject: ${subject}\nTopic: ${topic}\nDifficulty: ${difficulty}${avoidText}\nWrite a clear step-by-step explanation (under 180 words) ending with the key formula, Article, or NCERT concept takeaway.`,
      store: false,
      generation_config: { thinking_level: 'low' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            question: { type: 'string', description: 'The complete question stem in plain readable Unicode math.' },
            options: {
              type: 'array',
              items: { type: 'string' },
              description: 'Exactly 4 distinct answer choices without A/B/C/D prefixes.',
            },
            correctIndex: { type: 'integer', description: 'Zero-based index (0, 1, 2, or 3) of the correct option.' },
            numericAnswer: { type: 'number', description: 'Exact numeric answer when questionFormat is numerical.' },
            explanation: { type: 'string', description: 'Concise step-by-step solution and takeaway.' },
          },
          required: ['question', 'options', 'correctIndex', 'explanation'],
        },
      },
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      res.status(502).json({ error: 'Received empty response from Gemini API.' });
      return;
    }

    const data = JSON.parse(rawText) as {
      question: string;
      options: string[];
      correctIndex: number;
      numericAnswer?: number;
      explanation: string;
    };

    if (
      !data.question ||
      !Array.isArray(data.options) ||
      data.options.length !== 4 ||
      typeof data.correctIndex !== 'number' ||
      data.correctIndex < 0 ||
      data.correctIndex > 3
    ) {
      res.status(502).json({ error: 'Generated question did not match expected format.' });
      return;
    }

    res.json({
      exam,
      subject,
      topic,
      difficulty,
      format: questionFormat,
      question: data.question.slice(0, 1000),
      options: data.options.slice(0, 4).map((opt) => String(opt).slice(0, 300)),
      correctIndex: Math.floor(data.correctIndex),
      ...(questionFormat === 'numerical' && typeof data.numericAnswer === 'number' && Number.isFinite(data.numericAnswer)
        ? { numericAnswer: data.numericAnswer, tolerance: Math.max(0.05, Math.abs(data.numericAnswer) * 0.02) }
        : {}),
      explanation: String(data.explanation || '').slice(0, 1500),
    });
  } catch (err) {
    const mapped = mapGeminiError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

app.post('/api/quiz/chat', async (req, res) => {
  const parsed = QuizChatSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid chat message payload.' });
    return;
  }

  const { exam, subject, topic, message, history = [] } = parsed.data;

  try {
    const ai = getGeminiClient();
    const transcript = history
      .slice(-10)
      .map((turn) => `${turn.role === 'user' ? 'Student' : 'Tutor'}: ${turn.text}`)
      .join('\n\n');

    const inputPrompt = transcript
      ? `Previous conversation:\n${transcript}\n\nStudent: ${message}\n\nReply helpfully as the Tutor.`
      : `Student: ${message}`;

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction: `You are an encouraging, rigorous ${exam} tutor specializing in ${subject} (current topic focus: ${topic || 'General'}). Help students solve doubts step by step, ask Socratic follow-up questions when appropriate, highlight common exam traps (and for UPSC, link static concepts with current affairs, Constitutional Articles, or Mains answer dimensions), and quiz them cleanly when asked. Use clean readable plain text with Unicode math symbols (x², √, θ, Δ, π, →, ≤, ≥, μ, λ, Ω) instead of LaTeX backslashes or dollar signs. Keep answers crisp, well-structured with short paragraphs or numbered steps, and under 280 words unless a full derivation is requested.`,
      input: inputPrompt,
      store: false,
      generation_config: { thinking_level: 'low' },
    });

    const reply = interaction.output_text?.trim();
    if (!reply) {
      res.status(502).json({ error: 'Received empty reply from Gemini API.' });
      return;
    }

    res.json({ reply: reply.slice(0, 4000) });
  } catch (err) {
    const mapped = mapGeminiError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

app.post('/api/planner/generate', async (req, res) => {
  const parsed = PlannerGenerateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid study planner parameters.' });
    return;
  }

  const { examTrack, dailyTargetHours, startDate, weakTopics = [], focusNote = '' } = parsed.data;

  const allowedExams =
    examTrack === 'JEE'
      ? 'JEE (Physics, Chemistry, Mathematics)'
      : examTrack === 'NEET'
      ? 'NEET (Physics, Chemistry, Biology)'
      : examTrack === 'UPSC'
      ? 'UPSC CSE (Polity, History, Geography, Economy, Environment, Science & Tech, Ethics, CSAT, Current Affairs)'
      : 'All tracks: JEE, NEET, and UPSC CSE';

  const weakSummary =
    weakTopics.length > 0
      ? `Weak topics needing extra revision:\n${weakTopics
          .map((w) => `- ${w.exam} ${w.subject}: ${w.topic} (${w.accuracy}% accuracy)`)
          .join('\n')}`
      : 'No weak topics logged yet; create a balanced high-weightage foundation schedule.';

  try {
    const ai = getGeminiClient();
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction:
        'You are an expert JEE, NEET, and UPSC CSE academic mentor creating realistic, actionable 7-day study plans. Balance concept revision, active recall, newspaper/current affairs (for UPSC), CSAT/problem drills, and PYQs. Prioritize flagged weak topics early in the week with High priority. Return strictly valid JSON.',
      input: `Create a personalized 7-day study plan starting ${startDate}.\nExam track: ${allowedExams}\nDaily target hours: ${dailyTargetHours} hours/day\n${weakSummary}\nStudent note: ${focusNote || 'Balance core chapters and daily practice.'}\nGenerate between 10 and 14 concrete study blocks spread across dayOffset 0 to 6. Each block durationMinutes must be between 30 and 180.`,
      store: false,
      generation_config: { thinking_level: 'low' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              title: { type: 'string', description: 'Short action-oriented study task title under 90 chars.' },
              exam: { type: 'string', enum: [...ALL_EXAMS] },
              subject: { type: 'string', enum: [...ALL_SUBJECTS] },
              topic: { type: 'string', description: 'Specific chapter or topic name.' },
              dayOffset: { type: 'integer', description: 'Day offset from startDate, integer 0 to 6.' },
              durationMinutes: { type: 'integer', description: 'Duration in minutes, 30 to 180.' },
              priority: { type: 'string', enum: ['High', 'Medium', 'Low'] },
              notes: { type: 'string', description: 'Brief study directive or goal (under 180 chars).' },
            },
            required: ['title', 'exam', 'subject', 'topic', 'dayOffset', 'durationMinutes', 'priority', 'notes'],
          },
        },
      },
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      res.status(502).json({ error: 'Received empty study plan from Gemini API.' });
      return;
    }

    const tasks = JSON.parse(rawText);
    if (!Array.isArray(tasks) || tasks.length === 0) {
      res.status(502).json({ error: 'Generated plan was empty.' });
      return;
    }

    const sanitized = tasks.slice(0, 14).map((t) => {
      const validExam =
        t.exam === 'NEET' ? 'NEET' : t.exam === 'UPSC' ? 'UPSC' : 'JEE';
      const validSubject = (ALL_SUBJECTS as readonly string[]).includes(t.subject)
        ? t.subject
        : examTrack === 'UPSC'
        ? 'Polity'
        : 'Physics';
      const normalizedExam =
        validSubject === 'Biology'
          ? 'NEET'
          : validSubject === 'Mathematics'
          ? 'JEE'
          : UPSC_SUBJECTS.includes(validSubject)
          ? 'UPSC'
          : validExam === 'UPSC'
          ? 'JEE'
          : validExam;
      const priority = ['High', 'Medium', 'Low'].includes(t.priority) ? t.priority : 'Medium';
      return {
        title: String(t.title || 'Study Session').slice(0, 140),
        exam: normalizedExam,
        subject: validSubject,
        topic: String(t.topic || 'Core Revision').slice(0, 100),
        dayOffset: Math.max(0, Math.min(6, Math.round(Number(t.dayOffset) || 0))),
        durationMinutes: Math.max(15, Math.min(480, Math.round(Number(t.durationMinutes) || 60))),
        priority,
        notes: String(t.notes || '').slice(0, 500),
      };
    });

    res.json({ tasks: sanitized });
  } catch (err) {
    const mapped = mapGeminiError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

const DoubtSolveSchema = z.object({
  exam: ExamEnum,
  subject: SubjectEnum,
  topic: z.string().max(100).default('General'),
  proficiencyLevel: z.enum(['Foundation', 'Intermediate', 'Advanced']),
  questionText: z.string().max(2500).default(''),
  imageBase64: z.string().max(6_500_000).optional(),
  imageMimeType: z.enum(['image/png', 'image/jpeg', 'image/webp']).optional(),
});

app.post('/api/doubt/solve', async (req, res) => {
  const parsed = DoubtSolveSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid doubt-solver request parameters.' });
    return;
  }

  const { exam, subject, topic, proficiencyLevel, questionText, imageBase64, imageMimeType } = parsed.data;
  if (!questionText.trim() && !imageBase64) {
    res.status(400).json({ error: 'Provide a textbook question or upload an image of the problem.' });
    return;
  }

  const levelGuidance =
    proficiencyLevel === 'Foundation'
      ? 'Explain from first principles using simple intuition, explicit steps, and zero skipped logic. Define every key term or symbol used.'
      : proficiencyLevel === 'Intermediate'
      ? 'Give a balanced exam-ready breakdown referencing the governing theorem/Article/NCERT law, clean intermediate steps, and elimination checks.'
      : exam === 'UPSC'
      ? 'Provide analytical Mains-grade structure with constitutional/statutory anchors, multi-dimensional perspectives, counter-arguments, and crisp way-forward.'
      : 'Use concise, high-rigor exam reasoning highlighting elegant shortcuts, symmetry arguments, boundary checks, and tricky multi-concept traps.';

  try {
    const ai = getGeminiClient();
    const promptText = `You are a senior ${exam} mentor clearing a student doubt in ${subject} (chapter focus: ${topic}).
Target proficiency level: ${proficiencyLevel}.
Instruction: ${levelGuidance}
${questionText.trim() ? `Student question text:\n${questionText.trim()}` : 'Carefully transcribe and parse the textbook question shown in the attached image.'}
Use clean plain Unicode math notation (e.g., x², √2, π, ΔH, θ, →, ≤, ≥, μ, λ, Ω) instead of raw LaTeX dollar signs or backslashes.`;

    const inputPayload =
      imageBase64 && imageMimeType
        ? [
            {
              type: 'image' as const,
              mime_type: imageMimeType,
              data: imageBase64.replace(/^data:image\/[a-zA-Z+]+;base64,/, ''),
            },
            {
              type: 'text' as const,
              text: promptText,
            },
          ]
        : promptText;

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction:
        'You are an accurate JEE, NEET & UPSC doubt-clearing faculty member. Carefully verify every numerical calculation, sign convention, Constitutional Article, historical year, economic definition, and NCERT fact before answering. Return strictly valid JSON matching the requested schema.',
      input: inputPayload,
      store: false,
      generation_config: { thinking_level: 'medium' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            parsedQuestion: { type: 'string', description: 'Cleanly restated or transcribed problem statement.' },
            concept: { type: 'string', description: 'Primary chapter theorem, principle, or NCERT concept applied.' },
            givenAndGoal: { type: 'string', description: 'Extracted given quantities/conditions and what must be found.' },
            steps: {
              type: 'array',
              items: { type: 'string' },
              description: 'Ordered 3 to 7 clear conceptual breakdown steps adapted to proficiencyLevel.',
            },
            finalAnswer: { type: 'string', description: 'Exact final answer with units or correct option/statement.' },
            commonTrap: { type: 'string', description: 'One frequent mistake or misconception students make on this problem.' },
            keyTakeaway: { type: 'string', description: 'Single crisp revision formula or rule to remember.' },
          },
          required: [
            'parsedQuestion',
            'concept',
            'givenAndGoal',
            'steps',
            'finalAnswer',
            'commonTrap',
            'keyTakeaway',
          ],
        },
      },
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      res.status(502).json({ error: 'Received empty response from Gemini API.' });
      return;
    }

    const data = JSON.parse(rawText);
    if (!Array.isArray(data.steps) || data.steps.length === 0) {
      res.status(502).json({ error: 'Solution breakdown did not return valid steps.' });
      return;
    }

    res.json({
      parsedQuestion: String(data.parsedQuestion || questionText).slice(0, 1200),
      concept: String(data.concept || topic).slice(0, 400),
      givenAndGoal: String(data.givenAndGoal || '').slice(0, 600),
      steps: data.steps.slice(0, 8).map((s: unknown) => String(s).slice(0, 800)),
      finalAnswer: String(data.finalAnswer || '').slice(0, 400),
      commonTrap: String(data.commonTrap || '').slice(0, 400),
      keyTakeaway: String(data.keyTakeaway || '').slice(0, 400),
      proficiencyLevel,
    });
  } catch (err) {
    const mapped = mapGeminiError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

const MockGenerateSchema = z.object({
  exam: ExamEnum,
  subjectScope: z.enum(['All', ...ALL_SUBJECTS]),
  count: z.number().int().min(3).max(15),
  difficulty: z.enum(['Foundation', 'Moderate', 'Exam Level']),
});

app.post('/api/mock/generate', async (req, res) => {
  const parsed = MockGenerateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid mock test request parameters.' });
    return;
  }

  const { exam, subjectScope, count, difficulty } = parsed.data;
  const subjectsList =
    subjectScope === 'All'
      ? exam === 'JEE'
        ? 'Physics, Chemistry, Mathematics (balanced evenly)'
        : exam === 'NEET'
        ? 'Physics, Chemistry, Biology (balanced evenly)'
        : 'Polity, History, Geography, Economy, Environment, Science & Tech, Current Affairs (balanced across UPSC GS Paper I)'
      : subjectScope;

  try {
    const ai = getGeminiClient();
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction:
        'You are an official JEE, NEET, and UPSC CSE mock test setter. Generate original, accurate, single-choice MCQs with verified answers. For UPSC, include statement-based and conceptual elimination questions aligned with Prelims GS/CSAT. Use plain Unicode math (x², √, π, Δ, θ, →, ≤, ≥, μ, λ, Ω) instead of LaTeX backslashes or dollar signs.',
      input: `Generate exactly ${count} original ${exam} MCQ questions.\nSubjects: ${subjectsList}\nDifficulty: ${difficulty}\nEach question must have 4 distinct options (without A/B/C/D prefixes), zero-based correctIndex (0–3), a specific chapter topic label, and a concise step-by-step explanation.`,
      store: false,
      generation_config: { thinking_level: 'low' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              subject: { type: 'string', enum: [...ALL_SUBJECTS] },
              topic: { type: 'string' },
              question: { type: 'string' },
              options: { type: 'array', items: { type: 'string' } },
              correctIndex: { type: 'integer' },
              explanation: { type: 'string' },
            },
            required: ['subject', 'topic', 'question', 'options', 'correctIndex', 'explanation'],
          },
        },
      },
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      res.status(502).json({ error: 'Received empty mock test from Gemini API.' });
      return;
    }

    const items = JSON.parse(rawText);
    if (!Array.isArray(items) || items.length === 0) {
      res.status(502).json({ error: 'Generated mock test was empty.' });
      return;
    }

    const questions = items.slice(0, count).map((q) => {
      const subj = (ALL_SUBJECTS as readonly string[]).includes(q.subject)
        ? q.subject
        : subjectScope === 'All'
        ? exam === 'UPSC'
          ? 'Polity'
          : 'Physics'
        : subjectScope;
      const opts = Array.isArray(q.options) ? q.options.slice(0, 4).map((o: unknown) => String(o).slice(0, 300)) : [];
      while (opts.length < 4) opts.push('None of these');
      return {
        exam,
        subject: subj,
        topic: String(q.topic || 'Mixed Revision').slice(0, 100),
        difficulty,
        question: String(q.question || '').slice(0, 1000),
        options: opts,
        correctIndex: Math.max(0, Math.min(3, Math.floor(Number(q.correctIndex) || 0))),
        explanation: String(q.explanation || '').slice(0, 1500),
      };
    });

    res.json({ questions });
  } catch (err) {
    const mapped = mapGeminiError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

const FormulaGenerateSchema = z.object({
  exam: TrackEnum,
  subject: SubjectEnum,
  topic: z.string().min(1).max(100),
});

app.post('/api/formulas/generate', async (req, res) => {
  const parsed = FormulaGenerateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid formula sheet request.' });
    return;
  }

  const { exam, subject, topic } = parsed.data;
  try {
    const ai = getGeminiClient();
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction:
        'You create concise, ultra-high-yield JEE, NEET, and UPSC CSE formula, framework, Constitutional Article, and rapid-revision sheets. Use plain Unicode math (x², √, π, Δ, θ, →, ≤, ≥, μ, λ, Ω) instead of LaTeX backslashes or dollar signs.',
      input: `Create a compact rapid-revision ${exam === 'UPSC' ? 'fact/article/framework cheat sheet' : 'formula/concept sheet'} for ${exam} ${subject} — chapter: ${topic}. Provide a 1-sentence summary and 5 to 7 must-know formulas, Constitutional Articles, timelines, rules, or NCERT mnemonics.`,
      store: false,
      generation_config: { thinking_level: 'low' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            summary: { type: 'string' },
            entries: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  label: { type: 'string' },
                  formula: { type: 'string' },
                  note: { type: 'string' },
                },
                required: ['label', 'formula', 'note'],
              },
            },
          },
          required: ['summary', 'entries'],
        },
      },
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      res.status(502).json({ error: 'Received empty sheet from Gemini API.' });
      return;
    }

    const data = JSON.parse(rawText);
    const subjectSlug =
      subject.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'subject';
    const topicSlug =
      topic
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 40)
        .replace(/_+$/g, '') || 'general';
    res.json({
      id: `ai_${subjectSlug}_${topicSlug}`,
      subject,
      topic,
      exam,
      summary: String(data.summary || '').slice(0, 300),
      entries: Array.isArray(data.entries)
        ? data.entries.slice(0, 8).map((e: { label?: string; formula?: string; note?: string }) => ({
            label: String(e.label || '').slice(0, 120),
            formula: String(e.formula || '').slice(0, 240),
            note: String(e.note || '').slice(0, 240),
          }))
        : [],
    });
  } catch (err) {
    const mapped = mapGeminiError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

const NcertRecallSchema = z.object({
  exam: ExamEnum,
  subject: SubjectEnum,
  topic: z.string().min(1).max(100),
});

app.post('/api/ncert/generate', async (req, res) => {
  const parsed = NcertRecallSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid NCERT recall parameters.' });
    return;
  }

  const { exam, subject, topic } = parsed.data;
  try {
    const ai = getGeminiClient();
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction:
        'You create crisp NCERT line-by-line active-recall drills for NEET, JEE, and UPSC CSE (Classes 6–12 Social Science, Polity, History, Geography, Economy, Environment & Science) aspirants. Focus on subtle textbook wording, exceptions, Articles, committees, enzyme/reagent names, exact numbers, and common traps. Use plain Unicode symbols instead of LaTeX.',
      input: `Generate exactly 6 active-recall items for ${exam} ${subject} — chapter: ${topic}. Mix 3 "true-false" statements (answer MUST be exactly "True" or "False") and 3 "fill-blank" statements containing "____" (answer MUST be a short 1–4 word exact NCERT term/value). Include a concise explanation and a 1-sentence NCERT trap warning for each item.`,
      store: false,
      generation_config: { thinking_level: 'low' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              kind: { type: 'string', enum: ['true-false', 'fill-blank'] },
              statement: { type: 'string' },
              answer: { type: 'string' },
              explanation: { type: 'string' },
              trapNote: { type: 'string' },
            },
            required: ['kind', 'statement', 'answer', 'explanation', 'trapNote'],
          },
        },
      },
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      res.status(502).json({ error: 'Received empty NCERT recall deck.' });
      return;
    }

    const items = JSON.parse(rawText);
    if (!Array.isArray(items) || items.length === 0) {
      res.status(502).json({ error: 'NCERT recall deck was empty.' });
      return;
    }

    const sanitized = items.slice(0, 6).map((item, idx) => ({
      id: `ncert_${Date.now()}_${idx}`,
      kind: item.kind === 'fill-blank' ? 'fill-blank' : 'true-false',
      statement: String(item.statement || '').slice(0, 500),
      answer: String(item.answer || '').trim().slice(0, 100),
      explanation: String(item.explanation || '').slice(0, 500),
      trapNote: String(item.trapNote || '').slice(0, 260),
    }));

    res.json({ items: sanitized });
  } catch (err) {
    const mapped = mapGeminiError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

const NotesScanSchema = z.object({
  exam: ExamEnum,
  subject: SubjectEnum,
  topic: z.string().min(1).max(100),
  notesText: z.string().max(4000).default(''),
  imageBase64: z.string().max(6_500_000).optional(),
  imageMimeType: z.enum(['image/png', 'image/jpeg', 'image/webp']).optional(),
});

app.post('/api/notes/scan', async (req, res) => {
  const parsed = NotesScanSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid notes scan request.' });
    return;
  }
  const { exam, subject, topic, notesText, imageBase64, imageMimeType } = parsed.data;
  if (!notesText.trim() && !imageBase64) {
    res.status(400).json({ error: 'Upload a photo of notes or paste study text to extract flashcards.' });
    return;
  }

  try {
    const ai = getGeminiClient();
    const promptText = `Extract 4 to 6 high-yield active-recall flashcards from these ${exam} ${subject} (${topic}) study notes. Focus on definitions, formulas, Constitutional Articles, timelines, exceptions, reagent rules, and exam facts. Keep fronts concise (a crisp question) and backs complete (under 240 chars) using plain Unicode math symbols (no LaTeX).${notesText.trim() ? `\n\nNotes text:\n${notesText.trim()}` : ''}`;

    const inputPayload =
      imageBase64 && imageMimeType
        ? [
            {
              type: 'image' as const,
              mime_type: imageMimeType,
              data: imageBase64.replace(/^data:image\/[a-zA-Z+]+;base64,/, ''),
            },
            { type: 'text' as const, text: promptText },
          ]
        : promptText;

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction:
        'You convert handwritten notes, newspaper clippings, textbook photos, and study summaries into accurate spaced-repetition flashcards for JEE, NEET, and UPSC CSE aspirants. Never invent unrelated facts.',
      input: inputPayload,
      store: false,
      generation_config: { thinking_level: 'low' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              front: { type: 'string' },
              back: { type: 'string' },
            },
            required: ['front', 'back'],
          },
        },
      },
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      res.status(502).json({ error: 'Received empty flashcard extraction from Gemini API.' });
      return;
    }
    const items = JSON.parse(rawText);
    if (!Array.isArray(items) || items.length === 0) {
      res.status(502).json({ error: 'Could not extract flashcards from the provided notes.' });
      return;
    }
    res.json({
      cards: items.slice(0, 6).map((c: { front?: string; back?: string }) => ({
        front: String(c.front || '').slice(0, 400),
        back: String(c.back || '').slice(0, 800),
        subject,
        topic,
      })),
    });
  } catch (err) {
    const mapped = mapGeminiError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

const AudioScriptSchema = z.object({
  exam: ExamEnum,
  subject: SubjectEnum,
  topic: z.string().min(1).max(100),
  style: z.enum(['recap', 'traps', 'exam-night']).default('recap'),
});

app.post('/api/audio/script', async (req, res) => {
  const parsed = AudioScriptSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid audio revision parameters.' });
    return;
  }
  const { exam, subject, topic, style } = parsed.data;
  const styleDesc =
    style === 'traps'
      ? 'Focus sharply on the top 4 mistakes and Prelims/NCERT/exam traps students fall for.'
      : style === 'exam-night'
      ? 'Ultra-calm, rapid high-yield formula, Article, timeline, and fact recap suitable for the night before the exam.'
      : 'Friendly, crystal-clear 2-minute concept walkthrough from intuition to key facts/formulas and one quick self-test question.';

  try {
    const ai = getGeminiClient();
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction:
        'You write crisp, natural spoken-word audio revision scripts (~250–320 words total, ~2 minutes read aloud) for JEE, NEET, and UPSC CSE students. Write formulas and abbreviations in speakable plain English (e.g., "v squared equals u squared plus 2 a s" or "Article 21") instead of symbols or LaTeX so text-to-speech reads cleanly.',
      input: `Create a 2-minute spoken revision podcast script for ${exam} ${subject} — chapter: ${topic}. Style: ${styleDesc}. Break into 4 short segments: Hook & Core Idea, Key Laws / Articles / Equations, Common Exam Traps, and Rapid Recall Check.`,
      store: false,
      generation_config: { thinking_level: 'low' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            title: { type: 'string' },
            estimatedSeconds: { type: 'integer' },
            segments: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  heading: { type: 'string' },
                  text: { type: 'string' },
                },
                required: ['heading', 'text'],
              },
            },
          },
          required: ['title', 'estimatedSeconds', 'segments'],
        },
      },
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      res.status(502).json({ error: 'Received empty audio script from Gemini API.' });
      return;
    }
    const data = JSON.parse(rawText);
    res.json({
      title: String(data.title || `${topic} Audio Recap`).slice(0, 140),
      estimatedSeconds: Math.max(60, Math.min(300, Number(data.estimatedSeconds) || 120)),
      segments: Array.isArray(data.segments)
        ? data.segments.slice(0, 6).map((s: { heading?: string; text?: string }) => ({
            heading: String(s.heading || 'Segment').slice(0, 100),
            text: String(s.text || '').slice(0, 1200),
          }))
        : [],
    });
  } catch (err) {
    const mapped = mapGeminiError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

const PyqGenerateSchema = z.object({
  exam: ExamEnum,
  subject: SubjectEnum,
  topic: z.string().min(1).max(100),
});

app.post('/api/pyq/generate', async (req, res) => {
  const parsed = PyqGenerateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid PYQ vault request.' });
    return;
  }
  const { exam, subject, topic } = parsed.data;
  try {
    const ai = getGeminiClient();
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction:
        'You author authentic PYQ-style (Previous Year Question pattern) practice problems reflecting recurring JEE Main, NEET UG, and UPSC CSE Prelims exam trends from 2021–2025. Always label them as pattern-based (e.g., "2024 Prelims Pattern" or "2024 Shift Pattern") rather than claiming verbatim copied exam questions. Use plain Unicode math notation.',
      input: `Generate 2 high-yield PYQ-pattern MCQs for ${exam} ${subject} — chapter: ${topic}. For each item include yearTag (e.g., "2024 Pattern"), concept tested, 4 distinct options (no A/B/C/D prefix), correctIndex (0–3), concise explanation, and a 1-sentence frequencyNote explaining why this pattern recurs.`,
      store: false,
      generation_config: { thinking_level: 'low' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              yearTag: { type: 'string' },
              concept: { type: 'string' },
              question: { type: 'string' },
              options: { type: 'array', items: { type: 'string' } },
              correctIndex: { type: 'integer' },
              explanation: { type: 'string' },
              frequencyNote: { type: 'string' },
            },
            required: ['yearTag', 'concept', 'question', 'options', 'correctIndex', 'explanation', 'frequencyNote'],
          },
        },
      },
    });
    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      res.status(502).json({ error: 'Received empty PYQ response from Gemini API.' });
      return;
    }
    const items = JSON.parse(rawText);
    res.json({
      items: (Array.isArray(items) ? items : []).slice(0, 3).map((q: Record<string, unknown>) => ({
        yearTag: String(q.yearTag || '2024 Pattern').slice(0, 40),
        concept: String(q.concept || topic).slice(0, 120),
        question: String(q.question || '').slice(0, 900),
        options: Array.isArray(q.options) ? q.options.slice(0, 4).map((o) => String(o).slice(0, 260)) : [],
        correctIndex: Math.max(0, Math.min(3, Math.floor(Number(q.correctIndex) || 0))),
        explanation: String(q.explanation || '').slice(0, 900),
        frequencyNote: String(q.frequencyNote || '').slice(0, 240),
      })),
    });
  } catch (err) {
    const mapped = mapGeminiError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

const WarmupGenerateSchema = z.object({
  exam: ExamEnum,
  weakTopics: z
    .array(
      z.object({
        subject: SubjectEnum,
        topic: z.string().max(100),
      })
    )
    .max(5)
    .optional(),
});

app.post('/api/warmup/generate', async (req, res) => {
  const parsed = WarmupGenerateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid warm-up request.' });
    return;
  }
  const { exam, weakTopics = [] } = parsed.data;
  const focusHint =
    weakTopics.length > 0
      ? `Prioritize these weak topics: ${weakTopics.map((w) => `${w.subject}: ${w.topic}`).join(', ')}.`
      : `Pick 3 high-weightage core topics for ${exam}.`;

  try {
    const ai = getGeminiClient();
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction:
        'You create quick 5-minute daily warm-up sets for JEE, NEET, and UPSC CSE students. Use clean plain Unicode math notation.',
      input:
        exam === 'UPSC'
          ? `Generate exactly 3 quick UPSC Prelims warm-up questions: 2 crisp GS conceptual/statement MCQs (format "mcq") and 1 quick CSAT quant MCQ (format "numerical"). ${focusHint} Each item must have subject, topic, format, question, 4 options, correctIndex (0–3), and a short explanation.`
          : `Generate exactly 3 quick warm-up questions for ${exam}: 2 conceptual MCQs (format "mcq") and 1 short numerical calculation MCQ (format "numerical"). ${focusHint} Each item must have subject, topic, format, question, 4 options, correctIndex (0–3), and a short explanation.`,
      store: false,
      generation_config: { thinking_level: 'low' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              subject: { type: 'string', enum: [...ALL_SUBJECTS] },
              topic: { type: 'string' },
              format: { type: 'string', enum: ['mcq', 'numerical'] },
              question: { type: 'string' },
              options: { type: 'array', items: { type: 'string' } },
              correctIndex: { type: 'integer' },
              explanation: { type: 'string' },
            },
            required: ['subject', 'topic', 'format', 'question', 'options', 'correctIndex', 'explanation'],
          },
        },
      },
    });
    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      res.status(502).json({ error: 'Received empty warm-up set.' });
      return;
    }
    const items = JSON.parse(rawText);
    res.json({
      questions: (Array.isArray(items) ? items : []).slice(0, 3).map((q: Record<string, unknown>) => ({
        exam,
        subject: (ALL_SUBJECTS as readonly string[]).includes(String(q.subject))
          ? q.subject
          : exam === 'UPSC'
          ? 'Polity'
          : 'Physics',
        topic: String(q.topic || 'Core Revision').slice(0, 100),
        difficulty: 'Moderate',
        format: q.format === 'numerical' ? 'numerical' : 'mcq',
        question: String(q.question || '').slice(0, 700),
        options: Array.isArray(q.options) ? q.options.slice(0, 4).map((o) => String(o).slice(0, 240)) : [],
        correctIndex: Math.max(0, Math.min(3, Math.floor(Number(q.correctIndex) || 0))),
        explanation: String(q.explanation || '').slice(0, 600),
      })),
    });
  } catch (err) {
    const mapped = mapGeminiError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
      plugins: [
        {
          name: 'disable-vite-client-ws',
          apply: 'serve',
          transform(code, id) {
            if (id.split('?')[0].replace(/\\/g, '/').endsWith('/vite/dist/client/client.mjs')) {
              return code.replace(
                /const transport = normalizeModuleRunnerTransport\(\(\(\) => \{[\s\S]*?\}\)\(\)\);/,
                'const transport = normalizeModuleRunnerTransport({ async connect() {}, async disconnect() {}, async send() {} });',
              );
            }
          },
        },
      ],
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Pravaah Prep server running on http://localhost:${PORT}`);
  });
}

startServer();
