import { useMemo, useState } from 'react';
import { CheckCircle2, Compass, RotateCcw, Target, XCircle } from 'lucide-react';

type DrillDeckId = 'india-map' | 'world-map' | 'neet-nephron' | 'jee-rlc';

interface HotSpot {
  id: string;
  label: string;
  category: string;
  x: number;
  y: number;
  clue: string;
  fact: string;
}

const DECKS: Record<
  DrillDeckId,
  {
    title: string;
    exam: string;
    subtitle: string;
    bgColor: string;
    spots: HotSpot[];
  }
> = {
  'india-map': {
    title: 'India Strategic Map',
    exam: 'UPSC',
    subtitle: 'Click passes, biosphere reserves, wetlands, mineral belts, and island channels.',
    bgColor: '#EFF6FF',
    spots: [
      { id: 'zojila', label: 'Zoji La Pass', category: 'Pass', x: 32, y: 14, clue: 'Connects Srinagar valley with Kargil and Leh across the Greater Himalayas.', fact: 'All-weather Zoji La Tunnel is under construction to bypass winter snow blockage.' },
      { id: 'hemis', label: 'Hemis NP', category: 'Protected Area', x: 40, y: 11, clue: 'India’s largest National Park (high-altitude trans-Himalaya), famous for Snow Leopards.', fact: 'Located in eastern Ladakh; rain-shadow cold desert habitat.' },
      { id: 'shipkila', label: 'Shipki La', category: 'Pass', x: 37, y: 22, clue: 'Mountain pass in Himachal Pradesh through which the Sutlej River enters India.', fact: 'Historic trade route along the India–Tibet border.' },
      { id: 'desertnp', label: 'Desert National Park', category: 'Protected Area', x: 20, y: 39, clue: 'Arid Thar grassland stronghold of the Critically Endangered Great Indian Bustard.', fact: 'Spans Jaisalmer and Barmer districts of Rajasthan.' },
      { id: 'gir', label: 'Gir NP', category: 'Protected Area', x: 18, y: 54, clue: 'Only natural wild habitat of the Asiatic Lion in the world.', fact: 'Located on the Kathiawar peninsula of Gujarat.' },
      { id: 'nathula', label: 'Nathu La', category: 'Pass', x: 69, y: 33, clue: 'Strategic Indo-China border pass in Sikkim connecting Gangtok to Chumbi Valley.', fact: 'Reopened for border trade in 2006; sits on the ancient Silk Route spur.' },
      { id: 'kaziranga', label: 'Kaziranga NP', category: 'Protected Area', x: 82, y: 36, clue: 'Brahmaputra floodplain UNESCO site holding 2/3rds of the world’s Greater One-Horned Rhinos.', fact: 'In Assam; also part of the Big Five with tiger, swamp deer, buffalo, elephant.' },
      { id: 'loktak', label: 'Loktak / Keibul Lamjao', category: 'Wetland', x: 86, y: 45, clue: 'Montreux Record lake with floating phumdis; hosts the world’s only floating National Park.', fact: 'Habitat of the brow-antlered Sangai (dancing) deer in Manipur.' },
      { id: 'sundarbans', label: 'Sundarbans', category: 'Biosphere', x: 69, y: 52, clue: 'Largest halophytic mangrove delta on Earth, shared by India and Bangladesh.', fact: 'UNESCO World Heritage + Ramsar site; Royal Bengal Tiger.' },
      { id: 'jaduguda', label: 'Jaduguda', category: 'Mineral', x: 61, y: 51, clue: 'India’s oldest operating uranium mine, situated in the Singhbhum belt.', fact: 'Located in Jharkhand; supplies fuel for PHWR nuclear reactors.' },
      { id: 'chilika', label: 'Chilika Lake', category: 'Wetland', x: 61, y: 60, clue: 'Asia’s largest brackish-water lagoon; famously REMOVED from the Montreux Record after recovery.', fact: 'Odisha coast; Irrawaddy dolphin habitat.' },
      { id: 'kgd6', label: 'KG-D6 Basin', category: 'Energy', x: 54, y: 70, clue: 'Major offshore natural gas field off the Andhra Pradesh delta.', fact: 'Krishna-Godavari basin; key deepwater domestic gas hub.' },
      { id: 'silent', label: 'Silent Valley NP', category: 'Protected Area', x: 35, y: 83, clue: 'Pristine Nilgiri evergreen forest famed for the Lion-tailed Macaque.', fact: 'Kerala Western Ghats hotspot; saved by the 1970s grassroots movement.' },
      { id: 'palghat', label: 'Palghat Gap', category: 'Pass', x: 38, y: 86, clue: 'Major low break between the Nilgiri Hills and Anaimalai Hills linking Kerala & Tamil Nadu.', fact: 'Allows SW monsoon moisture to spill eastward into Coimbatore.' },
      { id: '10deg', label: '10° Channel', category: 'Strait', x: 84, y: 84, clue: 'Maritime channel separating Little Andaman from Car Nicobar.', fact: 'About 150 km wide in the Bay of Bengal.' },
    ],
  },
  'world-map': {
    title: 'World Chokepoints & Seas',
    exam: 'UPSC',
    subtitle: 'Locate strategic straits, canals, rift lakes, deserts, and bordering seas.',
    bgColor: '#F0F9FF',
    spots: [
      { id: 'panama', label: 'Panama Canal', category: 'Canal', x: 24, y: 52, clue: 'Uses a lock system lifting ships to freshwater Gatun Lake to link Atlantic & Pacific.', fact: 'Major drought vulnerability directly affects global container transit.' },
      { id: 'atacama', label: 'Atacama Desert', category: 'Desert', x: 28, y: 72, clue: 'Driest non-polar desert, formed by the cold Humboldt Current & Andes rain shadow.', fact: 'Part of the South American Lithium Triangle (with Bolivia & Argentina).' },
      { id: 'gibraltar', label: 'Strait of Gibraltar', category: 'Strait', x: 46, y: 37, clue: 'Separates Spain and Morocco; connects the Atlantic Ocean to the Mediterranean Sea.', fact: 'Controls all western naval entry into the Mediterranean.' },
      { id: 'bosporus', label: 'Bosporus Strait', category: 'Strait', x: 56, y: 33, clue: 'Narrow Turkish waterway linking the Black Sea to the Sea of Marmara.', fact: 'Governed by the Montreux Convention (1936).' },
      { id: 'suez', label: 'Suez Canal', category: 'Canal', x: 58, y: 42, clue: 'Sea-level lock-free canal linking the Mediterranean directly to the Red Sea.', fact: 'Carries ~12% of global trade.' },
      { id: 'redsea', label: 'Bab-el-Mandeb', category: 'Strait', x: 61, y: 50, clue: '“Gate of Tears” linking the Red Sea with the Gulf of Aden (Djibouti–Yemen).', fact: 'Rerouting around Cape of Good Hope adds ~10–14 days.' },
      { id: 'victoria', label: 'Lake Victoria', category: 'Lake', x: 58, y: 63, clue: 'Africa’s largest lake — NOT inside the East African Rift Valley (sits between its two arms).', fact: 'Shared by Kenya, Tanzania, and Uganda; source of White Nile.' },
      { id: 'caspian', label: 'Caspian Sea', category: 'Sea', x: 64, y: 33, clue: 'World’s largest enclosed inland water body; bordered by 5 countries (incl. Kazakhstan & Iran).', fact: 'Uzbekistan does NOT touch the Caspian Sea.' },
      { id: 'hormuz', label: 'Strait of Hormuz', category: 'Strait', x: 65, y: 44, clue: 'World’s most vital oil chokepoint linking the Persian Gulf to the Gulf of Oman.', fact: '~20% of global liquid petroleum passes here.' },
      { id: 'malacca', label: 'Strait of Malacca', category: 'Strait', x: 78, y: 58, clue: 'Primary sea lane connecting the Andaman Sea (Indian Ocean) to the South China Sea.', fact: 'Flanked by Malaysia, Singapore, and Indonesia (Sumatra).' },
      { id: 'bering', label: 'Bering Strait', category: 'Strait', x: 93, y: 18, clue: 'Narrow strait separating Russia (Asia) and Alaska (North America) near the IDL.', fact: 'Connects the Arctic Ocean (Chukchi Sea) and Pacific (Bering Sea).' },
    ],
  },
  'neet-nephron': {
    title: 'NEET Nephron Function Drill',
    exam: 'NEET',
    subtitle: 'Click the exact nephron region matching each physiological function or NCERT trap.',
    bgColor: '#F0FDF4',
    spots: [
      { id: 'glom', label: 'Glomerulus & Bowman’s Capsule', category: 'Filtration', x: 18, y: 28, clue: 'Non-selective ultrafiltration occurs across 3 layers driven by net hydrostatic pressure (~10–20 mmHg).', fact: 'GFR averages ~125 mL/min (~180 L/day); nearly 99% is reabsorbed later.' },
      { id: 'pct', label: 'PCT (Proximal Tubule)', category: 'Reabsorption', x: 35, y: 30, clue: 'Lined by simple cuboidal brush-border epithelium; reabsorbs ~70–80% of electrolytes & water + 100% glucose.', fact: 'Also secretes H⁺, K⁺, and NH₃ to maintain pH.' },
      { id: 'dloh', label: 'Descending Limb (Loop of Henle)', category: 'Concentration', x: 46, y: 66, clue: 'Permeable to WATER but almost IMPERMEABLE to electrolytes — concentrates filtrate as it descends.', fact: 'Osmolarity rises from ~300 to ~1200 mOsm/L.' },
      { id: 'aloh', label: 'Ascending Limb (Loop of Henle)', category: 'Dilution', x: 60, y: 66, clue: 'Impermeable to WATER, actively/passively transports NaCl OUT — dilutes filtrate.', fact: 'Drives the counter-current multiplier with vasa recta.' },
      { id: 'dct', label: 'DCT (Distal Tubule)', category: 'Regulation', x: 70, y: 30, clue: 'Site of CONDITIONAL reabsorption of Na⁺ and water regulated by Aldosterone and ADH.', fact: 'Maintains Na⁺/K⁺ balance and selective secretion.' },
      { id: 'cd', label: 'Collecting Duct', category: 'Final Urine', x: 84, y: 54, clue: 'Responds to ADH for final water recovery; lets small amounts of UREA pass into medullary interstitium.', fact: 'Produces hypertonic urine up to 4× plasma osmolarity.' },
    ],
  },
  'jee-rlc': {
    title: 'JEE Series RLC Circuit Drill',
    exam: 'JEE',
    subtitle: 'Click the exact element or node matching the AC phasor, resonance, or phase condition.',
    bgColor: '#FFFBEB',
    spots: [
      { id: 'source', label: 'AC Source (V₀ sin ωt)', category: 'Source', x: 16, y: 54, clue: 'Supplies driving angular frequency ω; at resonance, total impedance Z equals R (minimum).', fact: 'Average power P = V_rms · I_rms · cosφ, where cosφ = R / Z.' },
      { id: 'resistor', label: 'Resistor (R)', category: 'In-Phase', x: 35, y: 28, clue: 'Only element dissipating true average power (I²_rms R); voltage and current are strictly IN PHASE (0°).', fact: 'At resonance, V_R = V_source.' },
      { id: 'inductor', label: 'Inductor (L)', category: 'Leads 90°', x: 56, y: 28, clue: 'Voltage LEADS current by π/2; reactance X_L = ωL increases linearly with frequency.', fact: 'Zero average power dissipated in a pure inductor.' },
      { id: 'capacitor', label: 'Capacitor (C)', category: 'Lags 90°', x: 77, y: 28, clue: 'Voltage LAGS current by π/2; reactance X_C = 1/(ωC) dominates at LOW frequencies (capacitive).', fact: 'Can exhibit voltage magnification V_C = Q · V_source > V_source at resonance!' },
      { id: 'meter', label: 'Phase / Resonance Node', category: 'Resonance', x: 56, y: 74, clue: 'Point where ω₀ = 1/√(LC), X_L = X_C, quality factor Q = (1/R)√(L/C), and bandwidth = R/L.', fact: 'Half-power frequencies occur when Z = √2 · R (I = I_max/√2).' },
    ],
  },
};

export function MapDiagramDrillsView() {
  const [deckId, setDeckId] = useState<DrillDeckId>('india-map');
  const [mode, setMode] = useState<'quiz' | 'explore'>('quiz');
  const [targetIdx, setTargetIdx] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [score, setScore] = useState(0);
  const [attempts, setAttempts] = useState(0);
  const [feedback, setFeedback] = useState<{ ok: boolean; spot: HotSpot; clicked: string } | null>(null);

  const deck = DECKS[deckId];
  const currentTarget = deck.spots[targetIdx % deck.spots.length];
  const exploreSpot = useMemo(
    () => deck.spots.find((s) => s.id === selectedId) || deck.spots[0],
    [deck, selectedId],
  );

  const switchDeck = (next: DrillDeckId) => {
    setDeckId(next);
    setTargetIdx(0);
    setScore(0);
    setAttempts(0);
    setFeedback(null);
    setSelectedId(DECKS[next].spots[0].id);
  };

  const handleSpotClick = (spot: HotSpot) => {
    if (mode === 'explore') {
      setSelectedId(spot.id);
      return;
    }
    if (feedback) return;
    const ok = spot.id === currentTarget.id;
    setAttempts((a) => a + 1);
    if (ok) setScore((s) => s + 1);
    setFeedback({ ok, spot: currentTarget, clicked: spot.label });
  };

  const handleNext = () => {
    setFeedback(null);
    setTargetIdx((i) => (i + 1) % deck.spots.length);
  };

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="font-display text-lg font-semibold text-[#0F172A] flex items-center gap-2">
              <Compass className="h-5 w-5 text-[#1D4ED8]" />
              Interactive Diagrams & Map Drills
            </h2>
            <p className="text-sm text-[#64748B]">
              Click pins directly on India/World maps, Nephron segments, and RLC circuits in quiz or explore mode.
            </p>
          </div>
          <div className="inline-flex rounded-lg bg-[#F1F5F9] p-1">
            {(['quiz', 'explore'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => {
                  setMode(m);
                  setFeedback(null);
                }}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold capitalize cursor-pointer ${
                  mode === m ? 'bg-white text-[#0F172A] shadow-xs' : 'text-[#64748B]'
                }`}
              >
                {m} mode
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {(Object.entries(DECKS) as Array<[DrillDeckId, (typeof DECKS)[DrillDeckId]]>).map(([id, d]) => (
            <button
              key={id}
              type="button"
              onClick={() => switchDeck(id)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                deckId === id
                  ? 'border-[#1D4ED8] bg-[#EFF6FF] text-[#1D4ED8]'
                  : 'border-[#E2E8F0] bg-white text-[#475569] hover:bg-[#F8FAFC]'
              }`}
            >
              {d.title} <span className="font-mono opacity-70">({d.exam})</span>
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Interactive Canvas */}
        <section className="lg:col-span-8 rounded-xl border border-[#E2E8F0] bg-white p-4 space-y-3">
          {mode === 'quiz' && (
            <div className="rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] px-4 py-3 flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-2">
                <Target className="h-4 w-4 text-[#1D4ED8] shrink-0 mt-0.5" />
                <p className="text-xs sm:text-sm font-medium text-[#1E3A8A]">
                  <span className="font-semibold">Locate:</span> {currentTarget.clue}
                </p>
              </div>
              <span className="font-mono text-xs font-semibold text-[#1D4ED8] shrink-0">
                {score}/{attempts}
              </span>
            </div>
          )}

          <div
            className="relative w-full aspect-[16/10] rounded-lg border border-[#E2E8F0] overflow-hidden select-none"
            style={{ backgroundColor: deck.bgColor }}
          >
            {/* Schematic Background SVG */}
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="w-full h-full">
              {deckId === 'india-map' && (
                <>
                  <path
                    d="M30,8 L45,10 L50,22 L62,28 L72,30 L85,31 L92,38 L88,49 L80,46 L72,53 L64,62 L52,74 L43,92 L35,88 L28,72 L20,58 L14,50 L22,44 L17,37 L27,27 Z"
                    fill="#DBEAFE"
                    stroke="#60A5FA"
                    strokeWidth="0.6"
                  />
                  <line x1="12" y1="45" x2="90" y2="45" stroke="#93C5FD" strokeDasharray="1.5,1.5" strokeWidth="0.4" />
                  <text x="13" y="43.5" fontSize="2.2" fill="#2563EB">Tropic of Cancer 23.5°N</text>
                  <text x="79" y="88" fontSize="2.2" fill="#2563EB">A&amp;N Islands</text>
                </>
              )}
              {deckId === 'world-map' && (
                <>
                  <path d="M8,16 L34,14 L31,38 L22,46 L14,34 Z" fill="#DBEAFE" stroke="#60A5FA" strokeWidth="0.4" />
                  <path d="M25,52 L37,56 L35,82 L27,86 L23,66 Z" fill="#DBEAFE" stroke="#60A5FA" strokeWidth="0.4" />
                  <path d="M44,18 L66,14 L88,20 L86,44 L68,48 L56,42 L45,35 Z" fill="#DBEAFE" stroke="#60A5FA" strokeWidth="0.4" />
                  <path d="M44,39 L62,42 L64,62 L55,80 L47,76 L41,54 Z" fill="#DBEAFE" stroke="#60A5FA" strokeWidth="0.4" />
                  <path d="M77,67 L90,67 L90,82 L76,82 Z" fill="#DBEAFE" stroke="#60A5FA" strokeWidth="0.4" />
                  <line x1="0" y1="60" x2="100" y2="60" stroke="#93C5FD" strokeDasharray="1.5,1.5" strokeWidth="0.35" />
                  <text x="2" y="58.5" fontSize="2.2" fill="#2563EB">Equator 0°</text>
                </>
              )}
              {deckId === 'neet-nephron' && (
                <>
                  <circle cx="18" cy="28" r="7" fill="#DCFCE7" stroke="#16A34A" strokeWidth="0.8" />
                  <path
                    d="M25,28 L44,28 L46,66 Q53,82 60,66 L62,30 L78,30 L84,30 L84,82"
                    fill="none"
                    stroke="#16A34A"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <text x="41" y="88" fontSize="2.6" fill="#166534">Loop of Henle (Medulla)</text>
                  <text x="10" y="16" fontSize="2.6" fill="#166534">Renal Cortex</text>
                </>
              )}
              {deckId === 'jee-rlc' && (
                <>
                  <rect x="16" y="28" width="68" height="46" fill="none" stroke="#B45309" strokeWidth="0.8" />
                  <circle cx="16" cy="54" r="5" fill="#FEF3C7" stroke="#D97706" strokeWidth="0.8" />
                  <text x="14.2" y="55" fontSize="3.2" fill="#92400E">~</text>
                  <rect x="29" y="24" width="12" height="8" fill="#FEF3C7" stroke="#D97706" strokeWidth="0.7" />
                  <text x="33.5" y="29.5" fontSize="3" fill="#92400E">R</text>
                  <path d="M50,28 Q52,20 54,28 Q56,20 58,28 Q60,20 62,28" fill="none" stroke="#D97706" strokeWidth="0.9" />
                  <text x="54.5" y="19" fontSize="3" fill="#92400E">L</text>
                  <line x1="75" y1="22" x2="75" y2="34" stroke="#D97706" strokeWidth="0.9" />
                  <line x1="79" y1="22" x2="79" y2="34" stroke="#D97706" strokeWidth="0.9" />
                  <text x="75.8" y="19" fontSize="3" fill="#92400E">C</text>
                </>
              )}
            </svg>

            {/* Interactive Hotspots */}
            {deck.spots.map((spot) => {
              const isTargetReveal = feedback && spot.id === currentTarget.id;
              const isExploreActive = mode === 'explore' && exploreSpot.id === spot.id;
              return (
                <button
                  key={spot.id}
                  type="button"
                  onClick={() => handleSpotClick(spot)}
                  style={{ left: `${spot.x}%`, top: `${spot.y}%` }}
                  className={`absolute -translate-x-1/2 -translate-y-1/2 group cursor-pointer transition-transform hover:scale-125 focus:outline-none ${
                    isTargetReveal || isExploreActive ? 'z-20 scale-125' : 'z-10'
                  }`}
                  aria-label={mode === 'explore' ? spot.label : 'Map pin'}
                >
                  <span
                    className={`flex h-4 w-4 sm:h-4.5 sm:w-4.5 items-center justify-center rounded-full border-2 shadow-sm ${
                      isTargetReveal
                        ? 'border-white bg-[#16A34A] ring-4 ring-[#16A34A]/30'
                        : isExploreActive
                        ? 'border-white bg-[#1D4ED8] ring-4 ring-[#1D4ED8]/30'
                        : 'border-white bg-[#0F172A] hover:bg-[#1D4ED8]'
                    }`}
                  />
                  {mode === 'explore' && (
                    <span className="pointer-events-none absolute left-1/2 top-full mt-1 -translate-x-1/2 whitespace-nowrap rounded bg-white/95 px-1.5 py-0.5 text-[10px] font-semibold text-[#0F172A] shadow-sm border border-[#E2E8F0]">
                      {spot.label}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </section>

        {/* Feedback / Info Panel */}
        <section className="lg:col-span-4 rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4">
          {mode === 'explore' ? (
            <div className="space-y-3">
              <span className="inline-block rounded bg-[#EFF6FF] px-2 py-0.5 text-[11px] font-semibold text-[#1D4ED8]">
                {exploreSpot.category}
              </span>
              <h3 className="font-display text-lg font-bold text-[#0F172A]">{exploreSpot.label}</h3>
              <p className="text-sm text-[#334155] leading-relaxed">{exploreSpot.clue}</p>
              <div className="rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] p-3 text-xs text-[#475569]">
                <span className="font-semibold text-[#0F172A]">Exam Fact:</span> {exploreSpot.fact}
              </div>
              <div className="pt-2 border-t border-[#F1F5F9]">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B] mb-2">
                  All Pins ({deck.spots.length})
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {deck.spots.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setSelectedId(s.id)}
                      className={`rounded px-2 py-1 text-[11px] cursor-pointer ${
                        exploreSpot.id === s.id
                          ? 'bg-[#1D4ED8] text-white'
                          : 'bg-[#F1F5F9] text-[#475569] hover:bg-[#E2E8F0]'
                      }`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : feedback ? (
            <div className="space-y-4">
              <div
                className={`rounded-lg border p-4 flex items-start gap-2.5 ${
                  feedback.ok
                    ? 'border-[#BBF7D0] bg-[#F0FDF4] text-[#14532D]'
                    : 'border-[#FECACA] bg-[#FEF2F2] text-[#7F1D1D]'
                }`}
              >
                {feedback.ok ? (
                  <CheckCircle2 className="h-5 w-5 text-[#16A34A] shrink-0 mt-0.5" />
                ) : (
                  <XCircle className="h-5 w-5 text-[#DC2626] shrink-0 mt-0.5" />
                )}
                <div className="text-xs leading-relaxed">
                  <p className="font-semibold">
                    {feedback.ok ? `Spot on! ${feedback.spot.label}` : `You clicked ${feedback.clicked}`}
                  </p>
                  {!feedback.ok && (
                    <p className="mt-1">
                      Correct pin highlighted in green: <strong>{feedback.spot.label}</strong>
                    </p>
                  )}
                </div>
              </div>
              <p className="text-xs text-[#334155] leading-relaxed">{feedback.spot.fact}</p>
              <button
                type="button"
                onClick={handleNext}
                className="w-full rounded-lg bg-[#1D4ED8] py-2 text-xs font-semibold text-white hover:bg-[#1E40AF] cursor-pointer"
              >
                Next Pin →
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
                Pin {targetIdx + 1} of {deck.spots.length}
              </p>
              <h3 className="font-display text-base font-semibold text-[#0F172A]">
                Click the matching dot on the diagram
              </h3>
              <p className="text-xs text-[#475569] leading-relaxed">
                Category hint: <strong className="text-[#0F172A]">{currentTarget.category}</strong>
              </p>
              <button
                type="button"
                onClick={() => {
                  setTargetIdx(0);
                  setScore(0);
                  setAttempts(0);
                }}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#64748B] hover:text-[#0F172A] cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Reset score
              </button>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
