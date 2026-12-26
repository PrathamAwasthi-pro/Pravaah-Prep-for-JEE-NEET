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

const QuizGenerateSchema = z.object({
  exam: z.enum(['JEE', 'NEET']),
  subject: z.enum(['Physics', 'Chemistry', 'Mathematics', 'Biology']),
  topic: z.string().min(1).max(100),
  difficulty: z.enum(['Foundation', 'Moderate', 'Exam Level']),
  avoidQuestions: z.array(z.string().max(200)).max(8).optional(),
});

const QuizChatSchema = z.object({
  exam: z.enum(['JEE', 'NEET']),
  subject: z.enum(['Physics', 'Chemistry', 'Mathematics', 'Biology']),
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
  examTrack: z.enum(['JEE', 'NEET', 'Both']),
  dailyTargetHours: z.number().min(1).max(14),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  weakTopics: z
    .array(
      z.object({
        exam: z.enum(['JEE', 'NEET']),
        subject: z.enum(['Physics', 'Chemistry', 'Mathematics', 'Biology']),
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

  const { exam, subject, topic, difficulty, avoidQuestions = [] } = parsed.data;
  const avoidText =
    avoidQuestions.length > 0
      ? `\nAvoid repeating these recent questions:\n- ${avoidQuestions.join('\n- ')}`
      : '';

  try {
    const ai = getGeminiClient();
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction:
        'You are an experienced JEE and NEET question author and examiner. Create accurate, unambiguous, syllabus-aligned single-choice MCQ questions. Use clean plain Unicode math notation (e.g., x², √2, π, ΔH, θ, →, ≤, ≥, μ, λ, Ω) instead of raw LaTeX dollar signs or backslashes so every formula reads cleanly as plain text. Double-check all calculations so the correctIndex matches the exact right option.',
      input: `Generate ONE original ${exam} multiple-choice question.\nSubject: ${subject}\nTopic: ${topic}\nDifficulty: ${difficulty}${avoidText}\nEnsure all 4 options are plausible and distinct, and write a clear step-by-step explanation (under 180 words) ending with the key formula or NCERT concept takeaway.`,
      store: false,
      generation_config: { thinking_level: 'low' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            question: { type: 'string', description: 'The complete MCQ question stem in plain readable Unicode math.' },
            options: {
              type: 'array',
              items: { type: 'string' },
              description: 'Exactly 4 distinct answer choices without A/B/C/D prefixes.',
            },
            correctIndex: { type: 'integer', description: 'Zero-based index (0, 1, 2, or 3) of the correct option.' },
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
      question: data.question.slice(0, 1000),
      options: data.options.slice(0, 4).map((opt) => String(opt).slice(0, 300)),
      correctIndex: Math.floor(data.correctIndex),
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
      system_instruction: `You are an encouraging, rigorous ${exam} tutor specializing in ${subject} (current topic focus: ${topic || 'General'}). Help students solve doubts step by step, ask Socratic follow-up questions when appropriate, highlight common exam traps, and quiz them cleanly when asked. Use clean readable plain text with Unicode math symbols (x², √, θ, Δ, π, →, ≤, ≥, μ, λ, Ω) instead of LaTeX backslashes or dollar signs. Keep answers crisp, well-structured with short paragraphs or numbered steps, and under 280 words unless a full derivation is requested.`,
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
    examTrack === 'JEE' ? 'JEE (Physics, Chemistry, Mathematics)' : examTrack === 'NEET' ? 'NEET (Physics, Chemistry, Biology)' : 'Both JEE & NEET (Physics, Chemistry, Mathematics, Biology)';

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
        'You are an expert JEE and NEET academic mentor creating realistic, actionable 7-day study plans. Balance concept revision, problem drills, and active recall. Prioritize flagged weak topics early in the week with High priority. Return strictly valid JSON.',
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
              exam: { type: 'string', enum: ['JEE', 'NEET'] },
              subject: { type: 'string', enum: ['Physics', 'Chemistry', 'Mathematics', 'Biology'] },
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
      const validExam = t.exam === 'NEET' ? 'NEET' : 'JEE';
      const validSubject = ['Physics', 'Chemistry', 'Mathematics', 'Biology'].includes(t.subject)
        ? t.subject
        : 'Physics';
      const normalizedExam =
        validSubject === 'Biology' ? 'NEET' : validSubject === 'Mathematics' ? 'JEE' : validExam;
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
  exam: z.enum(['JEE', 'NEET']),
  subject: z.enum(['Physics', 'Chemistry', 'Mathematics', 'Biology']),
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
      ? 'Explain from first principles using simple intuition, explicit algebraic steps, and zero skipped manipulations. Define every symbol used.'
      : proficiencyLevel === 'Intermediate'
      ? 'Give a balanced exam-ready derivation referencing the governing theorem/NCERT law, clean intermediate steps, and unit/sign checks.'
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
        'You are an accurate JEE & NEET doubt-clearing faculty member. Carefully verify every numerical calculation, sign convention, unit conversion, and NCERT fact before answering. Return strictly valid JSON matching the requested schema.',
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
  exam: z.enum(['JEE', 'NEET']),
  subjectScope: z.enum(['All', 'Physics', 'Chemistry', 'Mathematics', 'Biology']),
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
        : 'Physics, Chemistry, Biology (balanced evenly)'
      : subjectScope;

  try {
    const ai = getGeminiClient();
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction:
        'You are an official JEE/NEET mock test setter. Generate original, accurate, single-choice MCQs with verified answers. Use plain Unicode math (x², √, π, Δ, θ, →, ≤, ≥, μ, λ, Ω) instead of LaTeX backslashes or dollar signs.',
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
              subject: { type: 'string', enum: ['Physics', 'Chemistry', 'Mathematics', 'Biology'] },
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
      const subj = ['Physics', 'Chemistry', 'Mathematics', 'Biology'].includes(q.subject)
        ? q.subject
        : subjectScope === 'All'
        ? 'Physics'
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
  exam: z.enum(['JEE', 'NEET', 'Both']),
  subject: z.enum(['Physics', 'Chemistry', 'Mathematics', 'Biology']),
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
        'You create concise, ultra-high-yield JEE & NEET formula and rapid-revision sheets. Use plain Unicode math (x², √, π, Δ, θ, →, ≤, ≥, μ, λ, Ω) instead of LaTeX backslashes or dollar signs.',
      input: `Create a compact rapid-revision formula/concept sheet for ${exam} ${subject} — chapter: ${topic}. Provide a 1-sentence summary and 5 to 7 must-know formulas, rules, or NCERT mnemonics.`,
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
    res.json({
      id: `ai_${subject.toLowerCase()}_${topic.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 40)}`,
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

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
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
