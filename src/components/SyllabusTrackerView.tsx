import { useMemo, useState } from 'react';
import { ArrowRight, NotebookText } from 'lucide-react';
import { ALL_SUBJECTS, getSubjectsForTrack, SUBJECT_COLORS, type ExamTrack, type ExamType, type Subject } from '../lib/curriculum';
import { CHAPTER_WEIGHTAGE_CATALOG } from '../lib/formulaLibrary';
import { makeChapterId } from '../lib/workspaceExtensions';
import type { SyllabusProgressRecord, SyllabusStatus } from '../lib/types';

interface SyllabusTrackerViewProps {
  examTrack: ExamTrack;
  syllabusRecords: SyllabusProgressRecord[];
  onSetStatus: (subject: Subject, topic: string, status: SyllabusStatus) => Promise<void>;
  onPracticeTopic: (exam: ExamType, subject: Subject, topic: string) => void;
  onOpenNotes?: (subject: Subject, topic: string) => void;
}

const WEIGHT_POINTS = { High: 3, Medium: 2, Low: 1 } as const;
const STATUS_SCORE: Record<SyllabusStatus, number> = {
  not_started: 0,
  in_progress: 0.5,
  mastered: 1,
};

export function SyllabusTrackerView({
  examTrack,
  syllabusRecords,
  onSetStatus,
  onPracticeTopic,
  onOpenNotes,
}: SyllabusTrackerViewProps) {
  const [examFilter, setExamFilter] = useState<'All' | ExamType>(
    examTrack === 'Both' ? 'All' : examTrack
  );
  const [subjectFilter, setSubjectFilter] = useState<'All' | Subject>('All');
  const [weightFilter, setWeightFilter] = useState<'All' | 'High' | 'Medium' | 'Low'>('All');
  const [statusFilter, setStatusFilter] = useState<'All' | SyllabusStatus>('All');
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const statusMap = useMemo(() => {
    const map = new Map<string, SyllabusStatus>();
    for (const r of syllabusRecords) {
      map.set(r.id, r.status);
    }
    return map;
  }, [syllabusRecords]);

  const relevantCatalog = useMemo(() => {
    return CHAPTER_WEIGHTAGE_CATALOG.filter((item) => {
      if (examFilter === 'All') return true;
      if (examFilter === 'JEE') return item.exam === 'JEE' || item.exam === 'Both';
      if (examFilter === 'NEET') return item.exam === 'NEET' || item.exam === 'Both';
      return item.exam === 'UPSC';
    });
  }, [examFilter]);

  const subjectFilterOptions = useMemo(
    () => (examFilter === 'All' ? ALL_SUBJECTS : getSubjectsForTrack(examFilter)),
    [examFilter]
  );

  const metrics = useMemo(() => {
    const total = relevantCatalog.length;
    let mastered = 0;
    let inProgress = 0;
    let weightedEarned = 0;
    let weightedTotal = 0;
    let highMastered = 0;
    let highTotal = 0;

    for (const item of relevantCatalog) {
      const id = makeChapterId(item.subject, item.topic);
      const st = statusMap.get(id) ?? 'not_started';
      if (st === 'mastered') mastered += 1;
      else if (st === 'in_progress') inProgress += 1;
      const w = WEIGHT_POINTS[item.weightage];
      weightedTotal += w;
      weightedEarned += w * STATUS_SCORE[st];
      if (item.weightage === 'High') {
        highTotal += 1;
        if (st === 'mastered') highMastered += 1;
      }
    }

    return {
      total,
      mastered,
      inProgress,
      completionPct: total > 0 ? Math.round((mastered / total) * 100) : 0,
      weightedReadinessPct: weightedTotal > 0 ? Math.round((weightedEarned / weightedTotal) * 100) : 0,
      highMastered,
      highTotal,
    };
  }, [relevantCatalog, statusMap]);

  const filtered = useMemo(() => {
    return relevantCatalog.filter((item) => {
      if (subjectFilter !== 'All' && item.subject !== subjectFilter) return false;
      if (weightFilter !== 'All' && item.weightage !== weightFilter) return false;
      const st = statusMap.get(makeChapterId(item.subject, item.topic)) ?? 'not_started';
      if (statusFilter !== 'All' && st !== statusFilter) return false;
      return true;
    });
  }, [relevantCatalog, subjectFilter, weightFilter, statusFilter, statusMap]);

  const handleStatusChange = async (subject: Subject, topic: string, status: SyllabusStatus) => {
    const id = makeChapterId(subject, topic);
    setUpdatingId(id);
    try {
      await onSetStatus(subject, topic, status);
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 border border-[#E2E8F0] bg-white rounded-lg divide-y lg:divide-y-0 lg:divide-x divide-[#E2E8F0]">
        <div className="p-4">
          <p className="text-xs text-[#64748B]">Weighted readiness</p>
          <p className="font-mono text-2xl font-semibold text-[#1D4ED8] mt-1 tabular-nums">
            {metrics.weightedReadinessPct}%
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-[#64748B]">Mastered chapters</p>
          <p className="font-mono text-2xl font-semibold text-[#0F172A] mt-1 tabular-nums">
            {metrics.mastered} / {metrics.total}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-[#64748B]">High-weightage mastered</p>
          <p className="font-mono text-2xl font-semibold text-[#15803D] mt-1 tabular-nums">
            {metrics.highMastered} / {metrics.highTotal}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-[#64748B]">In progress</p>
          <p className="font-mono text-2xl font-semibold text-[#B45309] mt-1 tabular-nums">
            {metrics.inProgress}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <select
          value={examFilter}
          onChange={(e) => {
            const next = e.target.value as 'All' | ExamType;
            setExamFilter(next);
            const allowed = next === 'All' ? ALL_SUBJECTS : getSubjectsForTrack(next);
            if (subjectFilter !== 'All' && !allowed.includes(subjectFilter)) {
              setSubjectFilter('All');
            }
          }}
          className="rounded-md border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-medium text-[#0F172A]"
        >
          <option value="All">All exams (JEE, NEET & UPSC)</option>
          <option value="JEE">JEE only</option>
          <option value="NEET">NEET only</option>
          <option value="UPSC">UPSC only</option>
        </select>

        <select
          value={subjectFilter}
          onChange={(e) => setSubjectFilter(e.target.value as 'All' | Subject)}
          className="rounded-md border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-medium text-[#0F172A]"
        >
          <option value="All">All subjects</option>
          {subjectFilterOptions.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>

        <select
          value={weightFilter}
          onChange={(e) => setWeightFilter(e.target.value as 'All' | 'High' | 'Medium' | 'Low')}
          className="rounded-md border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-medium text-[#0F172A]"
        >
          <option value="All">All weightages</option>
          <option value="High">High weightage</option>
          <option value="Medium">Medium weightage</option>
          <option value="Low">Low weightage</option>
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'All' | SyllabusStatus)}
          className="rounded-md border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-medium text-[#0F172A]"
        >
          <option value="All">All statuses</option>
          <option value="not_started">Not started</option>
          <option value="in_progress">In progress</option>
          <option value="mastered">Mastered</option>
        </select>
      </div>

      <section className="border border-[#E2E8F0] bg-white rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-medium text-[#64748B]">
              <tr>
                <th className="px-5 py-3">Chapter & PYQ focus</th>
                <th className="px-4 py-3">Subject</th>
                <th className="px-4 py-3">Weightage</th>
                <th className="px-4 py-3">Avg Qs</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-5 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {filtered.map((item) => {
                const id = makeChapterId(item.subject, item.topic);
                const status = statusMap.get(id) ?? 'not_started';
                const drillExam: ExamType =
                  item.exam === 'Both' ? (examTrack === 'NEET' ? 'NEET' : 'JEE') : item.exam;

                return (
                  <tr key={id} className="hover:bg-[#F8FAFC]">
                    <td className="px-5 py-3.5 max-w-md">
                      <p className="font-medium text-[#0F172A]">{item.topic}</p>
                      <p className="text-xs text-[#64748B] mt-0.5">{item.pyqFocus}</p>
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#334155]">
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: SUBJECT_COLORS[item.subject] }}
                        />
                        {item.subject}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <span
                        className={`text-xs font-semibold ${
                          item.weightage === 'High'
                            ? 'text-[#B91C1C]'
                            : item.weightage === 'Medium'
                            ? 'text-[#B45309]'
                            : 'text-[#64748B]'
                        }`}
                      >
                        {item.weightage}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap font-mono text-xs text-[#475569] tabular-nums">
                      {item.avgQuestionsPerPaper}
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <select
                        disabled={updatingId === id}
                        value={status}
                        onChange={(e) =>
                          handleStatusChange(item.subject, item.topic, e.target.value as SyllabusStatus)
                        }
                        className={`rounded-md border px-2.5 py-1 text-xs font-medium focus:outline-none ${
                          status === 'mastered'
                            ? 'border-[#BBF7D0] bg-[#F0FDF4] text-[#166534]'
                            : status === 'in_progress'
                            ? 'border-[#FDE68A] bg-[#FFFBEB] text-[#92400E]'
                            : 'border-[#E2E8F0] bg-white text-[#475569]'
                        }`}
                      >
                        <option value="not_started">Not started</option>
                        <option value="in_progress">In progress</option>
                        <option value="mastered">Mastered</option>
                      </select>
                    </td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-3">
                        {onOpenNotes && (
                          <button
                            type="button"
                            onClick={() => onOpenNotes(item.subject, item.topic)}
                            className="inline-flex items-center gap-1 text-xs font-medium text-[#334155] hover:text-[#1D4ED8] hover:underline cursor-pointer"
                          >
                            <NotebookText className="h-3.5 w-3.5" /> Notes
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onPracticeTopic(drillExam, item.subject, item.topic)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-[#1D4ED8] hover:underline cursor-pointer"
                        >
                          Drill <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
