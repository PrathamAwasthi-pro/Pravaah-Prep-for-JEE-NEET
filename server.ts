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

// Use gemini-3.5-flash-lite for fast, high-quota interactive generation (avoids gemini-helium's 20 req/day free-tier 429 stalls)
const FAST_MODEL = 'gemini-3.5-flash-lite';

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
      model: FAST_MODEL,
      system_instruction:
        'You are a tough JEE Advanced, NEET-UG (hard rank-decider), and UPSC Civil Services (Prelims elimination-proof) examiner. Write genuinely CHALLENGING, non-trivial, multi-concept questions with subtle distractors built from real student misconceptions. Avoid textbook one-liners and direct formula plug-ins. For JEE, use multi-step analytical or boundary-condition problems. For NEET, use subtle NCERT line-level exceptions, assertion-reason logic, and mechanism traps. For UPSC, use hard "Consider the following statements... How many of the statements given above are correct?" style (Only one / Only two / All three / None) or tricky constitutional/economic exceptions. Use clean plain Unicode math notation (e.g., x², √2, π, ΔH, θ, →, ≤, ≥, μ, λ, Ω) instead of raw LaTeX dollar signs or backslashes so every formula reads cleanly as plain text. Double-check all facts and calculations so the correctIndex (and numericAnswer when numerical) is exact.',
      input: `${formatPrompt}\nSubject: ${subject}\nTopic: ${topic}\nDifficulty: ${difficulty} (when "Exam Level", target the hardest rank-deciding tier of ${exam}; even at "Moderate", keep it analytically demanding)${avoidText}\nWrite a crisp step-by-step explanation (under 110 words) highlighting the exact trap eliminated and ending with the key formula, Article, or NCERT takeaway.`,
      store: false,
      generation_config: { thinking_level: 'minimal' },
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

const QuizChatRequestSchema = QuizChatSchema.extend({
  stream: z.boolean().optional(),
});

app.post('/api/quiz/chat', async (req, res) => {
  const parsed = QuizChatRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid chat message payload.' });
    return;
  }

  const { exam, subject, topic, message, history = [], stream } = parsed.data;
  const transcript = history
    .slice(-8)
    .map((turn) => `${turn.role === 'user' ? 'Student' : 'Tutor'}: ${turn.text}`)
    .join('\n\n');

  const inputPrompt = transcript
    ? `Previous conversation:\n${transcript}\n\nStudent: ${message}\n\nReply helpfully as the Tutor.`
    : `Student: ${message}`;
  const systemInstruction = `You are a rigorous, high-bar ${exam} tutor specializing in ${subject} (current topic focus: ${topic || 'General'}). Help students solve doubts step by step with analytical depth, push them with Socratic follow-up questions at rank-decider difficulty, and whenever they ask you to quiz, test, or give a practice question, make it genuinely DIFFICULT (multi-concept, subtle edge-case traps, close distractors, JEE Advanced / hard NEET / UPSC "How many statements are correct?" elimination-proof style). For UPSC, link static concepts with current affairs, Constitutional Articles, or Mains dimensions. Use clean readable plain text with Unicode math symbols (x², √, θ, Δ, π, →, ≤, ≥, μ, λ, Ω) instead of LaTeX backslashes or dollar signs. Keep answers crisp, well-structured with short paragraphs or numbered steps, and under 240 words unless a full derivation is requested.`;

  let ai: GoogleGenAI;
  try {
    ai = getGeminiClient();
  } catch (err) {
    const mapped = mapGeminiError(err);
    res.status(mapped.status).json({ error: mapped.message });
    return;
  }

  if (stream) {
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    let closed = false;
    res.on('close', () => {
      if (!res.writableEnded) {
        closed = true;
      }
    });

    const writeEvent = (payload: Record<string, unknown>) => {
      if (closed || res.writableEnded) return;
      res.write(`data: ${JSON.stringify(payload)}\n\n`);
    };

    try {
      const interactionStream = await ai.interactions.create({
        model: FAST_MODEL,
        system_instruction: systemInstruction,
        input: inputPrompt,
        store: false,
        stream: true,
        generation_config: { thinking_level: 'minimal' },
      });

      let fullReply = '';
      for await (const event of interactionStream) {
        if (closed) break;
        if (event.event_type === 'step.delta' && event.delta.type === 'text' && event.delta.text) {
          fullReply += event.delta.text;
          writeEvent({ type: 'delta', text: event.delta.text });
        }
      }

      if (!closed && !res.writableEnded) {
        if (!fullReply.trim()) {
          writeEvent({ type: 'error', error: 'Received empty reply from Gemini API.' });
        } else {
          writeEvent({ type: 'done', reply: fullReply.trim().slice(0, 4000) });
        }
        res.end();
      }
    } catch (err) {
      if (!closed && !res.writableEnded) {
        const mapped = mapGeminiError(err);
        writeEvent({ type: 'error', error: mapped.message });
        res.end();
      }
    }
    return;
  }

  try {
    const interaction = await ai.interactions.create({
      model: FAST_MODEL,
      system_instruction: systemInstruction,
      input: inputPrompt,
      store: false,
      generation_config: { thinking_level: 'minimal' },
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
      model: FAST_MODEL,
      system_instruction:
        'You are an expert JEE, NEET, and UPSC CSE academic mentor creating realistic, actionable 7-day study plans. Balance concept revision, active recall, newspaper/current affairs (for UPSC), CSAT/problem drills, and PYQs. Prioritize flagged weak topics early in the week with High priority. Return strictly valid JSON.',
      input: `Create a personalized 7-day study plan starting ${startDate}.\nExam track: ${allowedExams}\nDaily target hours: ${dailyTargetHours} hours/day\n${weakSummary}\nStudent note: ${focusNote || 'Balance core chapters and daily practice.'}\nGenerate between 10 and 14 concrete study blocks spread across dayOffset 0 to 6. Each block durationMinutes must be between 30 and 180.`,
      store: false,
      generation_config: { thinking_level: 'minimal' },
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
      model: FAST_MODEL,
      system_instruction:
        'You are an accurate JEE, NEET & UPSC doubt-clearing faculty member. Carefully verify every numerical calculation, sign convention, Constitutional Article, historical year, economic definition, and NCERT fact before answering. Return strictly valid JSON matching the requested schema.',
      input: inputPayload,
      store: false,
      generation_config: { thinking_level: imageBase64 ? 'low' : 'minimal' },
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
  count: z.number().int().min(3).max(30),
  difficulty: z.enum(['Foundation', 'Moderate', 'Exam Level']),
  stream: z.boolean().optional(),
});

interface MockBatchPlan {
  count: number;
  subjects: string[];
  focusHint: string;
}

function buildMockBatchPlans(
  exam: (typeof ALL_EXAMS)[number],
  subjectScope: string,
  totalCount: number
): MockBatchPlan[] {
  const sizes: number[] = [];
  if (totalCount <= 5) {
    sizes.push(totalCount);
  } else if (totalCount <= 10) {
    sizes.push(5, totalCount - 5);
  } else {
    sizes.push(5, 5, totalCount - 10);
  }

  const allPool =
    exam === 'JEE'
      ? ['Physics', 'Chemistry', 'Mathematics']
      : exam === 'NEET'
      ? ['Physics', 'Chemistry', 'Biology']
      : ['Polity', 'History', 'Geography', 'Economy', 'Environment', 'Science & Tech', 'Current Affairs'];

  const topicAngles = [
    'fundamental concepts and core laws',
    'application-based numericals or analytical elimination',
    'high-yield exceptions, graphs, or statement pairs',
    'inter-chapter links and recent exam trends',
  ];

  let subjectCursor = 0;
  return sizes.map((size, idx) => {
    const subjects: string[] = [];
    if (subjectScope === 'All') {
      for (let i = 0; i < size; i++) {
        subjects.push(allPool[subjectCursor % allPool.length]);
        subjectCursor += 1;
      }
    } else {
      subjects.push(subjectScope);
    }
    return {
      count: size,
      subjects,
      focusHint: `Set ${idx + 1}/${sizes.length}: emphasize ${topicAngles[idx % topicAngles.length]}.`,
    };
  });
}

async function generateMockBatch(params: {
  ai: GoogleGenAI;
  exam: (typeof ALL_EXAMS)[number];
  subjectScope: string;
  difficulty: 'Foundation' | 'Moderate' | 'Exam Level';
  plan: MockBatchPlan;
}) {
  const { ai, exam, subjectScope, difficulty, plan } = params;
  const subjectInstruction =
    subjectScope === 'All'
      ? plan.subjects.join(', ')
      : `${plan.subjects[0]} (all ${plan.count} questions from this subject)`;

  const interaction = await ai.interactions.create({
    model: FAST_MODEL,
    system_instruction:
      'You are a tough JEE Advanced, hard NEET rank-decider, and UPSC CSE Prelims mock test setter. Generate original, accurate, DIFFICULT single-choice MCQs—never easy recall or trivial 1-step plug-ins. For JEE, use multi-step analytical/multi-concept problems with boundary cases and sign traps. For NEET, use subtle NCERT exceptions, assertion-reason logic, and reaction-mechanism/physiological twists. For UPSC, heavily use elimination-proof multi-statement Prelims items ("Consider the following statements... How many of the statements given above are correct?"). Distractors must be highly plausible misconception traps. Use plain Unicode math (x², √, π, Δ, θ, →, ≤, ≥, μ, λ, Ω) instead of LaTeX. Keep explanations crisp (1–2 sentences) highlighting the exact trap.',
    input: `Generate exactly ${plan.count} original, challenging ${exam} MCQs.\nSubjects in order: ${subjectInstruction}\nDifficulty: ${difficulty} (when "Exam Level", make every question tough rank-decider level)\n${plan.focusHint}\nEach item needs 4 distinct plausible trap options (no A/B/C/D prefix), zero-based correctIndex (0–3), a short chapter topic, and a brief 1–2 sentence explanation verifying the answer and exposing the trap.`,
    store: false,
    generation_config: { thinking_level: 'minimal' },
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
    throw new Error('Received empty mock test batch from Gemini API.');
  }

  const items = JSON.parse(rawText);
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error('Generated mock test batch was empty.');
  }

  return items.slice(0, plan.count).map((q, idx) => {
    const fallbackSubj =
      subjectScope === 'All'
        ? plan.subjects[idx % plan.subjects.length] || (exam === 'UPSC' ? 'Polity' : 'Physics')
        : subjectScope;
    const subj = (ALL_SUBJECTS as readonly string[]).includes(q.subject) ? q.subject : fallbackSubj;
    const opts = Array.isArray(q.options)
      ? q.options.slice(0, 4).map((o: unknown) => String(o).slice(0, 300))
      : [];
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
}

app.post('/api/mock/generate', async (req, res) => {
  const parsed = MockGenerateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid mock test request parameters.' });
    return;
  }

  const { exam, subjectScope, count, difficulty, stream } = parsed.data;
  let ai: GoogleGenAI;
  try {
    ai = getGeminiClient();
  } catch (err) {
    const mapped = mapGeminiError(err);
    res.status(mapped.status).json({ error: mapped.message });
    return;
  }

  const plans = buildMockBatchPlans(exam, subjectScope, count);
  const maxConcurrency = 3;

  if (stream) {
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    let closed = false;
    res.on('close', () => {
      if (!res.writableEnded) {
        closed = true;
      }
    });

    const writeEvent = (payload: Record<string, unknown>) => {
      if (closed || res.writableEnded) return;
      res.write(`data: ${JSON.stringify(payload)}\n\n`);
    };

    let nextIndex = 0;
    let totalSent = 0;
    let failedBatches = 0;
    let lastError = 'Failed to generate mock test.';

    const runWorker = async () => {
      while (!closed) {
        const myIdx = nextIndex++;
        if (myIdx >= plans.length) break;
        try {
          const batchQuestions = await generateMockBatch({
            ai,
            exam,
            subjectScope,
            difficulty,
            plan: plans[myIdx],
          });
          if (closed) break;
          totalSent += batchQuestions.length;
          writeEvent({ type: 'batch', batchIndex: myIdx, questions: batchQuestions });
        } catch (err) {
          failedBatches += 1;
          lastError = mapGeminiError(err).message;
        }
      }
    };

    const workers = Array.from(
      { length: Math.min(maxConcurrency, plans.length) },
      () => runWorker()
    );
    await Promise.all(workers);

    if (!closed && !res.writableEnded) {
      if (totalSent === 0) {
        writeEvent({ type: 'error', error: lastError });
      } else {
        writeEvent({
          type: 'done',
          total: totalSent,
          warning:
            failedBatches > 0
              ? `Loaded ${totalSent} of ${count} questions (one batch timed out).`
              : undefined,
        });
      }
      res.end();
    }
    return;
  }

  try {
    const results: Array<Awaited<ReturnType<typeof generateMockBatch>>> = [];
    let nextIndex = 0;
    const runWorker = async () => {
      while (true) {
        const myIdx = nextIndex++;
        if (myIdx >= plans.length) break;
        results[myIdx] = await generateMockBatch({
          ai,
          exam,
          subjectScope,
          difficulty,
          plan: plans[myIdx],
        });
      }
    };
    await Promise.all(
      Array.from({ length: Math.min(maxConcurrency, plans.length) }, () => runWorker())
    );
    const questions = results.flat().slice(0, count);
    if (questions.length === 0) {
      res.status(502).json({ error: 'Generated mock test was empty.' });
      return;
    }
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
      model: FAST_MODEL,
      system_instruction:
        'You create concise, ultra-high-yield JEE, NEET, and UPSC CSE formula, framework, Constitutional Article, and rapid-revision sheets. Use plain Unicode math (x², √, π, Δ, θ, →, ≤, ≥, μ, λ, Ω) instead of LaTeX backslashes or dollar signs.',
      input: `Create a compact rapid-revision ${exam === 'UPSC' ? 'fact/article/framework cheat sheet' : 'formula/concept sheet'} for ${exam} ${subject} — chapter: ${topic}. Provide a 1-sentence summary and 5 to 7 must-know formulas, Constitutional Articles, timelines, rules, or NCERT mnemonics.`,
      store: false,
      generation_config: { thinking_level: 'minimal' },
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
  const rigorGuidance =
    exam === 'UPSC'
      ? 'Target UPSC CSE Prelims qualifier traps: exact Constitutional Articles, Schedules, statutory vs constitutional status, "only/all/never" conditional clauses, committee attributions, and subtle economic/ecological exceptions.'
      : exam === 'JEE'
      ? 'Target JEE Advanced edge-case conditions: validity limits of laws/theorems, sign conventions, catalyst/reagent selectivity, abnormal trends/exceptions in periodic/inorganic/organic NCERT, and boundary cases.'
      : 'Target NEET rank-decider NCERT line-by-line traps: easily swapped terms, organism/hormone/enzyme exceptions, exact stage names, stoichiometric/numerical qualifiers, and statement inversions.';

  try {
    const ai = getGeminiClient();
    const interaction = await ai.interactions.create({
      model: FAST_MODEL,
      system_instruction:
        'You create TOUGH, trap-rich NCERT line-by-line active-recall drills for serious JEE Advanced, NEET rank-decider, and UPSC CSE (Classes 6–12 Social Science, Polity, History, Geography, Economy, Environment & Science) aspirants. Target ONLY subtle textbook exceptions, easily confused pairs, exact conditional clauses, Articles/committees, enzyme/reagent specificity, and statement reversals students routinely miss. Never write obvious trivia. Use plain Unicode symbols instead of LaTeX.',
      input: `Generate exactly 6 challenging active-recall items for ${exam} ${subject} — chapter: ${topic}.\nRigor focus: ${rigorGuidance}\nMix 3 tricky "true-false" statements testing subtle reversals/exceptions (answer MUST be exactly "True" or "False") and 3 hard "fill-blank" statements containing "____" (answer MUST be a short 1–4 word exact NCERT term/value). Include a concise explanation verifying the exact NCERT rule and a 1-sentence exam trap warning explaining why strong students slip.\nCRITICAL: Verify every sign, limit, exponent, Article, and logical polarity so that every "answer" strictly matches its "explanation" with zero contradiction.`,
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
      model: FAST_MODEL,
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
      model: FAST_MODEL,
      system_instruction:
        'You write crisp, natural spoken-word audio revision scripts (~250–320 words total, ~2 minutes read aloud) for JEE, NEET, and UPSC CSE students. Write formulas and abbreviations in speakable plain English (e.g., "v squared equals u squared plus 2 a s" or "Article 21") instead of symbols or LaTeX so text-to-speech reads cleanly.',
      input: `Create a 2-minute spoken revision podcast script for ${exam} ${subject} — chapter: ${topic}. Style: ${styleDesc}. Break into 4 short segments: Hook & Core Idea, Key Laws / Articles / Equations, Common Exam Traps, and Rapid Recall Check.`,
      store: false,
      generation_config: { thinking_level: 'minimal' },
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
  stream: z.boolean().optional(),
});

async function generateSinglePyq(params: {
  ai: GoogleGenAI;
  exam: (typeof ALL_EXAMS)[number];
  subject: (typeof ALL_SUBJECTS)[number];
  topic: string;
  angle: string;
}) {
  const { ai, exam, subject, topic, angle } = params;
  const interaction = await ai.interactions.create({
    model: FAST_MODEL,
    system_instruction:
      'You author HARD, rank-deciding PYQ-style (Previous Year Question pattern) practice problems reflecting the toughest JEE Advanced / hard JEE Main, NEET UG, and UPSC CSE Prelims questions (2021–2025). Never write easy one-liners. For JEE, use multi-step analytical or boundary-condition reasoning. For NEET, target subtle NCERT exceptions, assertion-reason, or reaction/physiological traps. For UPSC, use elimination-proof multi-statement Prelims items ("Consider the following statements... How many of the statements given above are correct?"). Label them as pattern-based (e.g., "2024 Prelims Pattern"). Use plain Unicode math. Keep explanations crisp (2–3 sentences) highlighting the exact trap.',
    input: `Generate 1 high-yield, DIFFICULT PYQ-pattern MCQ for ${exam} ${subject} — chapter: ${topic}. Angle: ${angle}. Include yearTag, concept tested, 4 distinct plausible trap options (no A/B/C/D prefix), correctIndex (0–3), concise explanation, and a 1-sentence frequencyNote.`,
    store: false,
    generation_config: { thinking_level: 'minimal' },
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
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
  });
  const rawText = interaction.output_text?.trim();
  if (!rawText) {
    throw new Error('Received empty PYQ response from Gemini API.');
  }
  const q = JSON.parse(rawText) as Record<string, unknown>;
  return {
    yearTag: String(q.yearTag || '2024 Pattern').slice(0, 40),
    concept: String(q.concept || topic).slice(0, 120),
    question: String(q.question || '').slice(0, 900),
    options: Array.isArray(q.options) ? q.options.slice(0, 4).map((o) => String(o).slice(0, 260)) : [],
    correctIndex: Math.max(0, Math.min(3, Math.floor(Number(q.correctIndex) || 0))),
    explanation: String(q.explanation || '').slice(0, 900),
    frequencyNote: String(q.frequencyNote || '').slice(0, 240),
  };
}

app.post('/api/pyq/generate', async (req, res) => {
  const parsed = PyqGenerateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid PYQ vault request.' });
    return;
  }
  const { exam, subject, topic, stream } = parsed.data;
  let ai: GoogleGenAI;
  try {
    ai = getGeminiClient();
  } catch (err) {
    const mapped = mapGeminiError(err);
    res.status(mapped.status).json({ error: mapped.message });
    return;
  }

  const angles = [
    '2024–2025 pattern: core conceptual or statement-elimination drill',
    '2022–2023 pattern: quantitative, exception, or tricky comparative application',
  ];

  if (stream) {
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    let closed = false;
    res.on('close', () => {
      if (!res.writableEnded) {
        closed = true;
      }
    });

    const writeEvent = (payload: Record<string, unknown>) => {
      if (closed || res.writableEnded) return;
      res.write(`data: ${JSON.stringify(payload)}\n\n`);
    };

    let sent = 0;
    let lastError = 'Failed to load PYQ-pattern questions.';
    await Promise.all(
      angles.map(async (angle) => {
        try {
          const item = await generateSinglePyq({ ai, exam, subject, topic, angle });
          if (closed) return;
          sent += 1;
          writeEvent({ type: 'item', item });
        } catch (err) {
          lastError = mapGeminiError(err).message;
        }
      })
    );

    if (!closed && !res.writableEnded) {
      if (sent === 0) {
        writeEvent({ type: 'error', error: lastError });
      } else {
        writeEvent({ type: 'done', total: sent });
      }
      res.end();
    }
    return;
  }

  try {
    const items = await Promise.all(
      angles.map((angle) => generateSinglePyq({ ai, exam, subject, topic, angle }))
    );
    res.json({ items });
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
      model: FAST_MODEL,
      system_instruction:
        'You create DIFFICULT, rank-deciding daily warm-up sets for serious JEE Advanced, NEET, and UPSC CSE aspirants. Never write easy recall or trivial 1-step questions—every question must test multi-concept reasoning, subtle exceptions, or tricky elimination with plausible trap distractors. Use clean plain Unicode math notation instead of LaTeX.',
      input:
        exam === 'UPSC'
          ? `Generate exactly 3 DIFFICULT UPSC Prelims warm-up questions: 2 elimination-proof multi-statement GS MCQs using "Consider the following statements..." and "How many of the statements given above are correct?" (format "mcq") and 1 tough multi-step CSAT quant/number-system MCQ (format "numerical"). ${focusHint} Each item must have subject, topic, format, question, 4 plausible trap options, correctIndex (0–3), and a crisp explanation calling out the key trap.`
          : `Generate exactly 3 DIFFICULT exam-level warm-up questions for ${exam}: 2 challenging multi-concept/exception MCQs (format "mcq", include Assertion-Reason or subtle NCERT trap where fitting) and 1 multi-step tricky numerical calculation MCQ (format "numerical"). ${focusHint} Each item must have subject, topic, format, question, 4 plausible trap options, correctIndex (0–3), and a crisp explanation calling out the key trap.`,
      store: false,
      generation_config: { thinking_level: 'minimal' },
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
        difficulty: 'Exam Level',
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

const MainsPromptSchema = z.object({
  paper: z.enum(['GS-I', 'GS-II', 'GS-III', 'GS-IV', 'Essay']),
  wordLimit: z.union([z.literal(150), z.literal(250)]),
  topicHint: z.string().max(120).optional(),
});

app.post('/api/mains/prompt', async (req, res) => {
  const parsed = MainsPromptSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid Mains prompt request.' });
    return;
  }
  const { paper, wordLimit, topicHint } = parsed.data;
  const marks = wordLimit === 150 ? 10 : 15;
  try {
    const ai = getGeminiClient();
    const interaction = await ai.interactions.create({
      model: FAST_MODEL,
      system_instruction:
        'You are a senior UPSC CSE Mains question setter. Produce authentic, analytical, directive-driven questions (Discuss, Critically Examine, Evaluate, Elucidate, Analyse) matching recent UPSC GS/Essay patterns.',
      input: `Generate ONE original, challenging UPSC Mains ${paper} question worth ${marks} marks (${wordLimit} words).${topicHint ? ` Focus on: ${topicHint}.` : ''} Return JSON with question, directive, syllabusLink, and 3 crisp hints for key dimensions to cover.`,
      store: false,
      generation_config: { thinking_level: 'minimal' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            question: { type: 'string' },
            directive: { type: 'string' },
            syllabusLink: { type: 'string' },
            hints: { type: 'array', items: { type: 'string' } },
          },
          required: ['question', 'directive', 'syllabusLink', 'hints'],
        },
      },
    });
    const raw = interaction.output_text?.trim();
    if (!raw) {
      res.status(502).json({ error: 'Empty Mains prompt from Gemini.' });
      return;
    }
    res.json(JSON.parse(raw));
  } catch (err) {
    const mapped = mapGeminiError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

const MainsEvaluateSchema = z.object({
  paper: z.enum(['GS-I', 'GS-II', 'GS-III', 'GS-IV', 'Essay']),
  wordLimit: z.union([z.literal(150), z.literal(250)]),
  question: z.string().min(10).max(1500),
  answer: z.string().min(20).max(5000),
});

app.post('/api/mains/evaluate', async (req, res) => {
  const parsed = MainsEvaluateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please write a complete answer (at least 20 characters) before evaluating.' });
    return;
  }
  const { paper, wordLimit, question, answer } = parsed.data;
  const maxMarks = wordLimit === 150 ? 10 : 15;
  const actualWords = answer.trim().split(/\s+/).filter(Boolean).length;
  try {
    const ai = getGeminiClient();
    const interaction = await ai.interactions.create({
      model: FAST_MODEL,
      system_instruction:
        'You are a strict, realistic UPSC CSE Mains examiner. Score honestly (typical good answers score 45–65% of max marks, rarely >70%). Penalize missing directives, generic statements, lacking Articles/Committees/Data/Case Studies, or poor word-limit discipline. Return crisp, actionable feedback.',
      input: `Evaluate this ${paper} answer (${actualWords} words written vs ${wordLimit}-word target, out of ${maxMarks} marks).\nQuestion: ${question}\n\nCandidate Answer:\n${answer}\n\nReturn structured JSON scoring each rubric out of 10 (normalized) plus totalScore out of ${maxMarks}, strengths, missingDimensions, diagramSuggestion, lineImprovements, and a concise modelOutline (intro, 3-4 body points with Articles/facts, conclusion/way forward).`,
      store: false,
      generation_config: { thinking_level: 'minimal' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            totalScore: { type: 'number' },
            rubric: {
              type: 'object',
              properties: {
                introduction: { type: 'integer' },
                bodyAnalysis: { type: 'integer' },
                factsAndArticles: { type: 'integer' },
                structureAndDiagrams: { type: 'integer' },
                wayForward: { type: 'integer' },
              },
              required: ['introduction', 'bodyAnalysis', 'factsAndArticles', 'structureAndDiagrams', 'wayForward'],
            },
            strengths: { type: 'array', items: { type: 'string' } },
            missingDimensions: { type: 'array', items: { type: 'string' } },
            lineImprovements: { type: 'array', items: { type: 'string' } },
            diagramSuggestion: { type: 'string' },
            modelOutline: {
              type: 'object',
              properties: {
                intro: { type: 'string' },
                bodyPoints: { type: 'array', items: { type: 'string' } },
                conclusion: { type: 'string' },
              },
              required: ['intro', 'bodyPoints', 'conclusion'],
            },
          },
          required: ['totalScore', 'rubric', 'strengths', 'missingDimensions', 'lineImprovements', 'diagramSuggestion', 'modelOutline'],
        },
      },
    });
    const raw = interaction.output_text?.trim();
    if (!raw) {
      res.status(502).json({ error: 'Empty evaluation from Gemini.' });
      return;
    }
    const data = JSON.parse(raw);
    res.json({
      ...data,
      maxMarks,
      wordCount: actualWords,
      totalScore: Math.max(0, Math.min(maxMarks, Number(Number(data.totalScore || 0).toFixed(1)))),
    });
  } catch (err) {
    const mapped = mapGeminiError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

const CurrentAffairsDigestSchema = z.object({
  dateKey: z.string().max(20).optional(),
  focus: z.string().max(120).optional(),
});

app.post('/api/current-affairs/digest', async (req, res) => {
  const parsed = CurrentAffairsDigestSchema.safeParse(req.body || {});
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid digest request.' });
    return;
  }
  const dateKey = parsed.data.dateKey || new Date().toISOString().slice(0, 10);
  const focus = parsed.data.focus?.trim();
  const upscSubjects = ['Polity', 'History', 'Geography', 'Economy', 'Environment', 'Science & Tech', 'Ethics', 'Current Affairs'];
  try {
    const ai = getGeminiClient();
    const interaction = await ai.interactions.create({
      model: FAST_MODEL,
      system_instruction:
        'You are a senior UPSC CSE current affairs editor creating a high-yield daily GS-mapped digest. Prioritize evergreen constitutional, economic, ecological, science & tech, and foreign-policy themes relevant to UPSC Prelims & Mains (do not fabricate breaking statistics or claim specific live news dates unless timeless/well-established policy mechanisms). For the 5-question quiz, write DIFFICULT elimination-proof UPSC Prelims statement-based MCQs ("Consider the following statements... How many of the statements given above are correct?").',
      input: `Create a high-yield UPSC Current Affairs & Static-Linkage Study Digest for ${dateKey}${focus ? ` focusing on ${focus}` : ''}.\nProduce:\n1. Exactly 5 concise GS-mapped briefs covering diverse papers (GS-I, GS-II, GS-III, GS-IV). Each brief has: id, title, gsPaper ("GS-I"|"GS-II"|"GS-III"|"GS-IV"), subject (one of: ${upscSubjects.join(', ')}), topic (short relevant chapter theme), summary (2-3 sharp sentences), prelimsFacts (2-3 crisp bullets), mainsAngle (1 crisp analytical sentence).\n2. Exactly 5 DIFFICULT Prelims MCQs testing those exact 5 briefs (each with question, 4 plausible options, correctIndex 0-3, explanation).`,
      store: false,
      generation_config: { thinking_level: 'minimal' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            headline: { type: 'string' },
            briefs: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  title: { type: 'string' },
                  gsPaper: { type: 'string', enum: ['GS-I', 'GS-II', 'GS-III', 'GS-IV'] },
                  subject: { type: 'string', enum: upscSubjects },
                  topic: { type: 'string' },
                  summary: { type: 'string' },
                  prelimsFacts: { type: 'array', items: { type: 'string' } },
                  mainsAngle: { type: 'string' },
                },
                required: ['title', 'gsPaper', 'subject', 'topic', 'summary', 'prelimsFacts', 'mainsAngle'],
              },
            },
            quiz: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  question: { type: 'string' },
                  options: { type: 'array', items: { type: 'string' } },
                  correctIndex: { type: 'integer' },
                  explanation: { type: 'string' },
                },
                required: ['question', 'options', 'correctIndex', 'explanation'],
              },
            },
          },
          required: ['headline', 'briefs', 'quiz'],
        },
      },
    });
    const raw = interaction.output_text?.trim();
    if (!raw) {
      res.status(502).json({ error: 'Empty digest received from Gemini.' });
      return;
    }
    const data = JSON.parse(raw);
    res.json({
      dateKey,
      headline: String(data.headline || `Daily GS Digest — ${dateKey}`),
      briefs: (Array.isArray(data.briefs) ? data.briefs : []).slice(0, 5),
      quiz: (Array.isArray(data.quiz) ? data.quiz : []).slice(0, 5).map((q: Record<string, unknown>) => ({
        question: String(q.question || ''),
        options: Array.isArray(q.options) ? q.options.slice(0, 4).map(String) : [],
        correctIndex: Math.max(0, Math.min(3, Math.floor(Number(q.correctIndex) || 0))),
        explanation: String(q.explanation || ''),
      })),
    });
  } catch (err) {
    const mapped = mapGeminiError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

const ImporterGenerateSchema = z.object({
  exam: z.enum(ALL_EXAMS),
  subject: z.enum(ALL_SUBJECTS),
  topic: z.string().min(1).max(120),
  text: z.string().max(30000).optional(),
  pdfBase64: z.string().max(6_500_000).optional(),
});

app.post('/api/importer/generate', async (req, res) => {
  const parsed = ImporterGenerateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid notes import payload.' });
    return;
  }
  const { exam, subject, topic, text, pdfBase64 } = parsed.data;
  if ((!text || text.trim().length < 30) && !pdfBase64) {
    res.status(400).json({ error: 'Paste at least 30 characters of notes or upload a PDF file.' });
    return;
  }

  try {
    const ai = getGeminiClient();
    const promptText = `From the provided ${exam} (${subject} — ${topic}) study notes/PDF, generate:
1. A crisp high-yield summary (3-4 sentences).
2. Exactly 6 spaced-repetition flashcards (front = tight active-recall question, back = crisp verified answer).
3. Exactly 5 DIFFICULT exam-level MCQs strictly derived from the material (with tricky close distractors, multi-statement/exception traps where appropriate, 4 options, correctIndex 0-3, and crisp 1-2 sentence explanation).
Use plain Unicode math (x², √, π, Δ, θ, →, ≤, ≥, μ, λ, Ω) instead of LaTeX.${text ? `\n\nNotes content:\n${text.trim()}` : ''}`;

    const inputPayload = pdfBase64
      ? [
          {
            type: 'document' as const,
            mime_type: 'application/pdf',
            data: pdfBase64.replace(/^data:application\/pdf;base64,/, ''),
          },
          { type: 'text' as const, text: promptText },
        ]
      : promptText;

    const interaction = await ai.interactions.create({
      model: FAST_MODEL,
      system_instruction:
        'You convert student coaching PDFs and lecture notes into accurate chapter summaries, active-recall flashcards, and challenging exam-level MCQs. Ground every fact strictly in the supplied material.',
      input: inputPayload,
      store: false,
      generation_config: { thinking_level: pdfBase64 ? 'low' : 'minimal' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            summary: { type: 'string' },
            flashcards: {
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
            quiz: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  question: { type: 'string' },
                  options: { type: 'array', items: { type: 'string' } },
                  correctIndex: { type: 'integer' },
                  explanation: { type: 'string' },
                },
                required: ['question', 'options', 'correctIndex', 'explanation'],
              },
            },
          },
          required: ['summary', 'flashcards', 'quiz'],
        },
      },
    });
    const raw = interaction.output_text?.trim();
    if (!raw) {
      res.status(502).json({ error: 'Empty response from notes importer.' });
      return;
    }
    const data = JSON.parse(raw);
    res.json({
      summary: String(data.summary || ''),
      flashcards: (Array.isArray(data.flashcards) ? data.flashcards : []).slice(0, 8).map((c: Record<string, unknown>) => ({
        exam,
        subject,
        topic,
        front: String(c.front || '').slice(0, 350),
        back: String(c.back || '').slice(0, 650),
      })),
      quiz: (Array.isArray(data.quiz) ? data.quiz : []).slice(0, 5).map((q: Record<string, unknown>) => ({
        question: String(q.question || ''),
        options: Array.isArray(q.options) ? q.options.slice(0, 4).map(String) : [],
        correctIndex: Math.max(0, Math.min(3, Math.floor(Number(q.correctIndex) || 0))),
        explanation: String(q.explanation || ''),
      })),
    });
  } catch (err) {
    const mapped = mapGeminiError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

// ---------------------------------------------------------------------------
// UPSC Essay & GS-IV Ethics Case-Study Studio
// ---------------------------------------------------------------------------
const EssayEvalSchema = z.object({
  mode: z.enum(['essay', 'case-study']),
  prompt: z.string().min(5).max(1500),
  answer: z.string().min(30).max(15000),
  outline: z.string().max(4000).optional(),
  stakeholders: z.string().max(2000).optional(),
});

app.post('/api/essay/evaluate', async (req, res) => {
  const parsed = EssayEvalSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Write at least 30 characters before evaluating.' });
    return;
  }
  const { mode, prompt, answer, outline, stakeholders } = parsed.data;
  try {
    const ai = getGeminiClient();
    const wordCount = answer.trim().split(/\s+/).filter(Boolean).length;
    const isEssay = mode === 'essay';
    const interaction = await ai.interactions.create({
      model: FAST_MODEL,
      system_instruction: isEssay
        ? 'You are a strict UPSC CSE Essay examiner (125 marks scale). Score critically on Thesis Clarity, Multi-Dimensional Coverage (PESTLE/historical/ethical/global), Flow & Transitions, Examples/Anecdotes/Quotes, and Balanced Conclusion. Do not flatter weak drafts.'
        : 'You are a strict UPSC CSE GS-IV Ethics Case-Study examiner (20 marks scale). Score critically on Ethical Dilemma Identification, Stakeholder Mapping, Value Anchoring (Nolan principles, constitutional morality, thinkers), Options Evaluation (merits/demerits), and Actionable Pragmatic Resolution.',
      input: `${isEssay ? 'Essay Topic' : 'GS-IV Case Study'}: ${prompt}
Word count: ${wordCount}
${outline ? `Student Outline:\n${outline}\n` : ''}${stakeholders ? `Stakeholders listed:\n${stakeholders}\n` : ''}
Student Draft:
${answer}`,
      store: false,
      generation_config: { thinking_level: 'low' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            score: { type: 'number' },
            maxScore: { type: 'number' },
            verdict: { type: 'string' },
            rubric: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  criterion: { type: 'string' },
                  score: { type: 'number' },
                  max: { type: 'number' },
                  note: { type: 'string' },
                },
                required: ['criterion', 'score', 'max', 'note'],
              },
            },
            strengths: { type: 'array', items: { type: 'string' } },
            missingDimensions: { type: 'array', items: { type: 'string' } },
            upgrades: { type: 'array', items: { type: 'string' } },
            modelOutline: { type: 'array', items: { type: 'string' } },
          },
          required: ['score', 'maxScore', 'verdict', 'rubric', 'strengths', 'missingDimensions', 'upgrades', 'modelOutline'],
        },
      },
    });
    const raw = interaction.output_text?.trim();
    if (!raw) {
      res.status(502).json({ error: 'Empty response from essay evaluator.' });
      return;
    }
    res.json(JSON.parse(raw));
  } catch (err) {
    const mapped = mapGeminiError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

// ---------------------------------------------------------------------------
// Voice Viva & Mock Interview (UPSC PT & JEE/NEET Oral Check)
// ---------------------------------------------------------------------------
const VivaTurnSchema = z.object({
  exam: ExamEnum,
  subject: z.string().min(1).max(80),
  profileNote: z.string().max(500).optional(),
  history: z
    .array(
      z.object({
        role: z.enum(['interviewer', 'candidate']),
        text: z.string().max(2500),
      })
    )
    .max(20),
  candidateAnswer: z.string().max(2500).optional(),
});

app.post('/api/viva/turn', async (req, res) => {
  const parsed = VivaTurnSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid interview turn payload.' });
    return;
  }
  const { exam, subject, profileNote, history, candidateAnswer } = parsed.data;
  try {
    const ai = getGeminiClient();
    const isUpsc = exam === 'UPSC';
    const isOpening = !candidateAnswer || candidateAnswer.trim().length === 0;
    const transcript = history
      .map((m) => `${m.role === 'interviewer' ? 'Panel' : 'Candidate'}: ${m.text}`)
      .join('\n');

    const interaction = await ai.interactions.create({
      model: FAST_MODEL,
      system_instruction: isUpsc
        ? 'You are a poised, probing UPSC Civil Services Personality Test (Interview Board) Chairperson. Ask crisp, balanced, analytical questions tied to the candidate’s DAF context, current governance issues, ethics, or policy trade-offs. Probe superficial answers politely with tough follow-ups. Keep spoken questions under 45 words.'
        : `You are a sharp ${exam} oral viva examiner testing deep ${subject} intuition. Ask conceptual "why/what-if" questions (no long arithmetic) that expose shaky fundamentals or edge-case traps. Keep questions crisp and speakable under 40 words.`,
      input: isOpening
        ? `Start the ${isUpsc ? 'UPSC Personality Test mock interview' : `${exam} ${subject} oral viva`}.${
            profileNote ? `\nCandidate background / DAF focus: ${profileNote}` : ''
          }\nAsk the opening question now.`
        : `Transcript so far:\n${transcript}\nCandidate just replied: ${candidateAnswer.trim()}\n${
            profileNote ? `Candidate context: ${profileNote}\n` : ''
          }Evaluate the candidate's reply briefly (clarity 1-10, depth 1-10, balance 1-10, 1 crisp coaching tip, 1 model phrase/point) and ask the next sharp follow-up question.`,
      store: false,
      generation_config: { thinking_level: 'minimal' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            nextQuestion: { type: 'string' },
            feedback: {
              type: 'object',
              properties: {
                clarity: { type: 'integer' },
                depth: { type: 'integer' },
                balance: { type: 'integer' },
                tip: { type: 'string' },
                modelPoint: { type: 'string' },
              },
              required: ['clarity', 'depth', 'balance', 'tip', 'modelPoint'],
            },
          },
          required: ['nextQuestion'],
        },
      },
    });
    const raw = interaction.output_text?.trim();
    if (!raw) {
      res.status(502).json({ error: 'Empty response from viva examiner.' });
      return;
    }
    const data = JSON.parse(raw);
    res.json({
      nextQuestion: String(data.nextQuestion || ''),
      feedback: isOpening ? null : data.feedback ?? null,
    });
  } catch (err) {
    const mapped = mapGeminiError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

// ---------------------------------------------------------------------------
// Timed Speed-Drills & Assertion-Reason Arena
// ---------------------------------------------------------------------------
const SpeedDrillSchema = z.object({
  exam: ExamEnum,
  mode: z.enum(['assertion-reason', 'quant-speed', 'organic-reagents', 'polity-chronology']),
});

app.post('/api/speed-drill/generate', async (req, res) => {
  const parsed = SpeedDrillSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid speed drill request.' });
    return;
  }
  const { exam, mode } = parsed.data;
  const modePrompt: Record<typeof mode, { subject: string; topic: string; desc: string }> = {
    'assertion-reason': {
      subject: exam === 'UPSC' ? 'Polity' : exam === 'NEET' ? 'Biology' : 'Physics',
      topic: 'Assertion-Reason Traps',
      desc: 'Generate 6 strict Assertion (A) and Reason (R) questions using the classic 4 options: (0) Both A & R true and R explains A, (1) Both true but R does NOT explain A, (2) A true, R false, (3) A false, R true. Target subtle textbook exceptions.',
    },
    'quant-speed': {
      subject: exam === 'UPSC' ? 'CSAT' : 'Mathematics',
      topic: 'Speed Calculation Drill',
      desc: `Generate 6 fast mental-math / shortcut quantitative problems (${exam === 'UPSC' ? 'CSAT ratios, remainders, percentages, TSD' : 'JEE/NEET quick estimation, logs, units, vectors, kinematics'}). Every question must be solvable in under 30 seconds with a clever shortcut.`,
    },
    'organic-reagents': {
      subject: 'Chemistry',
      topic: 'Organic Reagents & Selectivity',
      desc: 'Generate 6 sharp reagent-matching / selectivity MCQs (PCC vs KMnO4, Lindlar vs Birch, Aldol vs Cannizzaro, SN1 vs SN2 stereochemistry, Hofmann vs Saytzeff). Target exact regio/stereochemical traps.',
    },
    'polity-chronology': {
      subject: 'Polity',
      topic: 'Articles, Amendments & Chronology',
      desc: 'Generate 6 sharp UPSC Prelims speed MCQs testing exact Constitutional Articles, Schedules, landmark SC judgments, Acts (1909/1919/1935), and chronological ordering traps.',
    },
  };
  const cfg = modePrompt[mode];
  try {
    const ai = getGeminiClient();
    const interaction = await ai.interactions.create({
      model: FAST_MODEL,
      system_instruction:
        'You craft ultra-sharp 30-second speed-drill MCQs for serious JEE, NEET, and UPSC aspirants. Every item must have exactly 4 distinct options (no A/B/C/D prefix), verified correctIndex (0-3), and a 1-sentence explanation revealing the exact shortcut or trap. Use plain Unicode math (x², √, π, Δ, θ, →, ≤, ≥, μ, λ, Ω) instead of LaTeX.',
      input: `Exam context: ${exam}\n${cfg.desc}\nReturn strictly valid JSON.`,
      store: false,
      generation_config: { thinking_level: 'low' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            questions: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  question: { type: 'string' },
                  options: { type: 'array', items: { type: 'string' } },
                  correctIndex: { type: 'integer' },
                  explanation: { type: 'string' },
                  shortcut: { type: 'string' },
                },
                required: ['question', 'options', 'correctIndex', 'explanation', 'shortcut'],
              },
            },
          },
          required: ['questions'],
        },
      },
    });
    const raw = interaction.output_text?.trim();
    if (!raw) {
      res.status(502).json({ error: 'Empty response from speed drill generator.' });
      return;
    }
    const data = JSON.parse(raw);
    const items = (Array.isArray(data.questions) ? data.questions : []).slice(0, 6).map((q: Record<string, unknown>) => ({
      exam,
      subject: cfg.subject,
      topic: cfg.topic,
      difficulty: 'Exam Level' as const,
      question: String(q.question || ''),
      options: Array.isArray(q.options) ? q.options.slice(0, 4).map(String) : [],
      correctIndex: Math.max(0, Math.min(3, Math.floor(Number(q.correctIndex) || 0))),
      explanation: String(q.explanation || ''),
      shortcut: String(q.shortcut || ''),
    }));
    res.json({ mode, subject: cfg.subject, topic: cfg.topic, questions: items });
  } catch (err) {
    const mapped = mapGeminiError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

// ---------------------------------------------------------------------------
// Handwritten Solution / OMR Error Scanner
// ---------------------------------------------------------------------------
const ErrorScanSchema = z.object({
  exam: ExamEnum,
  subject: SubjectEnum,
  imageBase64: z.string().min(50).max(6_500_000),
  mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp']).default('image/jpeg'),
  note: z.string().max(1000).optional(),
});

app.post('/api/error-scan/analyze', async (req, res) => {
  const parsed = ErrorScanSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Upload a valid JPG, PNG, or WebP image of your solution or test sheet.' });
    return;
  }
  const { exam, subject, imageBase64, mimeType, note } = parsed.data;
  try {
    const ai = getGeminiClient();
    const cleaned = imageBase64.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '');
    const interaction = await ai.interactions.create({
      model: FAST_MODEL,
      system_instruction:
        'You are a sharp diagnostic examiner analyzing photos of handwritten solutions, rough work, or marked test/OMR questions for JEE, NEET, and UPSC aspirants. Pinpoint the exact step or misconception where the student went wrong, classify the error tag strictly as one of: "Conceptual gap", "Silly calculation", "Misread question", "Time pressure", or "Guess", provide the corrected step-by-step fix, and generate one tight flashcard front/back to prevent repeating the mistake. Use plain Unicode symbols instead of LaTeX.',
      input: [
        { type: 'image' as const, mime_type: mimeType, data: cleaned },
        {
          type: 'text' as const,
          text: `Exam: ${exam}, Subject: ${subject}.${note ? `\nStudent note: ${note}` : ''}\nDiagnose the mistake(s) shown in this image and return strictly valid JSON.`,
        },
      ],
      store: false,
      generation_config: { thinking_level: 'low' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            extractedQuestion: { type: 'string' },
            mistakeSummary: { type: 'string' },
            errorTag: {
              type: 'string',
              enum: ['Conceptual gap', 'Silly calculation', 'Misread question', 'Time pressure', 'Guess'],
            },
            topic: { type: 'string' },
            correctedSteps: { type: 'array', items: { type: 'string' } },
            preventionRule: { type: 'string' },
            flashcardFront: { type: 'string' },
            flashcardBack: { type: 'string' },
          },
          required: [
            'extractedQuestion',
            'mistakeSummary',
            'errorTag',
            'topic',
            'correctedSteps',
            'preventionRule',
            'flashcardFront',
            'flashcardBack',
          ],
        },
      },
    });
    const raw = interaction.output_text?.trim();
    if (!raw) {
      res.status(502).json({ error: 'Empty response from error scanner.' });
      return;
    }
    res.json(JSON.parse(raw));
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
    app.use(
      express.static(distPath, {
        setHeaders(res, filePath) {
          const base = path.basename(filePath);
          if (base === 'sw.js' || base === 'registerSW.js' || base === 'manifest.webmanifest' || base === 'index.html') {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          }
        },
      })
    );
    app.get('*', (req, res) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'API route not found' });
        return;
      }
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Pravaah Prep server running on http://localhost:${PORT}`);
  });
}

startServer();
