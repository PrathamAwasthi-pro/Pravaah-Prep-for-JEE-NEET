import { useMemo, useState } from 'react';
import { Award, Building2, Info } from 'lucide-react';
import { getDefaultExamForTrack, type ExamTrack, type ExamType } from '../lib/curriculum';
import type { MockResult } from '../lib/types';

interface CollegePredictorViewProps {
  examTrack: ExamTrack;
  mockResults: MockResult[];
}

type Category = 'General' | 'EWS' | 'OBC-NCL' | 'SC' | 'ST';

interface CollegeEntry {
  name: string;
  location: string;
  branchOrProgram: string;
  tier: 'Premier' | 'Top' | 'Strong';
  generalClosingRank: number;
  homeStateBonus?: number;
}

const JEE_COLLEGES: CollegeEntry[] = [
  { name: 'NIT Trichy', location: 'Tamil Nadu', branchOrProgram: 'Computer Science', tier: 'Premier', generalClosingRank: 1150, homeStateBonus: 2.2 },
  { name: 'NIT Surathkal', location: 'Karnataka', branchOrProgram: 'Computer Science', tier: 'Premier', generalClosingRank: 1700, homeStateBonus: 2.0 },
  { name: 'NIT Warangal', location: 'Telangana', branchOrProgram: 'Computer Science', tier: 'Premier', generalClosingRank: 2200, homeStateBonus: 1.9 },
  { name: 'MNNIT Allahabad', location: 'Uttar Pradesh', branchOrProgram: 'Computer Science', tier: 'Top', generalClosingRank: 4400, homeStateBonus: 1.6 },
  { name: 'IIIT Allahabad', location: 'Uttar Pradesh', branchOrProgram: 'IT / Business Informatics', tier: 'Top', generalClosingRank: 6000 },
  { name: 'NIT Rourkela', location: 'Odisha', branchOrProgram: 'Electronics & Comm.', tier: 'Top', generalClosingRank: 10500, homeStateBonus: 2.1 },
  { name: 'MNIT Jaipur', location: 'Rajasthan', branchOrProgram: 'Electrical Engineering', tier: 'Top', generalClosingRank: 15500, homeStateBonus: 1.6 },
  { name: 'NIT Calicut', location: 'Kerala', branchOrProgram: 'Mechanical Engineering', tier: 'Top', generalClosingRank: 22000, homeStateBonus: 1.9 },
  { name: 'VNIT Nagpur', location: 'Maharashtra', branchOrProgram: 'Electrical / Mechanical', tier: 'Strong', generalClosingRank: 28000, homeStateBonus: 1.7 },
  { name: 'NIT Durgapur', location: 'West Bengal', branchOrProgram: 'Mechanical / Chemical', tier: 'Strong', generalClosingRank: 38000, homeStateBonus: 1.8 },
  { name: 'NIT Kurukshetra', location: 'Haryana', branchOrProgram: 'Civil / Production', tier: 'Strong', generalClosingRank: 48000, homeStateBonus: 1.5 },
  { name: 'IIIT Kota / Una', location: 'Rajasthan', branchOrProgram: 'ECE / Core CS', tier: 'Strong', generalClosingRank: 60000 },
];

const NEET_COLLEGES: CollegeEntry[] = [
  { name: 'AIIMS New Delhi', location: 'Delhi', branchOrProgram: 'MBBS', tier: 'Premier', generalClosingRank: 55 },
  { name: 'MAMC New Delhi', location: 'Delhi', branchOrProgram: 'MBBS', tier: 'Premier', generalClosingRank: 110, homeStateBonus: 2.8 },
  { name: 'VMMC & Safdarjung', location: 'Delhi', branchOrProgram: 'MBBS', tier: 'Premier', generalClosingRank: 140, homeStateBonus: 2.4 },
  { name: 'JIPMER Puducherry', location: 'Puducherry', branchOrProgram: 'MBBS', tier: 'Premier', generalClosingRank: 280 },
  { name: 'AFMC Pune', location: 'Maharashtra', branchOrProgram: 'MBBS', tier: 'Premier', generalClosingRank: 1200 },
  { name: 'AIIMS Jodhpur', location: 'Rajasthan', branchOrProgram: 'MBBS', tier: 'Premier', generalClosingRank: 460 },
  { name: 'IMS-BHU Varanasi', location: 'Uttar Pradesh', branchOrProgram: 'MBBS', tier: 'Top', generalClosingRank: 1100 },
  { name: 'KGMU Lucknow', location: 'Uttar Pradesh', branchOrProgram: 'MBBS', tier: 'Top', generalClosingRank: 2400, homeStateBonus: 2.5 },
  { name: 'SMS Medical College', location: 'Rajasthan', branchOrProgram: 'MBBS', tier: 'Top', generalClosingRank: 2800, homeStateBonus: 2.4 },
  { name: 'Madras Medical College', location: 'Tamil Nadu', branchOrProgram: 'MBBS', tier: 'Top', generalClosingRank: 3500, homeStateBonus: 3.2 },
  { name: 'Grant Medical College', location: 'Maharashtra', branchOrProgram: 'MBBS', tier: 'Top', generalClosingRank: 4500, homeStateBonus: 3.0 },
  { name: 'State GMC Pool (All India)', location: 'All States', branchOrProgram: 'MBBS (Govt. Seat)', tier: 'Strong', generalClosingRank: 23500, homeStateBonus: 2.2 },
];

const CATEGORY_MULT: Record<Category, number> = {
  General: 1.0,
  EWS: 1.35,
  'OBC-NCL': 1.55,
  SC: 3.6,
  ST: 5.5,
};

interface UpscServiceBand {
  service: string;
  cadreOrGroup: string;
  generalMainsTotalCutoff: number;
  generalClosingRank: number;
}

const UPSC_PRELIMS_CUTOFF: Record<Category, number> = {
  General: 88,
  EWS: 82,
  'OBC-NCL': 85,
  SC: 74,
  ST: 69,
};

const UPSC_SERVICE_BANDS: UpscServiceBand[] = [
  { service: 'IAS — Indian Administrative Service', cadreOrGroup: 'All India Service', generalMainsTotalCutoff: 1015, generalClosingRank: 75 },
  { service: 'IFS — Indian Foreign Service', cadreOrGroup: 'Central Service Group A', generalMainsTotalCutoff: 1005, generalClosingRank: 110 },
  { service: 'IPS — Indian Police Service', cadreOrGroup: 'All India Service', generalMainsTotalCutoff: 985, generalClosingRank: 205 },
  { service: 'IRS (IT) — Income Tax', cadreOrGroup: 'Central Service Group A', generalMainsTotalCutoff: 970, generalClosingRank: 320 },
  { service: 'IRS (C&IT) — Customs & Indirect Taxes', cadreOrGroup: 'Central Service Group A', generalMainsTotalCutoff: 958, generalClosingRank: 460 },
  { service: 'IA&AS — Indian Audit & Accounts', cadreOrGroup: 'Central Service Group A', generalMainsTotalCutoff: 952, generalClosingRank: 540 },
  { service: 'IDeAS / IRMS / Group A Pool', cadreOrGroup: 'Central Service Group A', generalMainsTotalCutoff: 938, generalClosingRank: 780 },
];

const UPSC_CATEGORY_DELTA: Record<Category, number> = {
  General: 0,
  EWS: -32,
  'OBC-NCL': -28,
  SC: -82,
  ST: -92,
};

const STATES = [
  'All India / Other',
  'Delhi',
  'Maharashtra',
  'Uttar Pradesh',
  'Rajasthan',
  'Tamil Nadu',
  'Karnataka',
  'Telangana',
  'Kerala',
  'West Bengal',
  'Odisha',
  'Haryana',
];

function estimateJeeRank(score: number): { percentile: number; rankLow: number; rankHigh: number } {
  // Reference points (score/300 -> percentile) based on recent JEE Main session trends
  const points: Array<[number, number]> = [
    [300, 100], [280, 99.98], [260, 99.92], [240, 99.8], [220, 99.6], [200, 99.3],
    [180, 98.8], [160, 98.0], [140, 96.8], [120, 94.8], [100, 91.5], [80, 86.0],
    [60, 76.0], [40, 58.0], [20, 35.0], [0, 5.0],
  ];
  let pct = 5;
  for (let i = 0; i < points.length - 1; i++) {
    const [s1, p1] = points[i];
    const [s2, p2] = points[i + 1];
    if (score >= s2 && score <= s1) {
      const ratio = (score - s2) / (s1 - s2);
      pct = p2 + ratio * (p1 - p2);
      break;
    }
  }
  const pool = 1_350_000;
  const midRank = Math.max(1, Math.round(((100 - pct) / 100) * pool));
  return {
    percentile: Number(pct.toFixed(2)),
    rankLow: Math.max(1, Math.round(midRank * 0.85)),
    rankHigh: Math.max(10, Math.round(midRank * 1.18)),
  };
}

function estimateNeetRank(score: number): { percentile: number; rankLow: number; rankHigh: number } {
  // Reference points (score/720 -> approximate AIR) based on recent NEET UG distributions
  const points: Array<[number, number]> = [
    [720, 1], [705, 80], [690, 600], [670, 2600], [650, 7500], [630, 16500],
    [610, 30000], [590, 48000], [560, 82000], [520, 145000], [480, 225000],
    [420, 380000], [350, 580000], [250, 920000], [150, 1380000], [0, 2200000],
  ];
  let midRank = 2200000;
  for (let i = 0; i < points.length - 1; i++) {
    const [s1, r1] = points[i];
    const [s2, r2] = points[i + 1];
    if (score >= s2 && score <= s1) {
      const ratio = (score - s2) / (s1 - s2);
      midRank = Math.round(r2 + ratio * (r1 - r2));
      break;
    }
  }
  const pool = 2_300_000;
  const pct = Math.max(1, Math.min(100, ((pool - midRank) / pool) * 100));
  return {
    percentile: Number(pct.toFixed(2)),
    rankLow: Math.max(1, Math.round(midRank * 0.88)),
    rankHigh: Math.max(15, Math.round(midRank * 1.15)),
  };
}

function estimateUpscRankFromMains(totalScore: number): { percentile: number; rankLow: number; rankHigh: number } {
  const points: Array<[number, number]> = [
    [1120, 1], [1070, 15], [1040, 45], [1010, 95], [985, 200], [960, 400],
    [940, 680], [915, 980], [880, 1500], [820, 2600], [740, 4500], [600, 9000], [0, 14000],
  ];
  let midRank = 14000;
  for (let i = 0; i < points.length - 1; i++) {
    const [s1, r1] = points[i];
    const [s2, r2] = points[i + 1];
    if (totalScore >= s2 && totalScore <= s1) {
      const ratio = (totalScore - s2) / (s1 - s2);
      midRank = Math.round(r2 + ratio * (r1 - r2));
      break;
    }
  }
  const prelimPool = 600_000;
  const pct = Math.max(90, Math.min(99.99, ((prelimPool - midRank) / prelimPool) * 100));
  return {
    percentile: Number(pct.toFixed(2)),
    rankLow: Math.max(1, Math.round(midRank * 0.85)),
    rankHigh: Math.max(5, Math.round(midRank * 1.18)),
  };
}

export function CollegePredictorView({ examTrack, mockResults }: CollegePredictorViewProps) {
  const defaultExam: ExamType = getDefaultExamForTrack(examTrack);
  const [exam, setExam] = useState<ExamType>(defaultExam);
  const [category, setCategory] = useState<Category>('General');
  const [homeState, setHomeState] = useState<string>('All India / Other');

  const maxScore = exam === 'NEET' ? 720 : exam === 'UPSC' ? 200 : 300;
  const latestRelevantMock = useMemo(() => mockResults.find((m) => m.exam === exam) ?? null, [mockResults, exam]);
  const defaultScore = latestRelevantMock && latestRelevantMock.maxScore > 0
    ? Math.round((Math.max(0, latestRelevantMock.score) / latestRelevantMock.maxScore) * maxScore)
    : exam === 'NEET' ? 610 : exam === 'UPSC' ? 98 : 185;

  const [score, setScore] = useState<number>(defaultScore);
  const [upscMainsScore, setUpscMainsScore] = useState<number>(985);

  const handleExamSwitch = (next: ExamType) => {
    setExam(next);
    const nextMax = next === 'NEET' ? 720 : next === 'UPSC' ? 200 : 300;
    const matchMock = mockResults.find((m) => m.exam === next);
    setScore(
      matchMock && matchMock.maxScore > 0
        ? Math.round((Math.max(0, matchMock.score) / matchMock.maxScore) * nextMax)
        : next === 'NEET' ? 610 : next === 'UPSC' ? 98 : 185
    );
  };

  const estimate = useMemo(() => {
    if (exam === 'NEET') return estimateNeetRank(score);
    if (exam === 'UPSC') return estimateUpscRankFromMains(upscMainsScore);
    return estimateJeeRank(score);
  }, [exam, score, upscMainsScore]);

  const prelimsCutoff = UPSC_PRELIMS_CUTOFF[category];
  const prelimsMargin = Number((score - prelimsCutoff).toFixed(1));

  const upscServiceMatches = useMemo(() => {
    return UPSC_SERVICE_BANDS.map((b) => {
      const adjCutoff = b.generalMainsTotalCutoff + UPSC_CATEGORY_DELTA[category];
      const status: 'Safe' | 'Target' | 'Reach' =
        upscMainsScore >= adjCutoff + 12
          ? 'Safe'
          : upscMainsScore >= adjCutoff - 15
          ? 'Target'
          : 'Reach';
      return { ...b, adjCutoff, status };
    });
  }, [category, upscMainsScore]);

  const collegeMatches = useMemo(() => {
    if (exam === 'UPSC') return [];
    const list = exam === 'NEET' ? NEET_COLLEGES : JEE_COLLEGES;
    const midRank = (estimate.rankLow + estimate.rankHigh) / 2;
    return list.map((c) => {
      const stateApplied = homeState !== 'All India / Other' && c.location === homeState && c.homeStateBonus;
      const adjustedCutoff = Math.round(
        c.generalClosingRank * CATEGORY_MULT[category] * (stateApplied ? c.homeStateBonus! : 1)
      );
      const status: 'Safe' | 'Target' | 'Reach' =
        midRank <= adjustedCutoff * 0.85
          ? 'Safe'
          : midRank <= adjustedCutoff * 1.25
          ? 'Target'
          : 'Reach';
      return { ...c, adjustedCutoff, status, stateApplied: Boolean(stateApplied) };
    });
  }, [exam, estimate, category, homeState]);

  return (
    <div className="space-y-6">
      {/* Controls & Readout */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-1 p-1 bg-[#F1F5F9] rounded-lg">
            {(['JEE', 'NEET', 'UPSC'] as const).map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => handleExamSwitch(opt)}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  exam === opt ? 'bg-white text-[#0F172A] shadow-xs' : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                {opt === 'JEE' ? 'JEE Main (300)' : opt === 'NEET' ? 'NEET UG (720)' : 'UPSC CSE'}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as Category)}
              aria-label="Category"
              className="h-9 px-3 text-xs font-medium bg-white border border-[#CBD5E1] rounded-lg text-[#0F172A]"
            >
              {(['General', 'EWS', 'OBC-NCL', 'SC', 'ST'] as const).map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>

            {exam !== 'UPSC' && (
              <select
                value={homeState}
                onChange={(e) => setHomeState(e.target.value)}
                aria-label="Home state"
                className="h-9 px-3 text-xs font-medium bg-white border border-[#CBD5E1] rounded-lg text-[#0F172A]"
              >
                {STATES.map((st) => (
                  <option key={st} value={st}>{st}</option>
                ))}
              </select>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-5 space-y-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label htmlFor="score-slider" className="text-xs font-medium text-[#475569]">
                  {exam === 'UPSC' ? 'Expected Prelims GS Paper I' : `Expected ${exam} score`}
                </label>
                <span className="font-mono text-lg font-semibold text-[#0F172A] tabular-nums">
                  {score} / {maxScore}
                </span>
              </div>
              <input
                id="score-slider"
                type="range"
                min={0}
                max={maxScore}
                step={exam === 'NEET' ? 5 : 1}
                value={score}
                onChange={(e) => setScore(Number(e.target.value))}
                className="w-full accent-[#1D4ED8]"
              />
              {latestRelevantMock && (
                <p className="text-[11px] text-[#64748B]">
                  Pre-filled from your latest {exam} mock ({latestRelevantMock.score}/{latestRelevantMock.maxScore}).
                </p>
              )}
            </div>

            {exam === 'UPSC' && (
              <div className="space-y-2 pt-2 border-t border-[#F1F5F9]">
                <div className="flex items-center justify-between">
                  <label htmlFor="upsc-mains-slider" className="text-xs font-medium text-[#475569]">
                    Target Mains + Interview total
                  </label>
                  <span className="font-mono text-lg font-semibold text-[#0F172A] tabular-nums">
                    {upscMainsScore} / 2025
                  </span>
                </div>
                <input
                  id="upsc-mains-slider"
                  type="range"
                  min={700}
                  max={1150}
                  step={5}
                  value={upscMainsScore}
                  onChange={(e) => setUpscMainsScore(Number(e.target.value))}
                  className="w-full accent-[#1D4ED8]"
                />
              </div>
            )}
          </div>

          {exam === 'UPSC' ? (
            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-[#E2E8F0] border border-[#E2E8F0] rounded-lg bg-[#F8FAFC]">
              <div className="p-4">
                <p className="text-[11px] font-medium text-[#64748B]">Prelims GS status ({category})</p>
                <p className={`font-mono text-xl font-semibold tabular-nums mt-0.5 ${prelimsMargin >= 0 ? 'text-[#15803D]' : 'text-[#B91C1C]'}`}>
                  {prelimsMargin >= 0 ? 'Above cutoff' : 'Below cutoff'}
                </p>
                <p className="text-[11px] text-[#64748B] font-mono mt-0.5 tabular-nums">
                  {prelimsMargin >= 0 ? `+${prelimsMargin}` : prelimsMargin} vs ~{prelimsCutoff}
                </p>
              </div>
              <div className="p-4 sm:col-span-2">
                <p className="text-[11px] font-medium text-[#64748B] flex items-center gap-1">
                  <Award className="w-3.5 h-3.5 text-[#1D4ED8]" />
                  Projected CSE Final Rank band (AIR)
                </p>
                <p className="font-mono text-2xl font-semibold text-[#0F172A] tabular-nums mt-0.5">
                  {estimate.rankLow.toLocaleString('en-IN')} – {estimate.rankHigh.toLocaleString('en-IN')}
                </p>
                <p className="text-[11px] text-[#64748B] mt-0.5">
                  CSAT Paper II requires 33% qualifying (66.6 / 200).
                </p>
              </div>
            </div>
          ) : (
            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-[#E2E8F0] border border-[#E2E8F0] rounded-lg bg-[#F8FAFC]">
              <div className="p-4">
                <p className="text-[11px] font-medium text-[#64748B]">Estimated percentile</p>
                <p className="font-mono text-2xl font-semibold text-[#1D4ED8] tabular-nums mt-0.5">
                  {estimate.percentile}%
                </p>
              </div>
              <div className="p-4 sm:col-span-2">
                <p className="text-[11px] font-medium text-[#64748B] flex items-center gap-1">
                  <Award className="w-3.5 h-3.5 text-[#1D4ED8]" />
                  Projected All-India Rank band (AIR)
                </p>
                <p className="font-mono text-2xl font-semibold text-[#0F172A] tabular-nums mt-0.5">
                  {estimate.rankLow.toLocaleString('en-IN')} – {estimate.rankHigh.toLocaleString('en-IN')}
                </p>
              </div>
            </div>
          )}
        </div>

        <p className="text-[11px] text-[#64748B] flex items-start gap-1.5">
          <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span>
            {exam === 'UPSC'
              ? 'Historical UPSC CSE reference bands only. Actual Prelims cutoffs and final service allocations vary each year by vacancies, paper difficulty, and optional subject scaling.'
              : 'Historical reference bands only. Actual cutoffs vary each year by exam difficulty, total candidates, normalization, and JoSAA / MCC counselling rounds. For JEE Advanced IIT seats, clear the JEE Main qualifying percentile first.'}
          </span>
        </p>
      </div>

      {/* Shortlist Table */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-[#0F172A] flex items-center gap-2">
              <Building2 className="w-4 h-4 text-[#1D4ED8]" />
              {exam === 'JEE'
                ? 'NIT / IIIT shortlist'
                : exam === 'NEET'
                ? 'AIIMS / Government Medical College shortlist'
                : 'UPSC CSE Service Allocation Estimator'}
            </h2>
            <p className="text-xs text-[#64748B]">
              {exam === 'UPSC'
                ? `Adjusted for ${category} category (Mains 1750 + Interview 275 = 2025)`
                : `Adjusted for ${category}${homeState !== 'All India / Other' ? ` + ${homeState} home-state quota` : ''}`}
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          {exam === 'UPSC' ? (
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-left text-xs font-medium text-[#64748B]">
                  <th className="px-5 py-3">Service</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3 text-right">Est. Mains+PT cutoff</th>
                  <th className="px-5 py-3 text-right">Band</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {upscServiceMatches.map((s) => (
                  <tr key={s.service} className="hover:bg-[#F8FAFC]">
                    <td className="px-5 py-3 font-medium text-[#0F172A]">{s.service}</td>
                    <td className="px-4 py-3 text-xs text-[#475569]">{s.cadreOrGroup}</td>
                    <td className="px-4 py-3 text-right font-mono text-xs text-[#334155] tabular-nums">
                      ~{s.adjCutoff} / 2025
                    </td>
                    <td className="px-5 py-3 text-right">
                      <span
                        className={`text-xs font-semibold ${
                          s.status === 'Safe'
                            ? 'text-[#15803D]'
                            : s.status === 'Target'
                            ? 'text-[#B45309]'
                            : 'text-[#B91C1C]'
                        }`}
                      >
                        {s.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-left text-xs font-medium text-[#64748B]">
                  <th className="px-5 py-3">Institute</th>
                  <th className="px-4 py-3">Program</th>
                  <th className="px-4 py-3">State</th>
                  <th className="px-4 py-3 text-right">Est. closing rank</th>
                  <th className="px-5 py-3 text-right">Chance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {collegeMatches.map((c) => (
                  <tr key={c.name} className="hover:bg-[#F8FAFC]">
                    <td className="px-5 py-3 font-medium text-[#0F172A]">
                      {c.name}
                      {c.stateApplied && (
                        <span className="ml-2 text-[11px] font-medium text-[#1D4ED8]">Home state</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-[#475569]">{c.branchOrProgram}</td>
                    <td className="px-4 py-3 text-xs text-[#64748B]">{c.location}</td>
                    <td className="px-4 py-3 text-right font-mono text-xs text-[#334155] tabular-nums">
                      ~{c.adjustedCutoff.toLocaleString('en-IN')}
                    </td>
                    <td className="px-5 py-3 text-right">
                      <span
                        className={`text-xs font-semibold ${
                          c.status === 'Safe'
                            ? 'text-[#15803D]'
                            : c.status === 'Target'
                            ? 'text-[#B45309]'
                            : 'text-[#B91C1C]'
                        }`}
                      >
                        {c.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
