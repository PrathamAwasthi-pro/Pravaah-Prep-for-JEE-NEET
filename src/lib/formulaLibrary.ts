import type { Subject } from './curriculum';
import type { FormulaSheet } from './types';

export interface ChapterWeightage {
  subject: Subject;
  topic: string;
  exam: 'JEE' | 'NEET' | 'Both';
  weightage: 'High' | 'Medium' | 'Low';
  avgQuestionsPerPaper: string;
  pyqFocus: string;
}

export const CHAPTER_WEIGHTAGE_CATALOG: ChapterWeightage[] = [
  // Physics
  { subject: 'Physics', topic: 'Electrostatics & Capacitance', exam: 'Both', weightage: 'High', avgQuestionsPerPaper: '2–3 Qs', pyqFocus: 'Gauss law, dipole torque, dielectric series-parallel' },
  { subject: 'Physics', topic: 'Current Electricity', exam: 'Both', weightage: 'High', avgQuestionsPerPaper: '2–3 Qs', pyqFocus: 'Kirchhoff loops, RC transient, potentiometer' },
  { subject: 'Physics', topic: 'Modern Physics & Semiconductors', exam: 'Both', weightage: 'High', avgQuestionsPerPaper: '3–4 Qs', pyqFocus: 'Photoelectric effect, Bohr model, logic gates' },
  { subject: 'Physics', topic: 'Ray & Wave Optics', exam: 'Both', weightage: 'High', avgQuestionsPerPaper: '2–3 Qs', pyqFocus: 'Thin lens combinations, YDSE fringe shift' },
  { subject: 'Physics', topic: 'Work, Energy & Rotational Motion', exam: 'Both', weightage: 'High', avgQuestionsPerPaper: '2–3 Qs', pyqFocus: 'Rolling friction, angular momentum conservation' },
  { subject: 'Physics', topic: 'Thermodynamics & Kinetic Theory', exam: 'Both', weightage: 'Medium', avgQuestionsPerPaper: '2 Qs', pyqFocus: 'Polytropic processes, Carnot efficiency, RMS speed' },
  { subject: 'Physics', topic: 'Magnetism & EMI', exam: 'Both', weightage: 'Medium', avgQuestionsPerPaper: '2 Qs', pyqFocus: 'Biot-Savart, motional EMF, LCR resonance' },
  { subject: 'Physics', topic: 'Kinematics & Laws of Motion', exam: 'Both', weightage: 'Medium', avgQuestionsPerPaper: '1–2 Qs', pyqFocus: 'Relative motion, wedge constraints, friction' },
  { subject: 'Physics', topic: 'Oscillations & Waves', exam: 'Both', weightage: 'Medium', avgQuestionsPerPaper: '1–2 Qs', pyqFocus: 'SHM phase, organ pipes, beats & Doppler' },
  { subject: 'Physics', topic: 'Gravitation', exam: 'Both', weightage: 'Low', avgQuestionsPerPaper: '1 Q', pyqFocus: 'Orbital velocity, escape speed, potential well' },

  // Chemistry
  { subject: 'Chemistry', topic: 'Chemical Bonding', exam: 'Both', weightage: 'High', avgQuestionsPerPaper: '2–3 Qs', pyqFocus: 'VSEPR geometry, MOT bond order, dipole moment' },
  { subject: 'Chemistry', topic: 'General Organic Chemistry', exam: 'Both', weightage: 'High', avgQuestionsPerPaper: '2–3 Qs', pyqFocus: 'Acidic/basic strength, aromaticity, rearrangements' },
  { subject: 'Chemistry', topic: 'Coordination Compounds', exam: 'Both', weightage: 'High', avgQuestionsPerPaper: '2 Qs', pyqFocus: 'CFT splitting, isomerism, magnetic moments' },
  { subject: 'Chemistry', topic: 'Electrochemistry & Solutions', exam: 'Both', weightage: 'High', avgQuestionsPerPaper: '2 Qs', pyqFocus: 'Nernst equation, Kohlrausch law, van ’t Hoff factor' },
  { subject: 'Chemistry', topic: 'Thermodynamics & Equilibrium', exam: 'Both', weightage: 'Medium', avgQuestionsPerPaper: '2 Qs', pyqFocus: 'Gibbs free energy, Le Chatelier, buffer pH' },
  { subject: 'Chemistry', topic: 'Aldehydes, Ketones & Amines', exam: 'Both', weightage: 'High', avgQuestionsPerPaper: '2–3 Qs', pyqFocus: 'Aldol, Cannizzaro, Gabriel phthalimide, carbylamine' },
  { subject: 'Chemistry', topic: 'p-Block & d-Block Elements', exam: 'Both', weightage: 'Medium', avgQuestionsPerPaper: '2 Qs', pyqFocus: 'Oxidation states, KMnO₄/K₂Cr₂O₇, anomalous trends' },
  { subject: 'Chemistry', topic: 'Chemical Kinetics', exam: 'Both', weightage: 'Medium', avgQuestionsPerPaper: '1–2 Qs', pyqFocus: 'First-order half-life, Arrhenius activation energy' },
  { subject: 'Chemistry', topic: 'Hydrocarbons & Haloalkanes', exam: 'Both', weightage: 'Medium', avgQuestionsPerPaper: '1–2 Qs', pyqFocus: 'SN1/SN2 reactivity, Markovnikov & ozonolysis' },
  { subject: 'Chemistry', topic: 'Atomic Structure & Periodicity', exam: 'Both', weightage: 'Low', avgQuestionsPerPaper: '1 Q', pyqFocus: 'Quantum numbers, ionization enthalpy exceptions' },
  { subject: 'Chemistry', topic: 'Biomolecules', exam: 'Both', weightage: 'Low', avgQuestionsPerPaper: '1 Q', pyqFocus: 'Glucose structure, amino acids, nucleic acid bases' },

  // Mathematics (JEE)
  { subject: 'Mathematics', topic: 'Vectors & 3D Geometry', exam: 'JEE', weightage: 'High', avgQuestionsPerPaper: '3–4 Qs', pyqFocus: 'Skew lines shortest distance, coplanarity, projections' },
  { subject: 'Mathematics', topic: 'Matrices & Determinants', exam: 'JEE', weightage: 'High', avgQuestionsPerPaper: '2–3 Qs', pyqFocus: 'System consistency, Cayley-Hamilton, adjoint properties' },
  { subject: 'Mathematics', topic: 'Definite & Indefinite Integration', exam: 'JEE', weightage: 'High', avgQuestionsPerPaper: '2–3 Qs', pyqFocus: 'King property, Leibniz rule, area under curves' },
  { subject: 'Mathematics', topic: 'Straight Lines & Conic Sections', exam: 'JEE', weightage: 'High', avgQuestionsPerPaper: '2–3 Qs', pyqFocus: 'Focal chord, tangents, director circle, eccentricity' },
  { subject: 'Mathematics', topic: 'Limits, Continuity & Differentiability', exam: 'JEE', weightage: 'Medium', avgQuestionsPerPaper: '2 Qs', pyqFocus: 'Taylor expansions, L’Hôpital, functional equations' },
  { subject: 'Mathematics', topic: 'Sequences & Series', exam: 'JEE', weightage: 'Medium', avgQuestionsPerPaper: '1–2 Qs', pyqFocus: 'Telescoping sums, AM-GM inequalities, AGP' },
  { subject: 'Mathematics', topic: 'Application of Derivatives', exam: 'JEE', weightage: 'Medium', avgQuestionsPerPaper: '1–2 Qs', pyqFocus: 'Local extrema, monotonicity, Rolle’s theorem' },
  { subject: 'Mathematics', topic: 'Differential Equations', exam: 'JEE', weightage: 'Medium', avgQuestionsPerPaper: '1–2 Qs', pyqFocus: 'Linear integrating factor, Bernoulli reduction' },
  { subject: 'Mathematics', topic: 'Probability & Permutations', exam: 'JEE', weightage: 'Medium', avgQuestionsPerPaper: '2 Qs', pyqFocus: 'Bayes theorem, derangements, inclusion-exclusion' },
  { subject: 'Mathematics', topic: 'Quadratic Equations & Complex Numbers', exam: 'JEE', weightage: 'Low', avgQuestionsPerPaper: '1–2 Qs', pyqFocus: 'Location of roots, rotation theorem, cube roots of unity' },

  // Biology (NEET)
  { subject: 'Biology', topic: 'Genetics & Molecular Inheritance', exam: 'NEET', weightage: 'High', avgQuestionsPerPaper: '6–8 Qs', pyqFocus: 'Lac operon, pedigree charts, linkage & replication enzymes' },
  { subject: 'Biology', topic: 'Biotechnology & Applications', exam: 'NEET', weightage: 'High', avgQuestionsPerPaper: '5–6 Qs', pyqFocus: 'PCR steps, pBR322 markers, Bt cotton, RNAi' },
  { subject: 'Biology', topic: 'Human Reproduction', exam: 'NEET', weightage: 'High', avgQuestionsPerPaper: '4–5 Qs', pyqFocus: 'Menstrual hormone graph, gametogenesis, placenta' },
  { subject: 'Biology', topic: 'Cell Biology & Biomolecules', exam: 'NEET', weightage: 'High', avgQuestionsPerPaper: '4–6 Qs', pyqFocus: 'Meiosis stages, enzyme inhibition, organelles' },
  { subject: 'Biology', topic: 'Plant Physiology', exam: 'NEET', weightage: 'Medium', avgQuestionsPerPaper: '3–4 Qs', pyqFocus: 'Auxin/gibberellin effects, mineral deficiency ions' },
  { subject: 'Biology', topic: 'Photosynthesis & Respiration', exam: 'NEET', weightage: 'Medium', avgQuestionsPerPaper: '3–4 Qs', pyqFocus: 'C3 vs C4 cycle, chemiosmosis, Krebs ATP tally' },
  { subject: 'Biology', topic: 'Ecology & Biodiversity', exam: 'NEET', weightage: 'High', avgQuestionsPerPaper: '5–6 Qs', pyqFocus: 'Logistic vs exponential curves, in-situ vs ex-situ' },
  { subject: 'Biology', topic: 'Body Fluids & Circulation', exam: 'NEET', weightage: 'Medium', avgQuestionsPerPaper: '2–3 Qs', pyqFocus: 'ECG waves, cardiac cycle durations, blood groups' },
  { subject: 'Biology', topic: 'Human Digestion & Breathing', exam: 'NEET', weightage: 'Medium', avgQuestionsPerPaper: '2–3 Qs', pyqFocus: 'Oxygen dissociation shift, respiratory volumes' },
  { subject: 'Biology', topic: 'Neural Control & Coordination', exam: 'NEET', weightage: 'Low', avgQuestionsPerPaper: '2 Qs', pyqFocus: 'Resting vs action potential, synapse transmission' },
  { subject: 'Biology', topic: 'Chemical Coordination', exam: 'NEET', weightage: 'Low', avgQuestionsPerPaper: '2 Qs', pyqFocus: 'Pituitary, thyroid, adrenal hormone antagonists' },
];

export const CURATED_FORMULA_SHEETS: FormulaSheet[] = [
  {
    id: 'phy_electrostatics',
    subject: 'Physics',
    topic: 'Electrostatics & Capacitance',
    exam: 'Both',
    summary: 'Electric field, potential energy, Gauss law, and parallel-plate capacitors with dielectrics.',
    entries: [
      { label: 'Electric field of dipole (axial)', formula: 'E = 2kp / r³', note: 'Equatorial is half magnitude, opposite direction.' },
      { label: 'Gauss law', formula: '∮ E · dA = q_enclosed / ε₀', note: 'Only enclosed charge creates net flux.' },
      { label: 'Capacitor with dielectric slab', formula: 'C = ε₀A / (d − t + t/K)', note: 'If fully filled (t = d), C = KC₀.' },
      { label: 'Energy density in E-field', formula: 'u = ½ ε₀ E²', note: 'Same in J/m³ across electrostatics & EM waves.' },
    ],
  },
  {
    id: 'phy_modern',
    subject: 'Physics',
    topic: 'Modern Physics & Semiconductors',
    exam: 'Both',
    summary: 'High-yield photoelectric, Bohr atom, nuclear decay, and de Broglie identities.',
    entries: [
      { label: 'Einstein photoelectric eq.', formula: 'K_max = hc/λ − φ₀ = eV₀', note: 'Use hc ≈ 12400 eV·Å for fast mental math.' },
      { label: 'Bohr radius & energy', formula: 'rₙ = 0.529 n²/Z Å · Eₙ = −13.6 Z²/n² eV', note: 'Kinetic energy = −Total energy.' },
      { label: 'de Broglie wavelength (electron)', formula: 'λ ≈ 12.27 / √V Å', note: 'Valid for non-relativistic electrons.' },
      { label: 'Radioactive decay', formula: 'N = N₀ e^(−λt) · t½ = ln(2)/λ', note: 'After n half-lives, N = N₀ / 2ⁿ.' },
    ],
  },
  {
    id: 'phy_rotation',
    subject: 'Physics',
    topic: 'Work, Energy & Rotational Motion',
    exam: 'Both',
    summary: 'Moment of inertia theorems and rolling down an incline shortcuts.',
    entries: [
      { label: 'Parallel axis theorem', formula: 'I = I_cm + Md²', note: 'Axis must remain parallel to CM axis.' },
      { label: 'Pure rolling acceleration', formula: 'a = g sinθ / (1 + I_cm / MR²)', note: 'Solid sphere: 5g sinθ/7 · Disc: 2g sinθ/3.' },
      { label: 'Min friction for pure rolling', formula: 'μ_min = tanθ / (1 + MR² / I_cm)', note: 'Solid sphere needs (2/7) tanθ.' },
      { label: 'Angular momentum', formula: 'L = Iω = r × p', note: 'Conserved whenever net external torque is 0.' },
    ],
  },
  {
    id: 'chem_electrochem',
    subject: 'Chemistry',
    topic: 'Electrochemistry & Solutions',
    exam: 'Both',
    summary: 'Nernst potential, Faraday electrolysis, and colligative property formulas.',
    entries: [
      { label: 'Nernst equation at 298 K', formula: 'E = E° − (0.0591 / n) log Q', note: 'At equilibrium, E = 0 and log K = nE°/0.0591.' },
      { label: 'Gibbs–cell potential link', formula: 'ΔG° = −nFE°_cell', note: 'F = 96485 C/mol (≈ 96500).' },
      { label: 'Boiling elevation & freezing depression', formula: 'ΔT_b = i K_b m · ΔT_f = i K_f m', note: 'i = 1 + (n − 1)α for dissociation.' },
      { label: 'Osmotic pressure', formula: 'π = iCRT', note: 'Most sensitive method for polymer molar mass.' },
    ],
  },
  {
    id: 'chem_goc',
    subject: 'Chemistry',
    topic: 'General Organic Chemistry',
    exam: 'Both',
    summary: 'Named reactions and electronic stability rules asked repeatedly in JEE & NEET.',
    entries: [
      { label: 'Hückel aromaticity rule', formula: '(4n + 2) π electrons', note: 'Must be cyclic, planar, completely conjugated.' },
      { label: 'Carbocation stability', formula: '3° > allylic/benzylic > 2° > 1° > CH₃⁺', note: 'Check hydride/methyl shifts for ring expansion.' },
      { label: 'Aldol vs Cannizzaro', formula: 'α-H present → Aldol · No α-H → Cannizzaro', note: 'Cannizzaro gives alcohol + carboxylate salt.' },
      { label: 'Reimer–Tiemann reaction', formula: 'Phenol + CHCl₃/NaOH → Salicylaldehyde', note: 'Electrophile is dichlorocarbene (:CCl₂).' },
    ],
  },
  {
    id: 'math_calculus',
    subject: 'Mathematics',
    topic: 'Definite & Indefinite Integration',
    exam: 'JEE',
    summary: 'Symmetry rules, Leibniz differentiation under the integral, and quick reductions.',
    entries: [
      { label: 'King property', formula: '∫ₐᵇ f(x) dx = ∫ₐᵇ f(a + b − x) dx', note: 'Add original and transformed integrals to simplify.' },
      { label: 'Even / Odd symmetry', formula: '∫₋ₐᵃ f(x) dx = 2∫₀ᵃ f(x) dx (even) · 0 (odd)', note: 'Always check parity on symmetric limits first.' },
      { label: 'Newton–Leibniz rule', formula: 'd/dx ∫_{g(x)}^{h(x)} f(t) dt = f(h)h′ − f(g)g′', note: 'Pair directly with L’Hôpital on 0/0 limits.' },
      { label: 'Walli’s formula', formula: '∫₀^(π/2) sinⁿx dx = [(n−1)(n−3)...]/[n(n−2)...] · k', note: 'k = π/2 for even n, else 1.' },
    ],
  },
  {
    id: 'math_vectors',
    subject: 'Mathematics',
    topic: 'Vectors & 3D Geometry',
    exam: 'JEE',
    summary: 'Shortest distance, coplanarity, and image-of-a-point shortcuts.',
    entries: [
      { label: 'Shortest distance (skew lines)', formula: 'd = |(a₂ − a₁) · (b₁ × b₂)| / |b₁ × b₂|', note: 'Zero iff lines intersect (coplanar).' },
      { label: 'Lagrange identity', formula: '|a × b|² + (a · b)² = |a|² |b|²', note: 'Avoids expanding full cross products.' },
      { label: 'Scalar triple product', formula: '[a b c] = a · (b × c)', note: 'Represents parallelepiped volume; 0 ⇒ coplanar.' },
      { label: 'Distance from point to plane', formula: 'd = |Ax₀ + By₀ + Cz₀ + D| / √(A² + B² + C²)', note: 'Foot/image formula flips numerator sign by 1× or 2×.' },
    ],
  },
  {
    id: 'bio_genetics',
    subject: 'Biology',
    topic: 'Genetics & Molecular Inheritance',
    exam: 'NEET',
    summary: 'High-frequency NCERT ratios, enzymes, and Lac operon switches.',
    entries: [
      { label: 'Chargaff base rule', formula: 'A = T · G = C · (A+G)/(T+C) = 1', note: 'Holds for dsDNA only, not ssRNA/ssDNA.' },
      { label: 'DNA replication enzymes', formula: 'Helicase · Primase · Pol III · Pol I · Ligase', note: 'Pol I removes RNA primers (5′→3′ exonuclease).' },
      { label: 'Lac operon (z, y, a)', formula: 'z: β-galactosidase · y: permease · a: transacetylase', note: 'Lactose acts as inducer disabling repressor.' },
      { label: 'Mendelian dihybrid ratio', formula: 'Phenotype 9:3:3:1 · Genotype 1:2:1:2:4:2:1:2:1', note: 'Test cross ratio for dihybrid is 1:1:1:1.' },
    ],
  },
  {
    id: 'bio_physiology',
    subject: 'Biology',
    topic: 'Human Digestion & Breathing',
    exam: 'NEET',
    summary: 'Bohr effect shifts and spirometry lung volume mnemonics.',
    entries: [
      { label: 'Bohr shift (Right shift)', formula: '↑CO₂, ↑H⁺ (↓pH), ↑Temp, ↑2,3-BPG → O₂ unloaded', note: 'Left shift in alveoli favors HbO₂ binding.' },
      { label: 'Vital Capacity (VC)', formula: 'VC = ERV + TV + IRV', note: '≈ 3500–4500 mL; excludes Residual Volume.' },
      { label: 'Functional Residual Capacity', formula: 'FRC = ERV + RV', note: 'Air left in lungs after normal expiration.' },
      { label: 'ECG waveform key', formula: 'P: atrial depol · QRS: ventricular depol · T: repol', note: 'Count QRS peaks to estimate heart rate.' },
    ],
  },
];
