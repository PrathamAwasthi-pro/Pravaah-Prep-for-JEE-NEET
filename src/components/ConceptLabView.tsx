import { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

import type { ExamTrack } from '../lib/curriculum';

type LabId = 'projectile' | 'lens' | 'shm' | 'rc' | 'titration' | 'economy' | 'longitude';

const LAB_TABS: Array<{ id: LabId; label: string; subject: string }> = [
  { id: 'projectile', label: 'Projectile Motion', subject: 'Physics' },
  { id: 'lens', label: 'Thin Lens Rays', subject: 'Physics' },
  { id: 'shm', label: 'SHM & Phase', subject: 'Physics' },
  { id: 'rc', label: 'RC Charging', subject: 'Physics' },
  { id: 'titration', label: 'pH Titration', subject: 'Chemistry' },
  { id: 'economy', label: 'Supply & Demand', subject: 'Economy' },
  { id: 'longitude', label: 'Longitude & IST', subject: 'Geography' },
];

export function ConceptLabView({ examTrack = 'Both' }: { examTrack?: ExamTrack }) {
  const [activeLab, setActiveLab] = useState<LabId>(examTrack === 'UPSC' ? 'economy' : 'projectile');

  // Economy demand-supply shift state
  const [demandShift, setDemandShift] = useState(0); // -30 to +30
  const [supplyShift, setSupplyShift] = useState(0); // -30 to +30
  const [repoRate, setRepoRate] = useState(6.5);

  // Geography longitude / time-zone calculator
  const [longitudeDeg, setLongitudeDeg] = useState(82.5); // IST = 82.5°E
  const [utcHour, setUtcHour] = useState(12);

  // Projectile state
  const [u, setU] = useState(30);
  const [angle, setAngle] = useState(45);
  const [g, setG] = useState(9.8);

  // Thin lens state (u in cm positive magnitude, f in cm positive convex / negative concave)
  const [focalLength, setFocalLength] = useState(15);
  const [objDist, setObjDist] = useState(30);

  // SHM state
  const [amplitude, setAmplitude] = useState(4);
  const [omega, setOmega] = useState(2);
  const [phaseDeg, setPhaseDeg] = useState(0);

  // RC circuit state
  const [resistanceK, setResistanceK] = useState(10); // kOhm
  const [capacitanceU, setCapacitanceU] = useState(100); // uF
  const [supplyV, setSupplyV] = useState(12);

  // Titration state (0.1M HCl volume & concentration)
  const [acidVol, setAcidVol] = useState(25); // mL
  const [acidM, setAcidM] = useState(0.1);
  const [baseM, setBaseM] = useState(0.1);

  const projectile = useMemo(() => {
    const rad = (angle * Math.PI) / 180;
    const ux = u * Math.cos(rad);
    const uy = u * Math.sin(rad);
    const timeOfFlight = (2 * uy) / g;
    const maxHeight = (uy * uy) / (2 * g);
    const range = (u * u * Math.sin(2 * rad)) / g;
    const points = Array.from({ length: 41 }).map((_, i) => {
      const t = (i / 40) * timeOfFlight;
      return {
        x: Number((ux * t).toFixed(1)),
        y: Number(Math.max(0, uy * t - 0.5 * g * t * t).toFixed(2)),
      };
    });
    return { timeOfFlight, maxHeight, range, points };
  }, [u, angle, g]);

  const lens = useMemo(() => {
    const uSigned = -Math.abs(objDist);
    // 1/v - 1/u = 1/f => 1/v = 1/f + 1/u
    const invV = 1 / focalLength + 1 / uSigned;
    const isInfinity = Math.abs(invV) < 0.0005;
    const v = isInfinity ? Infinity : 1 / invV;
    const mag = isInfinity ? Infinity : v / uSigned;
    const nature = isInfinity
      ? 'Formed at infinity'
      : v > 0
      ? `Real, ${mag < 0 ? 'inverted' : 'erect'}`
      : `Virtual, ${mag > 0 ? 'erect' : 'inverted'}`;
    return { v, mag, isInfinity, nature };
  }, [focalLength, objDist]);

  const shmData = useMemo(() => {
    const phi = (phaseDeg * Math.PI) / 180;
    return Array.from({ length: 61 }).map((_, i) => {
      const t = Number(((i / 60) * 6.28).toFixed(2));
      return {
        t,
        x: Number((amplitude * Math.sin(omega * t + phi)).toFixed(2)),
        v: Number(((amplitude * omega * Math.cos(omega * t + phi)) / Math.max(1, omega)).toFixed(2)),
      };
    });
  }, [amplitude, omega, phaseDeg]);

  const rcData = useMemo(() => {
    const tau = (resistanceK * 1000 * capacitanceU) / 1_000_000; // seconds
    const totalT = Math.max(1, tau * 5);
    const points = Array.from({ length: 41 }).map((_, i) => {
      const t = (i / 40) * totalT;
      return {
        t: Number(t.toFixed(2)),
        voltage: Number((supplyV * (1 - Math.exp(-t / tau))).toFixed(2)),
      };
    });
    return { tau, points, vAtTau: supplyV * 0.632 };
  }, [resistanceK, capacitanceU, supplyV]);

  const titration = useMemo(() => {
    const eqVol = (acidVol * acidM) / baseM;
    const maxVol = Math.max(10, Math.round(eqVol * 2));
    const points = Array.from({ length: 61 }).map((_, i) => {
      const vB = (i / 60) * maxVol;
      const molA = acidVol * acidM;
      const molB = vB * baseM;
      const totalV = acidVol + vB;
      let pH = 7;
      if (Math.abs(molA - molB) < 0.0001) {
        pH = 7;
      } else if (molA > molB) {
        const hConc = (molA - molB) / totalV;
        pH = -Math.log10(Math.max(1e-7, hConc));
      } else {
        const ohConc = (molB - molA) / totalV;
        pH = 14 + Math.log10(Math.max(1e-7, ohConc));
      }
      return {
        v: Number(vB.toFixed(1)),
        pH: Number(Math.max(0, Math.min(14, pH)).toFixed(2)),
      };
    });
    return { eqVol, points };
  }, [acidVol, acidM, baseM]);

  const economyData = useMemo(() => {
    const rateEffect = (repoRate - 6.5) * -6;
    const netDemand = demandShift + rateEffect;
    // Demand: P = (100 + netDemand) - Q ; Supply: P = (20 - supplyShift) + Q
    const eqQ = Math.max(0, Math.min(120, (80 + netDemand + supplyShift) / 2));
    const eqP = Math.max(0, (20 - supplyShift) + eqQ);
    const points = Array.from({ length: 13 }).map((_, i) => {
      const q = i * 10;
      return {
        q,
        demand: Number(Math.max(0, 100 + netDemand - q).toFixed(1)),
        supply: Number(Math.max(0, 20 - supplyShift + q).toFixed(1)),
      };
    });
    return { eqQ, eqP, points, rateEffect };
  }, [demandShift, supplyShift, repoRate]);

  const geoTime = useMemo(() => {
    const offsetMins = Math.round(longitudeDeg * 4);
    const absMins = Math.abs(offsetMins);
    const oh = Math.floor(absMins / 60);
    const om = absMins % 60;
    const sign = offsetMins >= 0 ? '+' : '−';
    const localTotalMins = ((utcHour * 60 + offsetMins) % 1440 + 1440) % 1440;
    const lh = Math.floor(localTotalMins / 60);
    const lm = localTotalMins % 60;
    const istMins = ((utcHour * 60 + 330) % 1440 + 1440) % 1440;
    const ih = Math.floor(istMins / 60);
    const im = istMins % 60;
    const hemisphere = longitudeDeg >= 0 ? 'E' : 'W';
    return {
      offsetStr: `UTC${sign}${String(oh).padStart(2, '0')}:${String(om).padStart(2, '0')}`,
      localStr: `${String(lh).padStart(2, '0')}:${String(lm).padStart(2, '0')}`,
      istStr: `${String(ih).padStart(2, '0')}:${String(im).padStart(2, '0')}`,
      diffVsIstMins: offsetMins - 330,
      label: `${Math.abs(longitudeDeg).toFixed(1)}° ${hemisphere}`,
    };
  }, [longitudeDeg, utcHour]);

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-1 p-1 bg-[#F1F5F9] rounded-lg overflow-x-auto w-fit max-w-full">
        {LAB_TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveLab(t.id)}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
              activeLab === t.id
                ? 'bg-white text-[#0F172A] shadow-xs'
                : 'text-[#475569] hover:text-[#0F172A]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {activeLab === 'projectile' && (
        <div className="grid gap-6 lg:grid-cols-[300px_1fr]">
          <div className="border border-[#E2E8F0] bg-white rounded-xl p-5 space-y-5 h-fit">
            <div>
              <h2 className="font-display text-base font-semibold text-[#0F172A]">Projectile Motion</h2>
              <p className="text-xs text-[#64748B] mt-0.5">y = x tanθ − gx² / (2u² cos²θ)</p>
            </div>
            <label className="block space-y-1.5 text-xs">
              <div className="flex justify-between font-medium text-[#334155]">
                <span>Initial speed (u)</span>
                <span className="font-mono tabular-nums">{u} m/s</span>
              </div>
              <input type="range" min={5} max={60} value={u} onChange={(e) => setU(Number(e.target.value))} className="w-full accent-[#1D4ED8]" />
            </label>
            <label className="block space-y-1.5 text-xs">
              <div className="flex justify-between font-medium text-[#334155]">
                <span>Launch angle (θ)</span>
                <span className="font-mono tabular-nums">{angle}°</span>
              </div>
              <input type="range" min={10} max={85} value={angle} onChange={(e) => setAngle(Number(e.target.value))} className="w-full accent-[#1D4ED8]" />
            </label>
            <label className="block space-y-1.5 text-xs">
              <div className="flex justify-between font-medium text-[#334155]">
                <span>Gravity (g)</span>
                <span className="font-mono tabular-nums">{g.toFixed(1)} m/s²</span>
              </div>
              <input type="range" min={1.6} max={15} step={0.2} value={g} onChange={(e) => setG(Number(e.target.value))} className="w-full accent-[#1D4ED8]" />
            </label>

            <div className="grid grid-cols-3 gap-2 border-t border-[#E2E8F0] pt-4 text-center">
              <div>
                <p className="text-[11px] text-[#64748B]">Range</p>
                <p className="font-mono text-sm font-semibold text-[#0F172A] tabular-nums">{projectile.range.toFixed(1)}m</p>
              </div>
              <div>
                <p className="text-[11px] text-[#64748B]">Max H</p>
                <p className="font-mono text-sm font-semibold text-[#0F172A] tabular-nums">{projectile.maxHeight.toFixed(1)}m</p>
              </div>
              <div>
                <p className="text-[11px] text-[#64748B]">Flight</p>
                <p className="font-mono text-sm font-semibold text-[#0F172A] tabular-nums">{projectile.timeOfFlight.toFixed(2)}s</p>
              </div>
            </div>
          </div>

          <div className="border border-[#E2E8F0] bg-white rounded-xl p-5">
            <h3 className="text-sm font-semibold text-[#0F172A] mb-3">Trajectory plot (height vs horizontal distance)</h3>
            <div className="h-[340px]">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={projectile.points} margin={{ top: 10, right: 16, left: -12, bottom: 10 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="x" unit="m" tick={{ fill: '#64748B', fontSize: 11 }} />
                  <YAxis unit="m" tick={{ fill: '#64748B', fontSize: 11 }} />
                  <Tooltip />
                  <Area type="monotone" dataKey="y" stroke="#1D4ED8" fill="#DBEAFE" strokeWidth={2.5} name="Height (m)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {activeLab === 'lens' && (
        <div className="grid gap-6 lg:grid-cols-[300px_1fr]">
          <div className="border border-[#E2E8F0] bg-white rounded-xl p-5 space-y-5 h-fit">
            <div>
              <h2 className="font-display text-base font-semibold text-[#0F172A]">Thin Lens Ray Diagram</h2>
              <p className="text-xs text-[#64748B] mt-0.5">1/v − 1/u = 1/f · m = v/u</p>
            </div>
            <label className="block space-y-1.5 text-xs">
              <div className="flex justify-between font-medium text-[#334155]">
                <span>Focal length (f)</span>
                <span className="font-mono tabular-nums">{focalLength > 0 ? `+${focalLength}` : focalLength} cm</span>
              </div>
              <input
                type="range"
                min={-30}
                max={30}
                step={1}
                value={focalLength}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setFocalLength(val === 0 ? 1 : val);
                }}
                className="w-full accent-[#1D4ED8]"
              />
              <span className="text-[11px] text-[#64748B]">
                {focalLength > 0 ? 'Convex (converging) lens' : 'Concave (diverging) lens'}
              </span>
            </label>
            <label className="block space-y-1.5 text-xs">
              <div className="flex justify-between font-medium text-[#334155]">
                <span>Object distance (|u|)</span>
                <span className="font-mono tabular-nums">{objDist} cm</span>
              </div>
              <input type="range" min={5} max={55} value={objDist} onChange={(e) => setObjDist(Number(e.target.value))} className="w-full accent-[#1D4ED8]" />
            </label>

            <div className="divide-y divide-[#E2E8F0] border-t border-[#E2E8F0] text-xs">
              <div className="flex justify-between py-2">
                <span className="text-[#64748B]">Image distance (v)</span>
                <span className="font-mono font-semibold text-[#0F172A] tabular-nums">
                  {lens.isInfinity ? '∞' : `${lens.v > 0 ? '+' : ''}${lens.v.toFixed(1)} cm`}
                </span>
              </div>
              <div className="flex justify-between py-2">
                <span className="text-[#64748B]">Magnification (m)</span>
                <span className="font-mono font-semibold text-[#0F172A] tabular-nums">
                  {lens.isInfinity ? '∞' : `${lens.mag.toFixed(2)}×`}
                </span>
              </div>
              <div className="flex justify-between py-2">
                <span className="text-[#64748B]">Image nature</span>
                <span className="font-medium text-[#1D4ED8]">{lens.nature}</span>
              </div>
            </div>
          </div>

          <div className="border border-[#E2E8F0] bg-white rounded-xl p-5">
            <h3 className="text-sm font-semibold text-[#0F172A] mb-3">Principal ray diagram (scaled axis)</h3>
            {(() => {
              const cx = 300;
              const cy = 150;
              const scale = 4.2;
              const objX = cx - objDist * scale;
              const objH = 44;
              const objTopY = cy - objH;
              const fRightX = cx + Math.abs(focalLength) * scale;
              const fLeftX = cx - Math.abs(focalLength) * scale;
              const imgX = lens.isInfinity ? cx + 260 : Math.max(20, Math.min(580, cx + lens.v * scale));
              const imgTopY = lens.isInfinity ? cy : Math.max(18, Math.min(282, cy - objH * lens.mag));

              return (
                <svg viewBox="0 0 600 300" className="w-full h-[300px] border border-[#F1F5F9] rounded-lg bg-[#F8FAFC]">
                  {/* Principal axis */}
                  <line x1={0} y1={cy} x2={600} y2={cy} stroke="#94A3B8" strokeDasharray="4 4" />
                  {/* Lens */}
                  <line x1={cx} y1={28} x2={cx} y2={272} stroke="#0F172A" strokeWidth={2.5} />
                  {focalLength > 0 ? (
                    <>
                      <polygon points={`${cx - 6},38 ${cx + 6},38 ${cx},22`} fill="#0F172A" />
                      <polygon points={`${cx - 6},262 ${cx + 6},262 ${cx},278`} fill="#0F172A" />
                    </>
                  ) : (
                    <>
                      <path d={`M ${cx - 8} 26 Q ${cx} 38 ${cx + 8} 26`} fill="none" stroke="#0F172A" strokeWidth={2} />
                      <path d={`M ${cx - 8} 274 Q ${cx} 262 ${cx + 8} 274`} fill="none" stroke="#0F172A" strokeWidth={2} />
                    </>
                  )}
                  {/* Focal points */}
                  <circle cx={fLeftX} cy={cy} r={3.5} fill="#64748B" />
                  <text x={fLeftX} y={cy + 16} textAnchor="middle" fontSize="11" fill="#475569">F</text>
                  <circle cx={fRightX} cy={cy} r={3.5} fill="#64748B" />
                  <text x={fRightX} y={cy + 16} textAnchor="middle" fontSize="11" fill="#475569">F′</text>

                  {/* Object arrow */}
                  <line x1={objX} y1={cy} x2={objX} y2={objTopY} stroke="#1D4ED8" strokeWidth={3} />
                  <polygon points={`${objX - 5},${objTopY + 8} ${objX + 5},${objTopY + 8} ${objX},${objTopY - 2}`} fill="#1D4ED8" />
                  <text x={objX} y={objTopY - 8} textAnchor="middle" fontSize="11" fill="#1D4ED8" fontWeight={600}>Object</text>

                  {/* Ray 1: parallel to axis then through focus */}
                  <line x1={objX} y1={objTopY} x2={cx} y2={objTopY} stroke="#0F766E" strokeWidth={1.6} />
                  {!lens.isInfinity && (
                    <line
                      x1={cx}
                      y1={objTopY}
                      x2={imgX}
                      y2={imgTopY}
                      stroke="#0F766E"
                      strokeWidth={1.6}
                      strokeDasharray={lens.v < 0 ? '4 3' : undefined}
                    />
                  )}
                  {/* Ray 2: straight through optical center */}
                  {!lens.isInfinity && (
                    <line
                      x1={objX}
                      y1={objTopY}
                      x2={imgX}
                      y2={imgTopY}
                      stroke="#B45309"
                      strokeWidth={1.6}
                      strokeDasharray={lens.v < 0 ? '4 3' : undefined}
                    />
                  )}

                  {/* Image arrow */}
                  {!lens.isInfinity && (
                    <>
                      <line
                        x1={imgX}
                        y1={cy}
                        x2={imgX}
                        y2={imgTopY}
                        stroke={lens.v > 0 ? '#15803D' : '#B91C1C'}
                        strokeWidth={3}
                        strokeDasharray={lens.v < 0 ? '4 3' : undefined}
                      />
                      <text
                        x={imgX}
                        y={imgTopY > cy ? imgTopY + 14 : imgTopY - 8}
                        textAnchor="middle"
                        fontSize="11"
                        fill={lens.v > 0 ? '#15803D' : '#B91C1C'}
                        fontWeight={600}
                      >
                        Image
                      </text>
                    </>
                  )}
                </svg>
              );
            })()}
          </div>
        </div>
      )}

      {activeLab === 'shm' && (
        <div className="grid gap-6 lg:grid-cols-[300px_1fr]">
          <div className="border border-[#E2E8F0] bg-white rounded-xl p-5 space-y-5 h-fit">
            <div>
              <h2 className="font-display text-base font-semibold text-[#0F172A]">SHM & Phase Shift</h2>
              <p className="text-xs text-[#64748B] mt-0.5">x(t) = A sin(ωt + φ)</p>
            </div>
            <label className="block space-y-1.5 text-xs">
              <div className="flex justify-between font-medium text-[#334155]">
                <span>Amplitude (A)</span>
                <span className="font-mono tabular-nums">{amplitude} m</span>
              </div>
              <input type="range" min={1} max={10} step={0.5} value={amplitude} onChange={(e) => setAmplitude(Number(e.target.value))} className="w-full accent-[#1D4ED8]" />
            </label>
            <label className="block space-y-1.5 text-xs">
              <div className="flex justify-between font-medium text-[#334155]">
                <span>Angular freq (ω)</span>
                <span className="font-mono tabular-nums">{omega.toFixed(1)} rad/s</span>
              </div>
              <input type="range" min={0.5} max={5} step={0.5} value={omega} onChange={(e) => setOmega(Number(e.target.value))} className="w-full accent-[#1D4ED8]" />
            </label>
            <label className="block space-y-1.5 text-xs">
              <div className="flex justify-between font-medium text-[#334155]">
                <span>Phase (φ)</span>
                <span className="font-mono tabular-nums">{phaseDeg}°</span>
              </div>
              <input type="range" min={0} max={180} step={15} value={phaseDeg} onChange={(e) => setPhaseDeg(Number(e.target.value))} className="w-full accent-[#1D4ED8]" />
            </label>
            <p className="text-xs text-[#475569] border-t border-[#E2E8F0] pt-3">
              Period <span className="font-mono font-semibold">T = {((2 * Math.PI) / omega).toFixed(2)}s</span> ·
              Velocity leads displacement by <span className="font-mono font-semibold">π/2</span>.
            </p>
          </div>
          <div className="border border-[#E2E8F0] bg-white rounded-xl p-5">
            <h3 className="text-sm font-semibold text-[#0F172A] mb-3">Displacement & scaled velocity vs time</h3>
            <div className="h-[340px]">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={shmData} margin={{ top: 10, right: 16, left: -12, bottom: 10 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="t" unit="s" tick={{ fill: '#64748B', fontSize: 11 }} />
                  <YAxis tick={{ fill: '#64748B', fontSize: 11 }} />
                  <Tooltip />
                  <ReferenceLine y={0} stroke="#CBD5E1" />
                  <Line type="monotone" dataKey="x" stroke="#1D4ED8" strokeWidth={2.5} dot={false} name="Displacement x(t)" />
                  <Line type="monotone" dataKey="v" stroke="#0F766E" strokeWidth={2} strokeDasharray="4 3" dot={false} name="Velocity / ω" />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {activeLab === 'rc' && (
        <div className="grid gap-6 lg:grid-cols-[300px_1fr]">
          <div className="border border-[#E2E8F0] bg-white rounded-xl p-5 space-y-5 h-fit">
            <div>
              <h2 className="font-display text-base font-semibold text-[#0F172A]">RC Circuit Charging</h2>
              <p className="text-xs text-[#64748B] mt-0.5">V(t) = V₀(1 − e^(−t/RC))</p>
            </div>
            <label className="block space-y-1.5 text-xs">
              <div className="flex justify-between font-medium text-[#334155]">
                <span>Resistance (R)</span>
                <span className="font-mono tabular-nums">{resistanceK} kΩ</span>
              </div>
              <input type="range" min={1} max={50} value={resistanceK} onChange={(e) => setResistanceK(Number(e.target.value))} className="w-full accent-[#1D4ED8]" />
            </label>
            <label className="block space-y-1.5 text-xs">
              <div className="flex justify-between font-medium text-[#334155]">
                <span>Capacitance (C)</span>
                <span className="font-mono tabular-nums">{capacitanceU} μF</span>
              </div>
              <input type="range" min={10} max={500} step={10} value={capacitanceU} onChange={(e) => setCapacitanceU(Number(e.target.value))} className="w-full accent-[#1D4ED8]" />
            </label>
            <label className="block space-y-1.5 text-xs">
              <div className="flex justify-between font-medium text-[#334155]">
                <span>Supply Voltage (V₀)</span>
                <span className="font-mono tabular-nums">{supplyV} V</span>
              </div>
              <input type="range" min={3} max={24} value={supplyV} onChange={(e) => setSupplyV(Number(e.target.value))} className="w-full accent-[#1D4ED8]" />
            </label>
            <div className="border-t border-[#E2E8F0] pt-3 text-xs space-y-1">
              <p>Time constant <span className="font-mono font-semibold text-[#0F172A]">τ = {rcData.tau.toFixed(2)}s</span></p>
              <p className="text-[#64748B]">At t = τ, capacitor reaches 63.2% ({rcData.vAtTau.toFixed(2)}V).</p>
            </div>
          </div>
          <div className="border border-[#E2E8F0] bg-white rounded-xl p-5">
            <h3 className="text-sm font-semibold text-[#0F172A] mb-3">Capacitor voltage vs time (0 → 5τ)</h3>
            <div className="h-[340px]">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={rcData.points} margin={{ top: 10, right: 16, left: -12, bottom: 10 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="t" unit="s" tick={{ fill: '#64748B', fontSize: 11 }} />
                  <YAxis domain={[0, supplyV + 2]} unit="V" tick={{ fill: '#64748B', fontSize: 11 }} />
                  <Tooltip />
                  <ReferenceLine y={rcData.vAtTau} stroke="#B45309" strokeDasharray="4 4" label={{ value: '0.632 V₀', position: 'right', fill: '#B45309', fontSize: 11 }} />
                  <Area type="monotone" dataKey="voltage" stroke="#1D4ED8" fill="#EFF6FF" strokeWidth={2.5} name="V_c (V)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {activeLab === 'titration' && (
        <div className="grid gap-6 lg:grid-cols-[300px_1fr]">
          <div className="border border-[#E2E8F0] bg-white rounded-xl p-5 space-y-5 h-fit">
            <div>
              <h2 className="font-display text-base font-semibold text-[#0F172A]">Acid–Base Titration Curve</h2>
              <p className="text-xs text-[#64748B] mt-0.5">Strong acid (HCl) vs strong base (NaOH)</p>
            </div>
            <label className="block space-y-1.5 text-xs">
              <div className="flex justify-between font-medium text-[#334155]">
                <span>Acid Volume</span>
                <span className="font-mono tabular-nums">{acidVol} mL</span>
              </div>
              <input type="range" min={10} max={50} step={5} value={acidVol} onChange={(e) => setAcidVol(Number(e.target.value))} className="w-full accent-[#1D4ED8]" />
            </label>
            <label className="block space-y-1.5 text-xs">
              <div className="flex justify-between font-medium text-[#334155]">
                <span>Acid Molarity</span>
                <span className="font-mono tabular-nums">{acidM.toFixed(2)} M</span>
              </div>
              <input type="range" min={0.05} max={0.5} step={0.05} value={acidM} onChange={(e) => setAcidM(Number(e.target.value))} className="w-full accent-[#1D4ED8]" />
            </label>
            <label className="block space-y-1.5 text-xs">
              <div className="flex justify-between font-medium text-[#334155]">
                <span>Base Molarity</span>
                <span className="font-mono tabular-nums">{baseM.toFixed(2)} M</span>
              </div>
              <input type="range" min={0.05} max={0.5} step={0.05} value={baseM} onChange={(e) => setBaseM(Number(e.target.value))} className="w-full accent-[#1D4ED8]" />
            </label>
            <div className="border-t border-[#E2E8F0] pt-3 text-xs space-y-1">
              <p>Equivalence volume <span className="font-mono font-semibold text-[#15803D]">{titration.eqVol.toFixed(1)} mL</span></p>
              <p className="text-[#64748B]">At equivalence point of strong acid–base titration, pH = 7.00.</p>
            </div>
          </div>
          <div className="border border-[#E2E8F0] bg-white rounded-xl p-5">
            <h3 className="text-sm font-semibold text-[#0F172A] mb-3">pH vs volume of NaOH added</h3>
            <div className="h-[340px]">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={titration.points} margin={{ top: 10, right: 16, left: -12, bottom: 10 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="v" unit="mL" tick={{ fill: '#64748B', fontSize: 11 }} />
                  <YAxis domain={[0, 14]} tick={{ fill: '#64748B', fontSize: 11 }} />
                  <Tooltip />
                  <ReferenceLine y={7} stroke="#15803D" strokeDasharray="4 4" label={{ value: 'pH 7', position: 'right', fill: '#15803D', fontSize: 11 }} />
                  <Line type="monotone" dataKey="pH" stroke="#0F766E" strokeWidth={2.5} dot={false} name="pH" />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {activeLab === 'economy' && (
        <div className="grid gap-6 lg:grid-cols-[310px_1fr]">
          <div className="border border-[#E2E8F0] bg-white rounded-xl p-5 space-y-5 h-fit">
            <div>
              <h2 className="font-display text-base font-semibold text-[#0F172A]">Supply, Demand & Repo Rate</h2>
              <p className="text-xs text-[#64748B] mt-0.5">Visualize RBI monetary tightening & shock shifts</p>
            </div>
            <label className="block space-y-1.5 text-xs">
              <div className="flex justify-between font-medium text-[#334155]">
                <span>RBI Repo Rate</span>
                <span className="font-mono tabular-nums">{repoRate.toFixed(2)}%</span>
              </div>
              <input type="range" min={4} max={9} step={0.25} value={repoRate} onChange={(e) => setRepoRate(Number(e.target.value))} className="w-full accent-[#1D4ED8]" />
              <span className="text-[11px] text-[#64748B]">Higher repo rate dampens aggregate demand.</span>
            </label>
            <label className="block space-y-1.5 text-xs">
              <div className="flex justify-between font-medium text-[#334155]">
                <span>Fiscal / Demand Shock</span>
                <span className="font-mono tabular-nums">{demandShift >= 0 ? `+${demandShift}` : demandShift}</span>
              </div>
              <input type="range" min={-25} max={25} step={5} value={demandShift} onChange={(e) => setDemandShift(Number(e.target.value))} className="w-full accent-[#1D4ED8]" />
            </label>
            <label className="block space-y-1.5 text-xs">
              <div className="flex justify-between font-medium text-[#334155]">
                <span>Supply Shift (Monsoon / Oil)</span>
                <span className="font-mono tabular-nums">{supplyShift >= 0 ? `+${supplyShift}` : supplyShift}</span>
              </div>
              <input type="range" min={-25} max={25} step={5} value={supplyShift} onChange={(e) => setSupplyShift(Number(e.target.value))} className="w-full accent-[#1D4ED8]" />
            </label>
            <div className="grid grid-cols-2 gap-2 border-t border-[#E2E8F0] pt-4 text-center">
              <div>
                <p className="text-[11px] text-[#64748B]">Eq. Price Index</p>
                <p className="font-mono text-sm font-semibold text-[#0F172A] tabular-nums">{economyData.eqP.toFixed(1)}</p>
              </div>
              <div>
                <p className="text-[11px] text-[#64748B]">Eq. Output (Q*)</p>
                <p className="font-mono text-sm font-semibold text-[#047857] tabular-nums">{economyData.eqQ.toFixed(1)}</p>
              </div>
            </div>
          </div>
          <div className="border border-[#E2E8F0] bg-white rounded-xl p-5">
            <h3 className="text-sm font-semibold text-[#0F172A] mb-3">Price vs Quantity Equilibrium</h3>
            <div className="h-[340px]">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={economyData.points} margin={{ top: 10, right: 16, left: -12, bottom: 10 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="q" name="Quantity" tick={{ fill: '#64748B', fontSize: 11 }} />
                  <YAxis domain={[0, 130]} tick={{ fill: '#64748B', fontSize: 11 }} />
                  <Tooltip />
                  <Line type="monotone" dataKey="demand" stroke="#1D4ED8" strokeWidth={2.5} dot={false} name="Aggregate Demand" />
                  <Line type="monotone" dataKey="supply" stroke="#047857" strokeWidth={2.5} dot={false} name="Aggregate Supply" />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {activeLab === 'longitude' && (
        <div className="grid gap-6 lg:grid-cols-[310px_1fr]">
          <div className="border border-[#E2E8F0] bg-white rounded-xl p-5 space-y-5 h-fit">
            <div>
              <h2 className="font-display text-base font-semibold text-[#0F172A]">Longitude & IST Calculator</h2>
              <p className="text-xs text-[#64748B] mt-0.5">1° longitude = 4 min · 15° = 1 hour · IST = 82.5° E</p>
            </div>
            <label className="block space-y-1.5 text-xs">
              <div className="flex justify-between font-medium text-[#334155]">
                <span>Longitude</span>
                <span className="font-mono tabular-nums">{geoTime.label}</span>
              </div>
              <input type="range" min={-180} max={180} step={0.5} value={longitudeDeg} onChange={(e) => setLongitudeDeg(Number(e.target.value))} className="w-full accent-[#1D4ED8]" />
            </label>
            <label className="block space-y-1.5 text-xs">
              <div className="flex justify-between font-medium text-[#334155]">
                <span>Reference GMT / UTC Hour</span>
                <span className="font-mono tabular-nums">{String(utcHour).padStart(2, '0')}:00</span>
              </div>
              <input type="range" min={0} max={23} step={1} value={utcHour} onChange={(e) => setUtcHour(Number(e.target.value))} className="w-full accent-[#1D4ED8]" />
            </label>
            <div className="flex flex-wrap gap-1.5">
              {([
                ['Mirzapur (IST)', 82.5],
                ['Kutch (68°E)', 68.1],
                ['Arunachal (97°E)', 97.4],
                ['London (0°)', 0],
                ['New York (74°W)', -74],
                ['Tokyo (139.7°E)', 139.7],
              ] as const).map(([label, deg]) => (
                <button
                  key={label}
                  type="button"
                  onClick={() => setLongitudeDeg(deg)}
                  className="px-2.5 py-1 text-[11px] font-medium border border-[#CBD5E1] rounded-md text-[#334155] hover:bg-[#F1F5F9]"
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="border border-[#E2E8F0] bg-white rounded-xl p-5 space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-[#E2E8F0] border border-[#E2E8F0] rounded-lg bg-[#F8FAFC]">
              <div className="p-4">
                <p className="text-[11px] text-[#64748B]">Local solar time</p>
                <p className="font-mono text-2xl font-semibold text-[#1D4ED8] tabular-nums mt-0.5">{geoTime.localStr}</p>
              </div>
              <div className="p-4">
                <p className="text-[11px] text-[#64748B]">Offset from GMT</p>
                <p className="font-mono text-2xl font-semibold text-[#0F172A] tabular-nums mt-0.5">{geoTime.offsetStr}</p>
              </div>
              <div className="p-4">
                <p className="text-[11px] text-[#64748B]">Time in IST (82.5°E)</p>
                <p className="font-mono text-2xl font-semibold text-[#047857] tabular-nums mt-0.5">{geoTime.istStr}</p>
              </div>
            </div>

            <div className="border border-[#F1F5F9] rounded-lg bg-[#F8FAFC] p-4">
              <svg viewBox="0 0 600 140" className="w-full h-auto" role="img" aria-label="World meridian timeline">
                <line x1={30} y1={70} x2={570} y2={70} stroke="#CBD5E1" strokeWidth={2} />
                {[-180, -120, -60, 0, 60, 82.5, 120, 180].map((deg) => {
                  const x = 30 + ((deg + 180) / 360) * 540;
                  const isIst = deg === 82.5;
                  const isGmt = deg === 0;
                  return (
                    <g key={deg}>
                      <line
                        x1={x}
                        y1={isIst || isGmt ? 34 : 58}
                        x2={x}
                        y2={isIst || isGmt ? 102 : 82}
                        stroke={isIst ? '#047857' : isGmt ? '#475569' : '#94A3B8'}
                        strokeWidth={isIst || isGmt ? 2.5 : 1.5}
                        strokeDasharray={isIst ? '4 3' : undefined}
                      />
                      <text x={x} y={120} textAnchor="middle" fontSize="10" fill={isIst ? '#047857' : '#64748B'} fontFamily="IBM Plex Mono, monospace">
                        {isIst ? 'IST' : `${deg}°`}
                      </text>
                    </g>
                  );
                })}
                {(() => {
                  const px = 30 + ((longitudeDeg + 180) / 360) * 540;
                  return (
                    <g>
                      <circle cx={px} cy={70} r={9} fill="#1D4ED8" stroke="#FFFFFF" strokeWidth={2.5} />
                      <text x={px} y={24} textAnchor="middle" fontSize="11" fontWeight="600" fill="#1D4ED8" fontFamily="IBM Plex Mono, monospace">
                        {geoTime.label} ({geoTime.localStr})
                      </text>
                    </g>
                  );
                })()}
              </svg>
              <p className="text-xs text-[#475569] mt-2 text-center">
                Difference from IST: <span className="font-mono font-semibold text-[#0F172A] tabular-nums">{geoTime.diffVsIstMins >= 0 ? `+${geoTime.diffVsIstMins}` : geoTime.diffVsIstMins} minutes</span>
                {' '}(India spans ~29° longitude ≈ ~116 min from Gujarat to Arunachal Pradesh).
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
