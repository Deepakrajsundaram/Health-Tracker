const VALUE_RE = /^(?:[-+]?\d[\d,]*(?:\.\d+)?|NEGATIVE|POSITIVE|NORMAL|ABNORMAL|TRACE|CLEAR|ABSENT|PRESENT|PALE\s+YELLOW)$/i;
const UNIT_RE = /^(?:%|mg\/dL|mg\/L|mg\/24\s*h|g\/dL|ng\/mL|ng\/dL|pg\/mL|U\/L|IU\/L|IU\/mL|mIU\/L|mIU\/mL|µIU\/mL|uIU\/mL|µmol\/L|umol\/L|mmol\/L|mmol\/mol|mEq\/L|mL\/min(?:\/1\.73m²)?|mL\/min\/1\.73m²|cells?\/cu\.mm|cells?\/µL|million\/cu\.mm|fl|fL|pg|ug\/mg|µg\/mg|µg\/dL|ug\/dL|\/hpf|\/lpf|10\^?\d+\/L|10\^?\d+\/µL)$/i;
const RANGE_RE = /^(?:[<>]=?|≥|≤)?\s*\d[\d,.]*(?:\s*[-–]\s*\d[\d,.]*)?(?:\s*(?:desirable|normal|low|high))?$/i;

const ALIASES = [
  [/\bHBA1C\b|GLYCATED\s+HAEMOGLOBIN|GLYCATED\s+HEMOGLOBIN/, 'hba1c', 'HbA1c', 'Sugar'],
  [/GLUCOSE.*FASTING|FASTING.*GLUCOSE/, 'fasting-glucose', 'Fasting glucose', 'Sugar'],
  [/ESTIMATED\s+AVERAGE\s+GLUCOSE|\beAG\b/, 'estimated-average-glucose', 'Estimated average glucose', 'Sugar'],
  [/TOTAL\s+CHOLESTEROL/, 'total-cholesterol', 'Total cholesterol', 'Lipids'],
  [/TRIGLYCERIDES/, 'triglycerides', 'Triglycerides', 'Lipids'],
  [/NON[- ]?HDL\s+CHOLESTEROL/, 'non-hdl-cholesterol', 'Non-HDL cholesterol', 'Lipids'],
  [/HDL\s+CHOLESTEROL/, 'hdl', 'HDL cholesterol', 'Lipids'],
  [/^VLDL\s+CHOLESTEROL$/, 'vldl-cholesterol', 'VLDL cholesterol', 'Lipids'],
  [/^LDL\s+CHOLESTEROL$/, 'ldl', 'LDL cholesterol', 'Lipids'],
  [/CHOL\s*\/\s*HDL\s+RATIO/, 'cholesterol-hdl-ratio', 'Cholesterol / HDL ratio', 'Lipids'],
  [/ATHEROGENIC\s+INDEX/, 'atherogenic-index', 'Atherogenic index', 'Lipids'],
  [/C[- ]?REACTIVE\s+PROTEIN|\bCRP\b/, 'crp', 'C-reactive protein (CRP)', 'Inflammation'],
  [/ALANINE\s+AMINOTRANSFERASE|\bALT\b|SGPT/, 'alt', 'ALT', 'Liver'],
  [/ASPARTATE\s+AMINOTRANSFERASE|\bAST\b|SGOT/, 'ast', 'AST', 'Liver'],
  [/BILIRUBIN,?\s+TOTAL/, 'total-bilirubin', 'Total bilirubin', 'Liver'],
  [/^BILIRUBIN\s+CONJUGATED.*|^BILIRUBIN\s*\(DIRECT\)/, 'direct-bilirubin', 'Direct bilirubin', 'Liver'],
  [/^BILIRUBIN\s*\(INDIRECT\)/, 'indirect-bilirubin', 'Indirect bilirubin', 'Liver'],
  [/^AST.*ALT.*RATIO|^AST\s*\(SGOT\)\s*\/\s*ALT/, 'ast-alt-ratio', 'AST / ALT ratio', 'Liver'],
  [/ALKALINE\s+PHOSPHATASE/, 'alp', 'Alkaline phosphatase', 'Liver'],
  [/GAMMA.*GLUTAMYL|\bGGT\b/, 'ggt', 'GGT', 'Liver'],
  [/^CREATININE\s*-\s*URINE$/, 'urine-creatinine', 'Urine creatinine', 'Kidney'],
  [/^CREATININE$/, 'creatinine', 'Creatinine', 'Kidney'],
  [/ESTIMATED\s+GLOMERULAR|\beGFR\b/, 'egfr', 'eGFR', 'Kidney'],
  [/BLOOD\s+UREA\s+NITROGEN|\bBUN\b/, 'bun', 'Blood urea nitrogen', 'Kidney'],
  [/^UREA$/, 'urea', 'Urea', 'Kidney'],
  [/URIC\s+ACID/, 'uric-acid', 'Uric acid', 'Kidney'],
  [/MICROALBUMIN.*CREATININE|URINE\s+MICROALBUMIN\/CREATININE/, 'urine-albumin-creatinine-ratio', 'Urine albumin / creatinine ratio', 'Kidney'],
  [/MICROALBUMIN/, 'urine-microalbumin', 'Urine microalbumin', 'Kidney'],
  [/\bTSH\b|THYROID\s+STIMULATING\s+HORMONE/, 'tsh', 'TSH', 'Thyroid'],
  [/VITAMIN\s*D/, 'vitamin-d', 'Vitamin D', 'Vitamins'],
  [/VITAMIN\s*B12|COBALAMIN/, 'vitamin-b12', 'Vitamin B12', 'Vitamins'],
  [/^C\s*-\s*PEPTIDE/, 'c-peptide-fasting', 'C-peptide (fasting)', 'Sugar'],
  [/INSULIN\s*\(FASTING\)/, 'fasting-insulin', 'Fasting insulin', 'Sugar'],
  [/HOMA2\s*IR\s*INDEX/, 'homa2-ir', 'HOMA2-IR index', 'Sugar'],
  [/QUICKI/, 'quicki', 'QUICKI', 'Sugar'],
  [/BETA\s+CELL\s+FUNCTION/, 'beta-cell-function', 'Beta cell function', 'Sugar'],
  [/INSULIN\s+SENSITIVITY/, 'insulin-sensitivity', 'Insulin sensitivity', 'Sugar'],
  [/HAEMOGLOBIN|HEMOGLOBIN/, 'haemoglobin', 'Haemoglobin', 'Blood'],
  [/PLATELET\s+COUNT/, 'platelets', 'Platelet count', 'Blood'],
  [/TOTAL\s+LEUCOCYTE\s+COUNT|\bTLC\b/, 'wbc', 'White blood cell count', 'Blood'],
  [/RBC\s+COUNT/, 'rbc-count', 'RBC count', 'Blood'],
  [/\bPCV\b|PACKED\s+CELL\s+VOLUME/, 'pcv', 'Packed cell volume (PCV)', 'Blood'],
  [/\bMCV\b/, 'mcv', 'MCV', 'Blood'], [/\bMCH\b/, 'mch', 'MCH', 'Blood'],
  [/\bMCHC\b/, 'mchc', 'MCHC', 'Blood'], [/\bRDW\b|R\.D\.W/, 'rdw', 'RDW', 'Blood'],
  [/NEUTROPHILS/, 'neutrophils', 'Neutrophils', 'Blood'],
  [/LYMPHOCYTES/, 'lymphocytes', 'Lymphocytes', 'Blood'],
  [/EOSINOPHILS/, 'eosinophils', 'Eosinophils', 'Blood'],
  [/MONOCYTES/, 'monocytes', 'Monocytes', 'Blood'],
  [/BASOPHILS/, 'basophils', 'Basophils', 'Blood'],
  [/CALCIUM/, 'calcium', 'Calcium', 'Electrolytes'],
  [/PHOSPHORUS/, 'phosphorus', 'Phosphorus', 'Electrolytes'],
  [/^SODIUM$/, 'sodium', 'Sodium', 'Electrolytes'],
  [/^POTASSIUM$/, 'potassium', 'Potassium', 'Electrolytes'],
  [/^CHLORIDE$/, 'chloride', 'Chloride', 'Electrolytes'],
];

export function normaliseDate(raw) {
  if (!raw) return null;
  const s = String(raw).trim().replace(/,/g, '').replace(/\s+/g, ' ');
  let m = s.match(/^(\d{1,2})[\/-]([A-Za-z]{3,9})[\/-](\d{4})/);
  if (m) {
    const month = monthNumber(m[2]);
    if (month) return isoDate(+m[3], month, +m[1]);
  }
  m = s.match(/^(\d{1,2})[.\/-](\d{1,2})[.\/-](\d{4})/);
  if (m) return isoDate(+m[3], +m[2], +m[1]);
  m = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (m) return isoDate(+m[1], +m[2], +m[3]);
  m = s.match(/^(\d{1,2})\s+([A-Za-z]{3,9})\s+(\d{4})/);
  if (m) {
    const month = monthNumber(m[2]);
    if (month) return isoDate(+m[3], month, +m[1]);
  }
  m = s.match(/^([A-Za-z]{3,9})\s+(\d{1,2}),?\s+(\d{4})/);
  if (m) {
    const month = monthNumber(m[1]);
    if (month) return isoDate(+m[3], month, +m[2]);
  }
  return null;
}

export function extractReportMetadata(text) {
  const dates = { collectionDates: [], receivedDates: [], reportedDates: [] };
  const dateToken = '(\\d{1,2}[\\/.\\-][A-Za-z]{3,9}[\\/.\\-]\\d{4}|\\d{1,2}[\\/.\\-]\\d{1,2}[\\/.\\-]\\d{4}|\\d{1,2}\\s+[A-Za-z]{3,9}\\s+\\d{4}|[A-Za-z]{3,9}\\s+\\d{1,2},?\\s+\\d{4}|\\d{4}[-/]\\d{1,2}[-/]\\d{1,2})';
  const patterns = [
    ['collectionDates', new RegExp(`(?:Collected|Collection Date|Date of Collection|Specimen Collected|Sample Collection Date|Sample Collected)\\s*:?\\s*${dateToken}`, 'gi')],
    ['receivedDates', new RegExp(`Received\\s*:?\\s*${dateToken}`, 'gi')],
    ['reportedDates', new RegExp(`(?:Reported|Report Date|Date of Report)\\s*:?\\s*${dateToken}`, 'gi')]
  ];
  for (const [key, regex] of patterns) {
    let match;
    while ((match = regex.exec(text)) !== null) {
      const date = normaliseDate(match[1]);
      if (date && !dates[key].includes(date)) dates[key].push(date);
    }
  }
  const all = key => dates[key].sort();
  const collectionDates = all('collectionDates');
  const receivedDates = all('receivedDates');
  const reportedDates = all('reportedDates');
  const collectionDate = collectionDates[0] || null;
  const reportedDate = reportedDates.at(-1) || null;
  const labMatch = text.match(/This test has been performed at\s+([^\n.]+)/i);
  return {
    collectionDate,
    receivedDate: receivedDates[0] || null,
    reportedDate,
    reportDate: collectionDate || reportedDate || receivedDates[0] || null,
    collectionDates,
    reportedDates,
    dateSource: collectionDate ? 'collection' : reportedDate ? 'reported' : receivedDates[0] ? 'received' : null,
    labName: labMatch ? labMatch[1].trim() : null
  };
}

export function parseLabResults(text) {
  const lines = String(text || '').split(/\r?\n/);
  const candidates = [];
  let inTable = false;
  let page = 1;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].replace(/\f/g, '').trim();
    if (!line) continue;
    const pageMatch = line.match(/Page\s+(\d+)\s+of\s+\d+/i);
    if (pageMatch) { page = Number(pageMatch[1]); inTable = false; continue; }
    if (/Test\s+Name/i.test(line) && /Result/i.test(line)) { inTable = true; continue; }
    if (/^Comment\s*:/i.test(line) || /^\*\*\*\s*End Of Report/i.test(line)) { inTable = false; continue; }
    if (!inTable) continue;
    const parts = line.split(/\s{2,}/).map(x => x.trim()).filter(Boolean);
    if (parts.length < 3) continue;
    const name = cleanName(parts[0]);
    const rawValue = parts[1].replace(/,/g, '').trim();
    if (!name || /^(test name|reference group|low risk|moderate risk|high risk|very high risk|extremely high risk)$/i.test(name)) continue;
    if (!VALUE_RE.test(rawValue)) continue;
    if (/^(?:page|sin no|patient name|age\/gender|uhid|visit id)$/i.test(name)) continue;
    const rest = parts.slice(2);
    let unit = '';
    let referenceRange = '';
    let method = '';
    if (rest.length && UNIT_RE.test(rest[0])) unit = canonicalUnit(rest.shift());
    if (rest.length && (RANGE_RE.test(rest[0]) || /^(?:>=|<=|>|<|≥|≤)/.test(rest[0]))) referenceRange = rest.shift();
    else if (rest.length && !unit && /^(?:PALE YELLOW|CLEAR|NEGATIVE|NORMAL|TRACE|ABSENT|PRESENT)$/i.test(rest[0])) referenceRange = rest.shift();
    if (rest.length) method = rest.join(' ');
    const mapped = mapMarker(name, unit);
    const value = parseValue(rawValue);
    candidates.push({
      markerId: mapped.id,
      markerName: mapped.name,
      category: mapped.category,
      originalName: name,
      value,
      unit,
      referenceRange,
      method,
      sourcePage: page,
      sourceLine: line,
      confidence: unit ? 'high' : referenceRange ? 'medium' : 'review',
      // Only rows with an extracted unit are preselected. Users must explicitly approve rows with missing context.
      include: Boolean(unit)
    });
  }
  // A repeated analyte in the same report is retained and explicitly flagged, never overwritten.
  const counts = new Map();
  for (const row of candidates) counts.set(row.markerId, (counts.get(row.markerId) || 0) + 1);
  return candidates.map(row => ({ ...row, duplicateInReport: counts.get(row.markerId) > 1 }));
}

export function extractLabDocument(text) {
  const metadata = extractReportMetadata(text);
  const results = parseLabResults(text);
  return { metadata, results, textLength: String(text || '').length };
}

function mapMarker(originalName, unit = '') {
  const normal = originalName.toUpperCase().replace(/\s+/g, ' ').trim();
  const exact = [
    [/^AST.*ALT.*RATIO|^AST\s*\(SGOT\)\s*\/\s*ALT/, 'ast-alt-ratio', 'AST / ALT ratio', 'Liver'],
    [/^MPV$/, 'mpv', 'Mean platelet volume (MPV)', 'Blood'],
    [/^NEUTROPHIL LYMPHOCYTE RATIO/, 'nlr', 'Neutrophil / lymphocyte ratio', 'Blood'],
    [/^PROTEIN,?\s+TOTAL$/, 'total-protein', 'Total protein', 'Liver'],
    [/^ALBUMIN$/, 'albumin', 'Albumin', 'Liver'],
    [/^GLOBULIN$/, 'globulin', 'Globulin', 'Liver'],
    [/^A\/G RATIO$/, 'ag-ratio', 'A/G ratio', 'Liver'],
    [/^COLOUR$/, 'urine-colour', 'Urine colour', 'Urine'],
    [/^TRANSPARENCY$/, 'urine-transparency', 'Urine transparency', 'Urine'],
    [/^PUS CELLS$/, 'urine-pus-cells', 'Urine pus cells', 'Urine'],
    [/^EPITHELIAL CELLS$/, 'urine-epithelial-cells', 'Urine epithelial cells', 'Urine'],
    [/^CASTS$/, 'urine-casts', 'Urine casts', 'Urine'],
    [/^CRYSTALS$/, 'urine-crystals', 'Urine crystals', 'Urine'],
    [/^PH$/, 'urine-ph', 'Urine pH', 'Urine'],
    [/^SP\. GRAVITY$/, 'urine-specific-gravity', 'Urine specific gravity', 'Urine'],
    [/^URINE PROTEIN$/, 'urine-protein', 'Urine protein', 'Urine'],
    [/^GLUCOSE$/, 'urine-glucose', 'Urine glucose', 'Urine'],
    [/^URINE BILIRUBIN$/, 'urine-bilirubin', 'Urine bilirubin', 'Urine'],
    [/^URINE KETONES/, 'urine-ketones', 'Urine ketones', 'Urine'],
    [/^UROBILINOGEN$/, 'urobilinogen', 'Urobilinogen', 'Urine'],
    [/^NITRITE$/, 'urine-nitrite', 'Urine nitrite', 'Urine'],
    [/^LEUCOCYTE ESTERASE$/, 'urine-leukocyte-esterase', 'Urine leukocyte esterase', 'Urine'],
    [/^RBC$/, 'urine-rbc', 'Urine RBC', 'Urine'],
  ];
  for (const [pattern, id, name, category] of exact) if (pattern.test(normal)) return { id, name, category };
  for (const [pattern, id, name, category] of ALIASES) if (pattern.test(normal)) {
    if (/^NEUTROPHIL\s+LYMPHOCYTE\s+RATIO/.test(normal)) return { id: 'nlr', name: 'Neutrophil / lymphocyte ratio', category: 'Blood' };
    if (/^NEUTROPHILS$/.test(normal) && /cells\/cu\.mm/i.test(unit)) return { id: 'neutrophils-absolute', name: 'Neutrophils (absolute)', category: 'Blood' };
    if (/^LYMPHOCYTES$/.test(normal) && /cells\/cu\.mm/i.test(unit)) return { id: 'lymphocytes-absolute', name: 'Lymphocytes (absolute)', category: 'Blood' };
    if (/^EOSINOPHILS$/.test(normal) && /cells\/cu\.mm/i.test(unit)) return { id: 'eosinophils-absolute', name: 'Eosinophils (absolute)', category: 'Blood' };
    if (/^MONOCYTES$/.test(normal) && /cells\/cu\.mm/i.test(unit)) return { id: 'monocytes-absolute', name: 'Monocytes (absolute)', category: 'Blood' };
    if (/^RBC$/.test(normal)) return { id: 'urine-rbc', name: 'Urine RBC', category: 'Urine' };
    return { id, name, category };
  }
  const name = originalName.replace(/\s+/g, ' ').trim().replace(/\b([a-z])/g, c => c.toUpperCase());
  return { id: `other-${slug(name)}`, name, category: inferCategory(name) };
}
function inferCategory(name) {
  const s = name.toLowerCase();
  if (/glucose|insulin|hba1c|homa|quicki/.test(s)) return 'Sugar';
  if (/cholesterol|hdl|ldl|triglyceride|lipid/.test(s)) return 'Lipids';
  if (/vitamin|folate|b12/.test(s)) return 'Vitamins';
  if (/bilirubin|alt|ast|sgpt|sgot|liver|albumin|protein|alkaline phosphatase/.test(s)) return 'Liver';
  if (/creatinine|urea|egfr|uric|microalbumin/.test(s)) return 'Kidney';
  if (/sodium|potassium|chloride|calcium|phosphorus/.test(s)) return 'Electrolytes';
  if (/blood|haemoglobin|hemoglobin|platelet|rbc|wbc|neutrophil|lymphocyte|monocyte|eosinophil/.test(s)) return 'Blood';
  if (/crp|c-reactive/.test(s)) return 'Inflammation';
  if (/tsh|thyroid/.test(s)) return 'Thyroid';
  return 'Other';
}
function cleanName(s) { return s.replace(/^[.\s]+|[,:;\s]+$/g, '').replace(/\s+/g, ' '); }
function slug(s) { return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 64) || 'marker'; }
function parseValue(s) { return /^[-+]?\d[\d,]*(?:\.\d+)?$/.test(s) ? Number(s) : s.toUpperCase(); }
function canonicalUnit(s) { return s.replace(/^Fl$/i, 'fL').replace(/^ug\/mg$/i, 'µg/mg'); }
function monthNumber(s) { const m = s.slice(0,3).toLowerCase(); return ({jan:1,feb:2,mar:3,apr:4,may:5,jun:6,jul:7,aug:8,sep:9,oct:10,nov:11,dec:12})[m] || null; }
function isoDate(year, month, day) { const d = new Date(Date.UTC(year, month - 1, day)); if (d.getUTCFullYear() !== year || d.getUTCMonth() !== month - 1 || d.getUTCDate() !== day) return null; return `${year}-${String(month).padStart(2,'0')}-${String(day).padStart(2,'0')}`; }
