import { useState } from 'react';
import { BookmarkPlus, Check, CheckCircle2, RotateCw, XCircle } from 'lucide-react';
import type { ExamTrack, ExamType, Subject } from '../lib/curriculum';

interface VisualDrillsViewProps {
  examTrack: ExamTrack;
  onSaveAsFlashcard: (input: {
    exam: ExamType;
    subject: Subject;
    topic: string;
    front: string;
    back: string;
  }) => Promise<void>;
}

interface UpscDrillCard {
  id: string;
  subject: 'Polity' | 'History' | 'Environment' | 'Geography' | 'Economy' | 'Science & Tech' | 'Ethics';
  topic: string;
  tag: string;
  prompt: string;
  anchor: string;
  answer: string;
  context: string;
  trap: string;
}

const UPSC_DRILLS: UpscDrillCard[] = [
  {
    id: 'art_14_19_21',
    subject: 'Polity',
    topic: 'Fundamental Rights & Duties',
    tag: 'Article Drill',
    prompt: 'Which Fundamental Rights are available ONLY to Indian citizens (not foreigners)?',
    anchor: 'Constitutional Articles 15, 16, 19, 29, 30',
    answer: 'Articles 15, 16, 19, 29, and 30.',
    context: 'Articles 14, 20, 21, 21A, 22, 23, 24, 25–28 apply to both citizens and foreigners (except enemy aliens).',
    trap: 'Do NOT assume Article 14 (Equality before Law) or Article 21 (Life & Liberty) are citizen-only.',
  },
  {
    id: 'art_32_226',
    subject: 'Polity',
    topic: 'Fundamental Rights & Duties',
    tag: 'Article Drill',
    prompt: 'Key difference between writ jurisdiction of the Supreme Court (Art. 32) vs High Courts (Art. 226)?',
    anchor: 'Art. 32 vs Art. 226',
    answer: 'SC enforces ONLY Fundamental Rights (binding); HC enforces FRs AND legal rights (discretionary).',
    context: 'Hence the writ jurisdiction of a High Court is WIDER in scope, while SC jurisdiction is a Fundamental Right itself.',
    trap: 'Prelims often swaps "wider" to Supreme Court — remember HC covers "any other purpose".',
  },
  {
    id: 'schedule_7_10',
    subject: 'Polity',
    topic: 'Amendments & Schedules',
    tag: 'Schedule Drill',
    prompt: 'What do the 7th, 8th, 9th, and 10th Schedules deal with?',
    anchor: 'Schedules 7–10',
    answer: '7th: Union/State/Concurrent lists · 8th: 22 Languages · 9th: Land reform laws (1st Amend.) · 10th: Anti-defection (52nd Amend.).',
    context: 'IR Coelho (2007) held laws added to 9th Schedule after 24 April 1973 are open to judicial review.',
    trap: 'Anti-defection decisions by Presiding Officer ARE subject to judicial review (Kihoto Hollohan, 1992).',
  },
  {
    id: 'act_1919_1935',
    subject: 'History',
    topic: 'Indian National Movement (1885–1929)',
    tag: 'Timeline Drill',
    prompt: 'Distinguish Dyarchy under the Government of India Acts of 1919 and 1935.',
    anchor: '1919 Act vs 1935 Act',
    answer: '1919 introduced Dyarchy in PROVINCES (bicameralism at Centre); 1935 abolished provincial dyarchy and proposed Dyarchy at the CENTRE.',
    context: '1935 also proposed an All-India Federation (never materialized) and established the Federal Court & RBI framework.',
    trap: '1909 introduced separate electorates for Muslims; 1919 extended them to Sikhs, Indian Christians, Anglo-Indians & Europeans.',
  },
  {
    id: 'gandhian_timeline',
    subject: 'History',
    topic: 'Gandhian Era & Freedom Struggle',
    tag: 'Timeline Drill',
    prompt: 'Order chronologically: Champaran, Kheda, Ahmedabad Mill Strike, Non-Cooperation, Dandi March, Poona Pact.',
    anchor: '1917 → 1932 Sequence',
    answer: 'Champaran (1917) → Ahmedabad Mill Strike (Mar 1918) → Kheda (1918) → NCM (1920–22) → Dandi March (1930) → Poona Pact (Sep 1932).',
    context: 'Mnemonic: C-A-K ("Cake") for Gandhi’s first three regional satyagrahas in India.',
    trap: 'UPSC asks exact sequence of Ahmedabad vs Kheda — Mill Strike came slightly before Kheda.',
  },
  {
    id: 'quit_india_1942',
    subject: 'History',
    topic: 'Gandhian Era & Freedom Struggle',
    tag: 'Timeline Drill',
    prompt: 'Who were the key leaders behind underground radio and parallel governments during Quit India (1942)?',
    anchor: 'August Kranti 1942',
    answer: 'Usha Mehta (Congress Radio), Aruna Asaf Ali (Gowalia Tank flag), Prati Sarkar (Satara — Nana Patil), Tamluk Jatiya Sarkar (Bengal).',
    context: 'Ballia (UP) under Chittu Pandey was the first short-lived parallel government; Satara lasted longest (1943–45).',
    trap: 'Muslim League, Hindu Mahasabha, and CPI did NOT officially support Quit India Movement.',
  },
  {
    id: 'money_bill_110',
    subject: 'Polity',
    topic: 'Parliament & State Legislatures',
    tag: 'Article Drill',
    prompt: 'What special limits apply to Rajya Sabha for a Money Bill (Article 110)?',
    anchor: 'Article 110 Procedure',
    answer: 'Cannot reject or amend; must return within 14 days; NO joint sitting allowed; Speaker’s certification is final.',
    context: 'Prior recommendation of the President is required to introduce a Money Bill only in Lok Sabha.',
    trap: 'Financial Bills Type II (Art. 117(3)) behave like Ordinary Bills and DO allow a joint sitting.',
  },
  {
    id: 'wpa_1972',
    subject: 'Environment',
    topic: 'Environmental Laws (EPA, WPA, EIA)',
    tag: 'Act Drill',
    prompt: 'After the 2022 amendment, how many Schedules are in the Wildlife (Protection) Act, 1972?',
    anchor: 'WPA 1972 (Amended 2022)',
    answer: '4 Schedules (reduced from 6) — Schedule I (highest protection), II (lesser), III (plants), IV (CITES specimens).',
    context: 'The amendment aligned domestic schedules directly with India’s obligations under CITES.',
    trap: 'Separate "vermin" Schedule V was removed; Central Govt notifies vermin directly under Sec. 62.',
  },
  {
    id: 'geo_monsoon_iod',
    subject: 'Geography',
    topic: 'Indian Monsoon & Climatic Regions',
    tag: 'Concept Drill',
    prompt: 'How do Positive Indian Ocean Dipole (IOD) and El Niño interact during the SW Monsoon?',
    anchor: 'IOD vs ENSO Coupling',
    answer: 'Positive IOD warms Western Indian Ocean (near East Africa) and boosts monsoon moisture, partially offsetting El Niño suppression.',
    context: 'A strong Mascarene High and northward shift of the Somali Jet further strengthen cross-equatorial winds into India.',
    trap: 'Do NOT equate Positive IOD with El Niño — Positive IOD generally HELPS Indian monsoon rainfall.',
  },
  {
    id: 'geo_rift_rivers',
    subject: 'Geography',
    topic: 'Drainage Systems & River Basins',
    tag: 'Map Anchor',
    prompt: 'Which major Peninsular rivers flow westward through rift valleys and form estuaries instead of deltas?',
    anchor: 'Vindhya – Satpura – Ajanta',
    answer: 'Narmada (between Vindhya & Satpura) and Tapi (south of Satpura). Damodar flows eastward through a rift valley.',
    context: 'Hard igneous terrain, steep slope, and low sediment load prevent large delta formation on the west coast.',
    trap: 'Prelims often swaps Damodar as west-flowing — remember Damodar drains eastward into the Hooghly.',
  },
  {
    id: 'eco_laf_corridor',
    subject: 'Economy',
    topic: 'Inflation, CPI/WPI & Monetary Policy',
    tag: 'Policy Drill',
    prompt: 'Order RBI’s Liquidity Adjustment Facility (LAF) policy rates from LOWEST to HIGHEST.',
    anchor: 'LAF Interest Corridor',
    answer: 'SDF Rate (Floor, collateral-free) < Repo Rate (Benchmark) < MSF / Bank Rate (Ceiling, penal).',
    context: 'Standing Deposit Facility (SDF) replaced Fixed Reverse Repo as the effective floor of the LAF corridor in 2022.',
    trap: 'SDF requires NO government-security collateral from banks, unlike traditional Reverse Repo.',
  },
  {
    id: 'scitech_orbits',
    subject: 'Science & Tech',
    topic: 'Space Missions, ISRO & Orbits',
    tag: 'Orbit Drill',
    prompt: 'Why is a polar sun-synchronous orbit (SSO) preferred for Earth observation and remote sensing satellites?',
    anchor: 'LEO Sun-Synchronous Orbit',
    answer: 'The satellite passes over any given latitude at the same local solar time daily, keeping shadow angle and lighting constant.',
    context: 'SSO sits in Low Earth Orbit (~600–800 km) at a slight retrograde inclination (~98°).',
    trap: 'Communication/TV satellites use Geostationary Orbit (35,786 km, equatorial), NOT SSO.',
  },
  {
    id: 'ethics_nolan',
    subject: 'Ethics',
    topic: 'Attitude & Foundational Values',
    tag: 'GS IV Anchor',
    prompt: 'Recall all 7 Nolan Committee Principles of Public Life and distinguish Integrity from Honesty.',
    anchor: 'Seven Principles (1995)',
    answer: 'Selflessness, Integrity, Objectivity, Accountability, Openness, Honesty, Leadership.',
    context: 'Honesty is truthfulness in speech/facts; Integrity is consistency between moral values, words, and actions even when unwatched.',
    trap: 'A person can be legally honest yet lack integrity if they selectively ignore ethical duty for personal gain.',
  },
];

interface ReactionCard {
  id: string;
  name: string;
  substrate: string;
  reagents: string;
  product: string;
  mechanismNote: string;
  trap: string;
}

const REACTIONS: ReactionCard[] = [
  {
    id: 'aldol',
    name: 'Aldol Condensation',
    substrate: 'Aldehydes / Ketones WITH α-H (e.g., 2 CH₃CHO)',
    reagents: 'dil. NaOH, then Δ',
    product: 'β-hydroxy aldehyde → α,β-unsaturated aldehyde (CH₃CH=CHCHO)',
    mechanismNote: 'Enolate attacks carbonyl carbon; dehydration gives conjugated enal.',
    trap: 'Fails for HCHO, PhCHO, and (CH₃)₃CCHO because they lack α-hydrogen.',
  },
  {
    id: 'cannizzaro',
    name: 'Cannizzaro Reaction',
    substrate: 'Aldehydes WITHOUT α-H (e.g., HCHO, PhCHO)',
    reagents: 'conc. NaOH (50%), Δ',
    product: 'Disproportionation: RCH₂OH + RCOO⁻Na⁺',
    mechanismNote: 'Hydride transfer from tetrahedral intermediate is the RDS.',
    trap: 'In crossed Cannizzaro with HCHO, HCHO is always oxidized to formate.',
  },
  {
    id: 'reimer',
    name: 'Reimer–Tiemann Reaction',
    substrate: 'Phenol',
    reagents: 'CHCl₃ + aq. NaOH (340 K), then H⁺',
    product: 'Salicylaldehyde (ortho-major due to intramolecular H-bonding)',
    mechanismNote: 'Electrophile is dichlorocarbene (:CCl₂) generated in situ.',
    trap: 'Using CCl₄ instead of CHCl₃ gives Salicylic acid.',
  },
  {
    id: 'kolbe',
    name: 'Kolbe’s Reaction',
    substrate: 'Sodium phenoxide (PhO⁻Na⁺)',
    reagents: 'CO₂ (4–7 atm, 400 K), then H⁺',
    product: 'Salicylic acid (2-hydroxybenzoic acid)',
    mechanismNote: 'CO₂ acts as weak electrophile on highly activated phenoxide ring.',
    trap: 'Confusing Kolbe reaction (phenol → salicylic acid) with Kolbe electrolysis (alkane).',
  },
  {
    id: 'hoffmann',
    name: 'Hoffmann Bromamide Degradation',
    substrate: '1° Amide (RCONH₂)',
    reagents: 'Br₂ + 4 NaOH (aq)',
    product: '1° Amine with ONE LESS carbon (RNH₂)',
    mechanismNote: 'Isocyanate intermediate; migration happens with retention of configuration.',
    trap: 'Carbonyl carbon is lost as Na₂CO₃ — always count carbon atoms!',
  },
  {
    id: 'sandmeyer',
    name: 'Sandmeyer Reaction',
    substrate: 'Arenediazonium salt (ArN₂⁺Cl⁻)',
    reagents: 'Cu₂Cl₂/HCl, Cu₂Br₂/HBr, or CuCN/KCN',
    product: 'Ar–Cl, Ar–Br, or Ar–CN (with N₂ gas evolution)',
    mechanismNote: 'Free-radical substitution catalyzed by Cu(I) salts.',
    trap: 'KI makes Ar–I without Cu(I); HBF₄/Δ (Balz-Schiemann) makes Ar–F.',
  },
  {
    id: 'gabriel',
    name: 'Gabriel Phthalimide Synthesis',
    substrate: 'Phthalimide',
    reagents: '1) alc. KOH  2) R–X (1° alkyl halide)  3) NaOH/H₂O (or N₂H₄)',
    product: 'Pure 1° aliphatic amine (RNH₂)',
    mechanismNote: 'Sₙ2 attack by phthalimide anion on 1° halide avoids over-alkylation.',
    trap: 'Cannot prepare aniline (Ar–NH₂) because aryl halides resist Sₙ2.',
  },
  {
    id: 'clemmensen',
    name: 'Clemmensen vs Wolff–Kishner',
    substrate: 'Aldehyde / Ketone (C=O)',
    reagents: 'Zn–Hg / conc. HCl (acidic)  OR  NH₂NH₂ / KOH, glycol (basic)',
    product: 'Alkane (–CH₂–)',
    mechanismNote: 'Choose based on acid- or base-sensitive protecting groups.',
    trap: 'Do NOT use Clemmensen if the substrate has an acid-labile –OH or acetal.',
  },
];

interface DiagramSpec {
  id: 'nephron' | 'heart' | 'cell';
  title: string;
  subtitle: string;
  pins: Array<{ id: number; x: number; y: number; answer: string }>;
  options: string[];
  renderSvg: () => React.ReactNode;
}

const DIAGRAMS: DiagramSpec[] = [
  {
    id: 'nephron',
    title: 'Human Nephron',
    subtitle: 'Click each numbered structure and select its matching NCERT label',
    pins: [
      { id: 1, x: 96, y: 86, answer: 'Bowman’s Capsule' },
      { id: 2, x: 215, y: 74, answer: 'Proximal Convoluted Tubule (PCT)' },
      { id: 3, x: 265, y: 206, answer: 'Loop of Henle' },
      { id: 4, x: 345, y: 74, answer: 'Distal Convoluted Tubule (DCT)' },
      { id: 5, x: 425, y: 155, answer: 'Collecting Duct' },
    ],
    options: [
      'Bowman’s Capsule',
      'Proximal Convoluted Tubule (PCT)',
      'Loop of Henle',
      'Distal Convoluted Tubule (DCT)',
      'Collecting Duct',
    ],
    renderSvg: () => (
      <>
        <path d="M96 50 C52 50, 52 122, 96 122 C112 122, 122 108, 122 86 C122 64, 112 50, 96 50 Z" fill="#EFF6FF" stroke="#1D4ED8" strokeWidth="3" />
        <circle cx="96" cy="86" r="18" fill="#FECACA" stroke="#B91C1C" strokeWidth="2" />
        <path d="M122 86 C155 86, 165 55, 195 60 C220 65, 225 96, 240 100 L240 205 C240 238, 290 238, 290 205 L290 95 C295 65, 330 55, 355 72 C378 88, 395 86, 425 86" fill="none" stroke="#334155" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
        <line x1="425" y1="45" x2="425" y2="235" stroke="#0F766E" strokeWidth="9" strokeLinecap="round" />
      </>
    ),
  },
  {
    id: 'heart',
    title: 'Human Heart (Chambers & Valves)',
    subtitle: 'Identify the four chambers and primary great vessel exit',
    pins: [
      { id: 1, x: 168, y: 92, answer: 'Right Atrium' },
      { id: 2, x: 185, y: 175, answer: 'Right Ventricle' },
      { id: 3, x: 305, y: 92, answer: 'Left Atrium' },
      { id: 4, x: 285, y: 180, answer: 'Left Ventricle' },
      { id: 5, x: 245, y: 40, answer: 'Aorta' },
    ],
    options: ['Right Atrium', 'Right Ventricle', 'Left Atrium', 'Left Ventricle', 'Aorta'],
    renderSvg: () => (
      <>
        <path d="M235 66 C235 28, 268 20, 285 42" fill="none" stroke="#B91C1C" strokeWidth="14" strokeLinecap="round" />
        <path d="M135 110 C120 65, 195 55, 235 80 C275 55, 350 65, 335 110 C355 155, 315 225, 240 240 C165 225, 115 155, 135 110 Z" fill="#FEE2E2" stroke="#991B1B" strokeWidth="3" />
        <line x1="235" y1="78" x2="235" y2="238" stroke="#991B1B" strokeWidth="4" />
        <line x1="133" y1="126" x2="337" y2="126" stroke="#991B1B" strokeWidth="3" strokeDasharray="6 4" />
      </>
    ),
  },
  {
    id: 'cell',
    title: 'Eukaryotic Animal Cell',
    subtitle: 'Label core organelles frequently tested in NEET statements',
    pins: [
      { id: 1, x: 240, y: 128, answer: 'Nucleus' },
      { id: 2, x: 145, y: 175, answer: 'Mitochondrion' },
      { id: 3, x: 335, y: 165, answer: 'Golgi Apparatus' },
      { id: 4, x: 145, y: 90, answer: 'Rough Endoplasmic Reticulum' },
      { id: 5, x: 360, y: 92, answer: 'Lysosome' },
    ],
    options: ['Nucleus', 'Mitochondrion', 'Golgi Apparatus', 'Rough Endoplasmic Reticulum', 'Lysosome'],
    renderSvg: () => (
      <>
        <ellipse cx="240" cy="130" rx="185" ry="105" fill="#F8FAFC" stroke="#1D4ED8" strokeWidth="4" />
        <circle cx="240" cy="128" r="38" fill="#DBEAFE" stroke="#1E40AF" strokeWidth="3" />
        <circle cx="240" cy="128" r="12" fill="#1E3A8A" />
        <ellipse cx="145" cy="175" rx="28" ry="14" fill="#FEF3C7" stroke="#B45309" strokeWidth="2.5" />
        <path d="M122 175 Q145 165 168 175" fill="none" stroke="#B45309" strokeWidth="2" />
        <path d="M312 150 Q335 142 358 150 M310 165 Q335 157 360 165 M316 180 Q335 172 354 180" fill="none" stroke="#0F766E" strokeWidth="5" strokeLinecap="round" />
        <path d="M115 80 Q145 70 175 84 Q145 96 115 102" fill="none" stroke="#64748B" strokeWidth="4" strokeLinecap="round" />
        <circle cx="360" cy="92" r="16" fill="#FEE2E2" stroke="#B91C1C" strokeWidth="2.5" />
      </>
    ),
  },
];

export function VisualDrillsView({ examTrack, onSaveAsFlashcard }: VisualDrillsViewProps) {
  const [tab, setTab] = useState<'organic' | 'biology' | 'upsc'>(
    examTrack === 'UPSC' ? 'upsc' : examTrack === 'NEET' ? 'biology' : 'organic'
  );

  // UPSC Articles & Timelines state
  const [upscIdx, setUpscIdx] = useState(0);
  const [upscFlipped, setUpscFlipped] = useState(false);
  const activeUpsc = UPSC_DRILLS[upscIdx % UPSC_DRILLS.length];

  // Organic reaction state
  const [idx, setIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [savedIds, setSavedIds] = useState<Record<string, boolean>>({});
  const activeReaction = REACTIONS[idx % REACTIONS.length];

  // Biology diagram state
  const [diagramId, setDiagramId] = useState<'nephron' | 'heart' | 'cell'>('nephron');
  const [selections, setSelections] = useState<Record<number, string>>({});
  const [checked, setChecked] = useState(false);
  const diagram = DIAGRAMS.find((d) => d.id === diagramId)!;

  const correctCount = diagram.pins.filter((p) => selections[p.id] === p.answer).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-1 p-1 bg-[#F1F5F9] rounded-lg w-fit">
        {([
          ['organic', 'Organic Reactions'],
          ['biology', 'Biology Diagrams'],
          ['upsc', 'UPSC Core Drills'],
        ] as const).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`px-4 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
              tab === key ? 'bg-white text-[#0F172A] shadow-xs' : 'text-[#475569] hover:text-[#0F172A]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'organic' ? (
        <div className="space-y-4">
          <div className="bg-white border border-[#E2E8F0] rounded-xl p-6 space-y-5">
            <div className="flex items-center justify-between text-xs text-[#64748B]">
              <span>Named Reaction {idx + 1} / {REACTIONS.length}</span>
              <span className="font-mono text-[#0F766E] font-medium">Chemistry · Organic</span>
            </div>

            <div className="py-4 space-y-3 text-center">
              <h2 className="text-xl font-bold text-[#0F172A]">{activeReaction.name}</h2>
              <p className="text-sm text-[#475569]">
                <span className="font-semibold text-[#0F172A]">Substrate:</span> {activeReaction.substrate}
              </p>
              <p className="font-mono text-sm font-semibold text-[#1D4ED8] bg-[#EFF6FF] inline-block px-4 py-2 rounded-lg">
                {activeReaction.reagents}
              </p>
            </div>

            {flipped ? (
              <div className="border-t border-[#E2E8F0] pt-4 space-y-2.5 text-sm">
                <p className="text-[#0F172A]">
                  <span className="font-semibold text-[#15803D]">Product:</span> {activeReaction.product}
                </p>
                <p className="text-xs text-[#475569]">
                  <span className="font-semibold text-[#0F172A]">Mechanism:</span> {activeReaction.mechanismNote}
                </p>
                <p className="text-xs text-[#B45309] bg-[#FFFBEB] border border-[#FDE68A] rounded-lg px-3 py-2">
                  <span className="font-semibold">Exam trap:</span> {activeReaction.trap}
                </p>
              </div>
            ) : (
              <div className="text-center">
                <button
                  type="button"
                  onClick={() => setFlipped(true)}
                  className="px-5 py-2.5 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg"
                >
                  Reveal product & mechanism
                </button>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[#F1F5F9]">
              <button
                type="button"
                disabled={Boolean(savedIds[activeReaction.id])}
                onClick={async () => {
                  await onSaveAsFlashcard({
                    exam: 'JEE',
                    subject: 'Chemistry',
                    topic: 'Organic Reaction Mechanisms',
                    front: `${activeReaction.name}: ${activeReaction.substrate} + ${activeReaction.reagents} → ?`,
                    back: `Product: ${activeReaction.product}\nTrap: ${activeReaction.trap}`,
                  });
                  setSavedIds((prev) => ({ ...prev, [activeReaction.id]: true }));
                }}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1D4ED8] hover:text-[#1E40AF] disabled:text-[#15803D]"
              >
                {savedIds[activeReaction.id] ? (
                  <><Check className="w-3.5 h-3.5" /> Saved to flashcards</>
                ) : (
                  <><BookmarkPlus className="w-3.5 h-3.5" /> Save to flashcards</>
                )}
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setIdx((i) => (i - 1 + REACTIONS.length) % REACTIONS.length);
                    setFlipped(false);
                  }}
                  className="px-3.5 py-2 text-xs font-medium text-[#334155] border border-[#CBD5E1] hover:bg-[#F8FAFC] rounded-lg"
                >
                  Previous
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIdx((i) => (i + 1) % REACTIONS.length);
                    setFlipped(false);
                  }}
                  className="px-3.5 py-2 text-xs font-semibold text-white bg-[#0F172A] hover:bg-[#1E293B] rounded-lg"
                >
                  Next reaction
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            {DIAGRAMS.map((d) => (
              <button
                key={d.id}
                type="button"
                onClick={() => {
                  setDiagramId(d.id);
                  setSelections({});
                  setChecked(false);
                }}
                className={`px-3.5 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                  diagramId === d.id
                    ? 'bg-[#1D4ED8] text-white border-[#1D4ED8]'
                    : 'bg-white text-[#334155] border-[#E2E8F0] hover:bg-[#F8FAFC]'
                }`}
              >
                {d.title}
              </button>
            ))}
          </div>

          <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-7 space-y-2">
              <h2 className="text-base font-semibold text-[#0F172A]">{diagram.title}</h2>
              <p className="text-xs text-[#64748B]">{diagram.subtitle}</p>
              <div className="border border-[#E2E8F0] rounded-xl bg-[#F8FAFC] p-3">
                <svg viewBox="0 0 480 265" className="w-full h-auto" role="img" aria-label={diagram.title}>
                  {diagram.renderSvg()}
                  {diagram.pins.map((pin) => {
                    const isRight = checked && selections[pin.id] === pin.answer;
                    const isWrong = checked && selections[pin.id] !== pin.answer;
                    const fill = isRight ? '#15803D' : isWrong ? '#B91C1C' : '#0F172A';
                    return (
                      <g key={pin.id}>
                        <circle cx={pin.x} cy={pin.y} r="13" fill={fill} stroke="#FFFFFF" strokeWidth="2.5" />
                        <text
                          x={pin.x}
                          y={pin.y + 4.5}
                          textAnchor="middle"
                          fontSize="12"
                          fontWeight="700"
                          fill="#FFFFFF"
                          fontFamily="IBM Plex Mono, monospace"
                        >
                          {pin.id}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>
            </div>

            <div className="lg:col-span-5 space-y-3">
              {diagram.pins.map((pin) => {
                const isRight = checked && selections[pin.id] === pin.answer;
                const isWrong = checked && selections[pin.id] !== pin.answer;
                return (
                  <div key={pin.id} className="space-y-1">
                    <label className="flex items-center justify-between text-xs font-semibold text-[#0F172A]">
                      <span>Label #{pin.id}</span>
                      {isRight && <CheckCircle2 className="w-4 h-4 text-[#15803D]" />}
                      {isWrong && <XCircle className="w-4 h-4 text-[#B91C1C]" />}
                    </label>
                    <select
                      value={selections[pin.id] || ''}
                      disabled={checked}
                      onChange={(e) => setSelections((prev) => ({ ...prev, [pin.id]: e.target.value }))}
                      className="w-full h-9 px-3 text-xs bg-white border border-[#CBD5E1] rounded-lg text-[#0F172A]"
                    >
                      <option value="">Select structure...</option>
                      {diagram.options.map((opt) => (
                        <option key={opt} value={opt}>{opt}</option>
                      ))}
                    </select>
                    {isWrong && (
                      <p className="text-[11px] text-[#B91C1C]">Correct: {pin.answer}</p>
                    )}
                  </div>
                );
              })}

              <div className="pt-3 flex items-center justify-between gap-2">
                {!checked ? (
                  <button
                    type="button"
                    onClick={() => setChecked(true)}
                    className="w-full py-2.5 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg"
                  >
                    Check labels
                  </button>
                ) : (
                  <>
                    <span className="font-mono text-sm font-semibold text-[#0F172A] tabular-nums">
                      Score: {correctCount}/{diagram.pins.length}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setSelections({});
                        setChecked(false);
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#0F172A] bg-[#F1F5F9] hover:bg-[#E2E8F0] rounded-lg"
                    >
                      <RotateCw className="w-3.5 h-3.5" />
                      Retry
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'upsc' && (
        <div className="space-y-4">
          <div className="bg-white border border-[#E2E8F0] rounded-xl p-6 space-y-5">
            <div className="flex items-center justify-between text-xs text-[#64748B]">
              <span>{activeUpsc.tag} {upscIdx + 1} / {UPSC_DRILLS.length}</span>
              <span className="font-mono text-[#1E40AF] font-medium">UPSC · {activeUpsc.subject}</span>
            </div>

            <div className="py-4 space-y-3 text-center">
              <p className="font-mono text-xs font-semibold text-[#1D4ED8] bg-[#EFF6FF] inline-block px-3.5 py-1.5 rounded-lg">
                {activeUpsc.anchor}
              </p>
              <h2 className="text-lg sm:text-xl font-bold text-[#0F172A] max-w-2xl mx-auto leading-snug">
                {activeUpsc.prompt}
              </h2>
            </div>

            {upscFlipped ? (
              <div className="border-t border-[#E2E8F0] pt-4 space-y-2.5 text-sm">
                <p className="text-[#0F172A]">
                  <span className="font-semibold text-[#15803D]">Recall:</span> {activeUpsc.answer}
                </p>
                <p className="text-xs text-[#475569]">
                  <span className="font-semibold text-[#0F172A]">Key context:</span> {activeUpsc.context}
                </p>
                <p className="text-xs text-[#B45309] bg-[#FFFBEB] border border-[#FDE68A] rounded-lg px-3 py-2">
                  <span className="font-semibold">Prelims trap:</span> {activeUpsc.trap}
                </p>
              </div>
            ) : (
              <div className="text-center">
                <button
                  type="button"
                  onClick={() => setUpscFlipped(true)}
                  className="px-5 py-2.5 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg"
                >
                  Reveal Articles / timeline & trap
                </button>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[#F1F5F9]">
              <button
                type="button"
                disabled={Boolean(savedIds[activeUpsc.id])}
                onClick={async () => {
                  await onSaveAsFlashcard({
                    exam: 'UPSC',
                    subject: activeUpsc.subject,
                    topic: activeUpsc.topic,
                    front: `${activeUpsc.anchor}: ${activeUpsc.prompt}`,
                    back: `${activeUpsc.answer}\n\nTrap: ${activeUpsc.trap}`,
                  });
                  setSavedIds((prev) => ({ ...prev, [activeUpsc.id]: true }));
                }}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1D4ED8] hover:text-[#1E40AF] disabled:text-[#15803D]"
              >
                {savedIds[activeUpsc.id] ? (
                  <><Check className="w-3.5 h-3.5" /> Saved to flashcards</>
                ) : (
                  <><BookmarkPlus className="w-3.5 h-3.5" /> Save to flashcards</>
                )}
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setUpscIdx((i) => (i - 1 + UPSC_DRILLS.length) % UPSC_DRILLS.length);
                    setUpscFlipped(false);
                  }}
                  className="px-3.5 py-2 text-xs font-medium text-[#334155] border border-[#CBD5E1] hover:bg-[#F8FAFC] rounded-lg"
                >
                  Previous
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setUpscIdx((i) => (i + 1) % UPSC_DRILLS.length);
                    setUpscFlipped(false);
                  }}
                  className="px-3.5 py-2 text-xs font-semibold text-white bg-[#0F172A] hover:bg-[#1E293B] rounded-lg"
                >
                  Next card
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
