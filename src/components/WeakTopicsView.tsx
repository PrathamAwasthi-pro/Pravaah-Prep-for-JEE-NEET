import { useMemo, useState } from 'react';
import { AlertCircle, CalendarPlus, CheckCircle2, Minus } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { getSubjectsForTrack, type ExamType, type Subject } from '../lib/curriculum';
import type { TopicStat, UserProfile } from '../lib/types';

interface WeakTopicsViewProps {
  profile: UserProfile;
  topicStats: TopicStat[];
  onPracticeTopic: (exam: ExamType, subject: Subject, topic: string) => void;
  onScheduleRevision: (stat: TopicStat) => Promise<void>;
  onOpenQuiz: () => void;
}

export function WeakTopicsView({
  profile,
  topicStats,
  onPracticeTopic,
  onScheduleRevision,
  onOpenQuiz,
}: WeakTopicsViewProps) {
  const [examFilter, setExamFilter] = useState<'All' | ExamType>('All');
  const [subjectFilter, setSubjectFilter] = useState<'All' | Subject>('All');
  const [statusFilter, setStatusFilter] = useState<'All' | 'Weak' | 'Improving' | 'Strong'>('All');
  const [scheduledKeys, setScheduledKeys] = useState<Set<string>>(new Set());
  const [imgFailed, setImgFailed] = useState(false);

  const subjects = getSubjectsForTrack(profile.examTrack);

  const filtered = useMemo(() => {
    return topicStats.filter((t) => {
      if (examFilter !== 'All' && t.exam !== examFilter) return false;
      if (subjectFilter !== 'All' && t.subject !== subjectFilter) return false;
      if (statusFilter !== 'All' && t.status !== statusFilter) return false;
      return true;
    });
  }, [topicStats, examFilter, subjectFilter, statusFilter]);

  const weakCount = topicStats.filter((t) => t.status === 'Weak').length;
  const improvingCount = topicStats.filter((t) => t.status === 'Improving').length;
  const strongCount = topicStats.filter((t) => t.status === 'Strong').length;

  const chartData = useMemo(
    () =>
      filtered.slice(0, 10).map((t) => ({
        name: t.topic.length > 26 ? `${t.topic.slice(0, 24)}…` : t.topic,
        fullTopic: t.topic,
        accuracy: t.accuracy,
        status: t.status,
      })),
    [filtered]
  );

  if (topicStats.length === 0) {
    return (
      <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
        <div className="lg:col-span-7 p-8 lg:p-12 flex flex-col justify-center space-y-4">
          <h2 className="font-display text-2xl font-bold text-[#0F172A]">
            Chapter-level weak-topic diagnostics
          </h2>
          <p className="text-sm text-[#475569] leading-relaxed max-w-lg">
            Every MCQ you solve in the Quiz Chatbot is automatically grouped by exam, subject, and chapter. Chapters below 60% accuracy are highlighted as priority weak areas with one-click revision scheduling.
          </p>
          <div className="pt-2">
            <button
              type="button"
              onClick={onOpenQuiz}
              className="px-5 py-2.5 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors"
            >
              Start first quiz drill
            </button>
          </div>
        </div>
        <div className="lg:col-span-5 min-h-[240px] bg-[#F1F5F9] overflow-hidden">
          {!imgFailed ? (
            <img
              src="/src/assets/images/exam_prep_abstract_1798259151217.jpg"
              alt="Minimalist optical prism and botanical leaf shadow representing Physics and Biology"
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-xs text-[#64748B]">
              Topic diagnostics activate after your first quiz
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Compact diagnostic summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 bg-white border border-[#E2E8F0] rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-[#E2E8F0]">
        <div className="p-5 space-y-1">
          <p className="text-xs font-medium text-[#64748B]">Weak topics (&lt; 60%)</p>
          <p className="font-mono text-2xl font-semibold text-[#B91C1C] tabular-nums">{weakCount}</p>
        </div>
        <div className="p-5 space-y-1">
          <p className="text-xs font-medium text-[#64748B]">Improving (60% – 79%)</p>
          <p className="font-mono text-2xl font-semibold text-[#B45309] tabular-nums">{improvingCount}</p>
        </div>
        <div className="p-5 space-y-1">
          <p className="text-xs font-medium text-[#64748B]">Strong (≥ 80%)</p>
          <p className="font-mono text-2xl font-semibold text-[#15803D] tabular-nums">{strongCount}</p>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-[#F1F5F9] rounded-lg">
          {(['All', 'Weak', 'Improving', 'Strong'] as const).map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setStatusFilter(status)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                statusFilter === status ? 'bg-white text-[#0F172A] shadow-xs' : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              {status}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2.5">
          <select
            value={examFilter}
            onChange={(e) => setExamFilter(e.target.value as 'All' | ExamType)}
            aria-label="Filter by exam"
            className="h-9 px-3 text-xs font-medium bg-white border border-[#CBD5E1] rounded-lg text-[#0F172A]"
          >
            <option value="All">All exams</option>
            <option value="JEE">JEE</option>
            <option value="NEET">NEET</option>
            <option value="UPSC">UPSC</option>
          </select>
          <select
            value={subjectFilter}
            onChange={(e) => setSubjectFilter(e.target.value as 'All' | Subject)}
            aria-label="Filter by subject"
            className="h-9 px-3 text-xs font-medium bg-white border border-[#CBD5E1] rounded-lg text-[#0F172A]"
          >
            <option value="All">All subjects</option>
            {subjects.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Accuracy Bar Chart */}
      {chartData.length > 0 && (
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-3">
          <div>
            <h2 className="text-base font-semibold text-[#0F172A]">Accuracy by chapter</h2>
            <p className="text-xs text-[#64748B]">Lowest-scoring chapters shown first against the 60% mastery floor</p>
          </div>
          <div className="w-full" style={{ height: Math.max(200, chartData.length * 36) }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} layout="vertical" margin={{ top: 4, right: 20, left: 10, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                <XAxis
                  type="number"
                  domain={[0, 100]}
                  unit="%"
                  tick={{ fill: '#64748B', fontSize: 11 }}
                  axisLine={{ stroke: '#E2E8F0' }}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={175}
                  tick={{ fill: '#334155', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  formatter={(value: unknown) => [`${value}%`, 'Accuracy']}
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    border: '1px solid #E2E8F0',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                />
                <ReferenceLine x={60} stroke="#FCA5A5" strokeDasharray="4 4" />
                <Bar dataKey="accuracy" radius={[0, 4, 4, 0]} maxBarSize={20}>
                  {chartData.map((entry, idx) => (
                    <Cell
                      key={idx}
                      fill={
                        entry.status === 'Weak'
                          ? '#B91C1C'
                          : entry.status === 'Improving'
                          ? '#B45309'
                          : '#15803D'
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Detailed Topic Table */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[#E2E8F0] text-left text-xs font-medium text-[#64748B] bg-[#F8FAFC]">
                <th className="px-5 py-3">Topic</th>
                <th className="px-4 py-3">Exam / Subject</th>
                <th className="px-4 py-3 text-right">Attempts</th>
                <th className="px-4 py-3 text-right">Avg time</th>
                <th className="px-4 py-3 text-right">Accuracy</th>
                <th className="px-4 py-3 text-right">Status</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9]">
              {filtered.map((item) => {
                const scheduled = scheduledKeys.has(item.key);
                return (
                  <tr key={item.key} className="hover:bg-[#F8FAFC] transition-colors">
                    <td className="px-5 py-3.5 font-medium text-[#0F172A]">{item.topic}</td>
                    <td className="px-4 py-3.5 text-xs text-[#64748B]">
                      {item.exam} · {item.subject}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono text-[#334155] tabular-nums">
                      {item.correct}/{item.total}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono text-[#475569] tabular-nums">
                      {item.avgTimeSeconds}s
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono font-semibold text-[#0F172A] tabular-nums">
                      {item.accuracy}%
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      {item.status === 'Weak' && (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-[#B91C1C]">
                          <AlertCircle className="w-3.5 h-3.5" />
                          Weak
                        </span>
                      )}
                      {item.status === 'Improving' && (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-[#B45309]">
                          <Minus className="w-3.5 h-3.5" />
                          Improving
                        </span>
                      )}
                      {item.status === 'Strong' && (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-[#15803D]">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Strong
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => onPracticeTopic(item.exam, item.subject, item.topic)}
                          className="text-xs font-semibold text-[#1D4ED8] hover:text-[#1E40AF]"
                        >
                          Drill topic
                        </button>
                        <button
                          type="button"
                          disabled={scheduled}
                          onClick={async () => {
                            await onScheduleRevision(item);
                            setScheduledKeys((prev) => new Set(prev).add(item.key));
                          }}
                          className="inline-flex items-center gap-1 text-xs font-medium text-[#475569] hover:text-[#0F172A] disabled:text-[#15803D]"
                        >
                          <CalendarPlus className="w-3.5 h-3.5" />
                          {scheduled ? 'Scheduled' : 'Revise'}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-5 py-8 text-center text-xs text-[#64748B]">
                    No topics match the selected filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
