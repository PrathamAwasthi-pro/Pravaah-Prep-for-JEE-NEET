import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, ArrowRight, CheckCircle2, Loader2, Sparkles, XCircle } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { getDefaultExamForTrack, getSubjectsForTrack, SUBJECT_COLORS, type ExamTrack, type ExamType, type Subject } from '../lib/curriculum';
import type { PyqSample } from '../lib/types';

interface PyqVaultViewProps {
  examTrack: ExamTrack;
  onPracticeTopic: (exam: ExamType, subject: Subject, topic: string) => void;
}

interface ChapterTrend {
  exam: ExamType;
  subject: Subject;
  topic: string;
  y2022: number;
  y2023: number;
  y2024: number;
  y2025: number;
  weightage: 'High' | 'Medium';
  recurringIdea: string;
}

const CHAPTER_TRENDS: ChapterTrend[] = [
  { exam: 'JEE', subject: 'Physics', topic: 'Modern Physics', y2022: 3, y2023: 4, y2024: 4, y2025: 4, weightage: 'High', recurringIdea: 'Photoelectric threshold, de Broglie wavelength ratio, Bohr transitions.' },
  { exam: 'JEE', subject: 'Physics', topic: 'Current Electricity', y2022: 3, y2023: 3, y2024: 3, y2025: 3, weightage: 'High', recurringIdea: 'Wheatstone bridge balance, potentiometer/meter bridge, RC transient.' },
  { exam: 'JEE', subject: 'Physics', topic: 'Electrostatics', y2022: 2, y2023: 3, y2024: 3, y2025: 3, weightage: 'High', recurringIdea: 'Gauss law symmetry, dipole torque, capacitor dielectric slab energy.' },
  { exam: 'JEE', subject: 'Chemistry', topic: 'Coordination Compounds', y2022: 2, y2023: 3, y2024: 3, y2025: 3, weightage: 'High', recurringIdea: 'CFT spin-only magnetic moment, isomerism count, spectrochemical series.' },
  { exam: 'JEE', subject: 'Chemistry', topic: 'Electrochemistry', y2022: 2, y2023: 2, y2024: 3, y2025: 2, weightage: 'High', recurringIdea: 'Nernst equation, Kohlrausch molar conductance, Faraday electrolysis.' },
  { exam: 'JEE', subject: 'Mathematics', topic: 'Matrices & Determinants', y2022: 2, y2023: 3, y2024: 3, y2025: 3, weightage: 'High', recurringIdea: 'Adjoint determinant identity, Cramer consistency, Cayley-Hamilton.' },
  { exam: 'JEE', subject: 'Mathematics', topic: 'Vectors & 3D Geometry', y2022: 3, y2023: 4, y2024: 4, y2025: 4, weightage: 'High', recurringIdea: 'Shortest distance between skew lines, image of point in line/plane.' },
  { exam: 'JEE', subject: 'Mathematics', topic: 'Definite Integration', y2022: 2, y2023: 3, y2024: 2, y2025: 3, weightage: 'High', recurringIdea: 'King property ∫f(a+b−x)dx, Leibniz differentiation under integral.' },
  { exam: 'NEET', subject: 'Biology', topic: 'Molecular Basis of Inheritance', y2022: 5, y2023: 6, y2024: 6, y2025: 6, weightage: 'High', recurringIdea: 'Lac operon regulation, DNA replication enzymes, genetic code features.' },
  { exam: 'NEET', subject: 'Biology', topic: 'Biotechnology: Principles & Processes', y2022: 4, y2023: 5, y2024: 5, y2025: 5, weightage: 'High', recurringIdea: 'pBR322 selectable markers, PCR steps, EcoRI palindromic recognition.' },
  { exam: 'NEET', subject: 'Biology', topic: 'Human Reproduction', y2022: 4, y2023: 4, y2024: 5, y2025: 4, weightage: 'High', recurringIdea: 'Hormonal peaks in menstrual cycle, spermatogenesis vs oogenesis.' },
  { exam: 'NEET', subject: 'Biology', topic: 'Principles of Inheritance & Variation', y2022: 5, y2023: 5, y2024: 4, y2025: 5, weightage: 'High', recurringIdea: 'Pedigree tracking, linkage/recombination frequency, codominance.' },
  { exam: 'NEET', subject: 'Chemistry', topic: 'Chemical Bonding', y2022: 3, y2023: 4, y2024: 4, y2025: 4, weightage: 'High', recurringIdea: 'VSEPR geometry/lone pairs, bond order via MOT, dipole moment zero cases.' },
  { exam: 'NEET', subject: 'Chemistry', topic: 'Aldehydes, Ketones & Acids', y2022: 3, y2023: 3, y2024: 3, y2025: 3, weightage: 'Medium', recurringIdea: 'Aldol vs Cannizzaro test, Tollens/Fehling distinction, pKa order.' },
  { exam: 'NEET', subject: 'Physics', topic: 'Ray Optics', y2022: 3, y2023: 3, y2024: 4, y2025: 3, weightage: 'High', recurringIdea: 'Prism minimum deviation, lens-maker equation, TIR critical angle.' },
  { exam: 'NEET', subject: 'Physics', topic: 'Semiconductor Electronics', y2022: 3, y2023: 3, y2024: 3, y2025: 3, weightage: 'Medium', recurringIdea: 'Logic gate truth tables, Zener diode regulation, forward/reverse bias.' },
  { exam: 'UPSC', subject: 'Polity', topic: 'Fundamental Rights & Parliament', y2022: 8, y2023: 7, y2024: 9, y2025: 8, weightage: 'High', recurringIdea: 'Writs & Art 32/226, Money Bill procedure, Tenth Schedule disqualification, Basic Structure.' },
  { exam: 'UPSC', subject: 'Economy', topic: 'RBI, Inflation & Fiscal Policy', y2022: 10, y2023: 9, y2024: 8, y2025: 9, weightage: 'High', recurringIdea: 'Repo/OMO liquidity effects, CPI vs WPI weights, FRBM targets, BoP current vs capital account.' },
  { exam: 'UPSC', subject: 'Environment', topic: 'Protected Areas & Climate Treaties', y2022: 9, y2023: 10, y2024: 8, y2025: 9, weightage: 'High', recurringIdea: 'National Parks/rivers mapping, WPA 1972 schedules, IUCN status, UNFCCC/COP mechanisms.' },
  { exam: 'UPSC', subject: 'History', topic: 'Gandhian Era & Freedom Struggle', y2022: 6, y2023: 5, y2024: 6, y2025: 5, weightage: 'High', recurringIdea: '1909/1919/1935 Acts, Civil Disobedience events, socio-religious reformers, Buddhist/Jain sects.' },
  { exam: 'UPSC', subject: 'Geography', topic: 'Indian Drainage, Monsoon & Mapping', y2022: 7, y2023: 8, y2024: 7, y2025: 8, weightage: 'High', recurringIdea: 'Tributaries of Indus/Ganga/Godavari, El Niño/IOD, passes, straits, and places in news.' },
  { exam: 'UPSC', subject: 'Science & Tech', topic: 'Space, Biotech & Emerging Tech', y2022: 6, y2023: 7, y2024: 6, y2025: 7, weightage: 'Medium', recurringIdea: 'ISRO orbits (LEO/GEO/SSO), CRISPR/mRNA vaccines, quantum/AI terms, defence missiles.' },
  { exam: 'UPSC', subject: 'Current Affairs', topic: 'Schemes, Reports & International Bodies', y2022: 9, y2023: 8, y2024: 9, y2025: 8, weightage: 'High', recurringIdea: 'Global indices publishers, India’s membership in groupings, flagship welfare schemes & acts.' },
  { exam: 'UPSC', subject: 'CSAT', topic: 'Reading Comprehension & Number System', y2022: 14, y2023: 16, y2024: 15, y2025: 15, weightage: 'High', recurringIdea: 'Critical assumption/corollary passages, remainder theorem, divisibility, P&C counting.' },
];

export function PyqVaultView({ examTrack, onPracticeTopic }: PyqVaultViewProps) {
  const defaultExam: ExamType = getDefaultExamForTrack(examTrack);
  const [exam, setExam] = useState<ExamType>(defaultExam);
  const [subjectFilter, setSubjectFilter] = useState<'All' | Subject>('All');

  const [selectedChapter, setSelectedChapter] = useState<ChapterTrend | null>(null);
  const [pyqs, setPyqs] = useState<PyqSample[]>([]);
  const [chosenAnswers, setChosenAnswers] = useState<Record<number, number>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cacheRef = useRef<Map<string, PyqSample[]>>(new Map());
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const subjects = getSubjectsForTrack(exam);

  const rows = useMemo(() => {
    return CHAPTER_TRENDS.filter(
      (r) => r.exam === exam && (subjectFilter === 'All' || r.subject === subjectFilter)
    ).sort((a, b) => (b.y2022 + b.y2023 + b.y2024 + b.y2025) - (a.y2022 + a.y2023 + a.y2024 + a.y2025));
  }, [exam, subjectFilter]);

  const chartData = useMemo(() => {
    return rows.slice(0, 6).map((r) => ({
      name: r.topic.length > 18 ? `${r.topic.slice(0, 17)}…` : r.topic,
      '2022': r.y2022,
      '2023': r.y2023,
      '2024': r.y2024,
      '2025': r.y2025,
    }));
  }, [rows]);

  const handleLoadPyqs = async (row: ChapterTrend, forceRefresh = false) => {
    const cacheKey = `${row.exam}|${row.subject}|${row.topic}`;
    setSelectedChapter(row);
    setChosenAnswers({});
    setError(null);

    if (!forceRefresh) {
      const cached = cacheRef.current.get(cacheKey);
      if (cached && cached.length > 0) {
        abortRef.current?.abort();
        setPyqs(cached);
        setLoading(false);
        return;
      }
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setPyqs([]);
    setLoading(true);
    const collected: PyqSample[] = [];

    try {
      const res = await fetch('/api/pyq/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ exam: row.exam, subject: row.subject, topic: row.topic, stream: true }),
        signal: controller.signal,
      });

      const contentType = res.headers.get('content-type') || '';
      if (!res.ok || !contentType.includes('text/event-stream') || !res.body) {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Failed to load PYQ-pattern questions.');
        const list = (data.items || []) as PyqSample[];
        setPyqs(list);
        if (list.length > 0) cacheRef.current.set(cacheKey, list);
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let streamError: string | null = null;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const parts = buffer.split('\n\n');
        buffer = parts.pop() ?? '';

        for (const chunk of parts) {
          const line = chunk.split('\n').find((l) => l.startsWith('data:'));
          if (!line) continue;
          const jsonStr = line.slice(5).trim();
          if (!jsonStr) continue;
          try {
            const event = JSON.parse(jsonStr) as {
              type: 'item' | 'done' | 'error';
              item?: PyqSample;
              error?: string;
            };
            if (event.type === 'item' && event.item) {
              collected.push(event.item);
              setPyqs([...collected]);
            } else if (event.type === 'error') {
              streamError = event.error || 'Failed to load PYQ-pattern questions.';
            }
          } catch {
            // Ignore partial frame
          }
        }
      }

      if (controller.signal.aborted) return;

      if (collected.length > 0) {
        cacheRef.current.set(cacheKey, collected);
      } else {
        throw new Error(streamError || 'Failed to load PYQ-pattern questions.');
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setError(err instanceof Error ? err.message : 'Unable to reach PYQ generator.');
    } finally {
      if (!controller.signal.aborted) {
        setLoading(false);
      }
    }
  };

  return (
    <div className="space-y-6">
      {/* Header filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-[#F1F5F9] rounded-lg">
          {(['JEE', 'NEET', 'UPSC'] as const).map((opt) => (
            <button
              key={opt}
              type="button"
              onClick={() => {
                setExam(opt);
                setSubjectFilter('All');
                setSelectedChapter(null);
                setPyqs([]);
              }}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                exam === opt ? 'bg-white text-[#0F172A] shadow-xs' : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              {opt}
            </button>
          ))}
        </div>

        <select
          value={subjectFilter}
          onChange={(e) => setSubjectFilter(e.target.value as 'All' | Subject)}
          aria-label="Filter subject"
          className="h-9 px-3 text-xs font-medium bg-white border border-[#CBD5E1] rounded-lg text-[#0F172A]"
        >
          <option value="All">All subjects</option>
          {subjects.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
      </div>

      {/* Multi-year PYQ Frequency Chart */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-3">
        <div>
          <h2 className="text-base font-semibold text-[#0F172A]">Recurring chapter weightage (2022–2025)</h2>
          <p className="text-xs text-[#64748B]">Approximate average questions asked per shift/paper across recent {exam} cycles</p>
        </div>
        <div className="h-[250px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 8, right: 8, left: -18, bottom: 8 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
              <XAxis dataKey="name" tick={{ fill: '#64748B', fontSize: 10 }} axisLine={{ stroke: '#E2E8F0' }} tickLine={false} />
              <YAxis tick={{ fill: '#64748B', fontSize: 11 }} axisLine={false} tickLine={false} allowDecimals={false} />
              <Tooltip
                contentStyle={{ backgroundColor: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: '8px', fontSize: '12px' }}
              />
              <Bar dataKey="2022" fill="#CBD5E1" radius={[2, 2, 0, 0]} />
              <Bar dataKey="2023" fill="#93C5FD" radius={[2, 2, 0, 0]} />
              <Bar dataKey="2024" fill="#3B82F6" radius={[2, 2, 0, 0]} />
              <Bar dataKey="2025" fill="#1D4ED8" radius={[2, 2, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Vault Table */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-left text-xs font-medium text-[#64748B]">
                <th className="px-5 py-3">Chapter</th>
                <th className="px-4 py-3">Recurring PYQ focus</th>
                <th className="px-4 py-3 text-right">4-yr avg</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9]">
              {rows.map((row) => {
                const avg = ((row.y2022 + row.y2023 + row.y2024 + row.y2025) / 4).toFixed(1);
                return (
                  <tr key={`${row.exam}_${row.topic}`} className="hover:bg-[#F8FAFC]">
                    <td className="px-5 py-3.5 min-w-[200px]">
                      <p className="font-medium text-[#0F172A]">{row.topic}</p>
                      <p className="text-xs text-[#64748B] flex items-center gap-1.5 mt-0.5">
                        <span className="w-2 h-2 rounded-full" style={{ backgroundColor: SUBJECT_COLORS[row.subject] }} />
                        {row.subject} · {row.weightage} yield
                      </p>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-[#475569] max-w-md">{row.recurringIdea}</td>
                    <td className="px-4 py-3.5 text-right font-mono text-xs font-semibold text-[#0F172A] tabular-nums">
                      {avg} Qs
                    </td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap space-x-3">
                      <button
                        type="button"
                        onClick={() => void handleLoadPyqs(row)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#1D4ED8] hover:text-[#1E40AF]"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        PYQ drills
                      </button>
                      <button
                        type="button"
                        onClick={() => onPracticeTopic(row.exam, row.subject, row.topic)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-[#475569] hover:text-[#0F172A]"
                      >
                        Quiz <ArrowRight className="w-3 h-3" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Generated PYQ-Pattern Questions */}
      {selectedChapter && (
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-semibold text-[#0F172A]">
                {selectedChapter.topic} — PYQ-pattern drills
              </h3>
              <p className="text-xs text-[#64748B]">Original practice items modeled on recurring {selectedChapter.exam} question styles</p>
            </div>
            <button
              type="button"
              onClick={() => void handleLoadPyqs(selectedChapter, true)}
              disabled={loading}
              className="px-3 py-1.5 text-xs font-semibold text-[#0F172A] bg-[#F1F5F9] hover:bg-[#E2E8F0] disabled:opacity-60 rounded-lg"
            >
              Regenerate
            </button>
          </div>

          {loading && pyqs.length === 0 && (
            <div className="py-8 flex items-center justify-center gap-2 text-xs text-[#64748B]">
              <Loader2 className="w-4 h-4 animate-spin text-[#1D4ED8]" />
              Loading recurring-pattern questions...
            </div>
          )}
          {loading && pyqs.length > 0 && (
            <div className="flex items-center gap-2 text-xs text-[#64748B]">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#1D4ED8]" />
              Loading remaining question...
            </div>
          )}

          {error && (
            <div className="p-3 text-xs text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-lg flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="space-y-4">
            {pyqs.map((q, idx) => {
              const picked = chosenAnswers[idx];
              const answered = picked !== undefined;
              return (
                <div key={idx} className="p-4 border border-[#E2E8F0] rounded-lg space-y-3 bg-[#F8FAFC]/50">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <span className="font-mono font-semibold text-[#1D4ED8]">{q.yearTag}</span>
                    <span className="text-[#64748B]">{q.concept}</span>
                  </div>
                  <p className="text-sm font-medium text-[#0F172A] whitespace-pre-line">{q.question}</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {q.options.map((opt, optIdx) => {
                      const isCorrect = optIdx === q.correctIndex;
                      const isSelected = optIdx === picked;
                      let style = 'bg-white border-[#CBD5E1] text-[#0F172A] hover:border-[#1D4ED8]';
                      if (answered) {
                        if (isCorrect) style = 'bg-[#F0FDF4] border-[#86EFAC] text-[#14532D]';
                        else if (isSelected) style = 'bg-[#FEF2F2] border-[#FCA5A5] text-[#7F1D1D]';
                        else style = 'bg-white border-[#E2E8F0] text-[#64748B]';
                      }
                      return (
                        <button
                          key={optIdx}
                          type="button"
                          disabled={answered}
                          onClick={() => setChosenAnswers((prev) => ({ ...prev, [idx]: optIdx }))}
                          className={`text-left px-3.5 py-2.5 text-xs rounded-lg border transition-colors flex items-start gap-2 ${style}`}
                        >
                          <span className="font-mono font-semibold shrink-0">{String.fromCharCode(65 + optIdx)}.</span>
                          <span>{opt}</span>
                        </button>
                      );
                    })}
                  </div>
                  {answered && (
                    <div className="pt-2 border-t border-[#E2E8F0] space-y-1 text-xs">
                      <p className="font-semibold flex items-center gap-1.5">
                        {picked === q.correctIndex ? (
                          <span className="text-[#15803D] inline-flex items-center gap-1"><CheckCircle2 className="w-3.5 h-3.5" /> Correct</span>
                        ) : (
                          <span className="text-[#B91C1C] inline-flex items-center gap-1"><XCircle className="w-3.5 h-3.5" /> Answer: {String.fromCharCode(65 + q.correctIndex)}</span>
                        )}
                      </p>
                      <p className="text-[#334155] leading-relaxed">{q.explanation}</p>
                      <p className="text-[#64748B] italic">{q.frequencyNote}</p>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
