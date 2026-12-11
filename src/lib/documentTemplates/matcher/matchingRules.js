/**
 * Document matching rules / marker definitions.
 *
 * IMPORTANT: These are used only to detect known document markers.
 * Do NOT log or persist full extracted document text.
 */

export function normalizeText(text) {
  return String(text || '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

export function compactText(text) {
  return normalizeText(text).replace(/[^a-z0-9]+/g, ' ').trim();
}

export function hasAny(text, patterns) {
  const t = normalizeText(text);
  return patterns.some((p) => t.includes(String(p).toLowerCase()));
}

export function countMatches(text, patterns) {
  const t = normalizeText(text);
  let count = 0;
  for (const p of patterns) {
    if (t.includes(String(p).toLowerCase())) count += 1;
  }
  return count;
}

export function findMatchedMarkers(text, markerDefs) {
  const t = normalizeText(text);
  const matched = [];
  for (const def of markerDefs || []) {
    const patterns = Array.isArray(def.patterns) ? def.patterns : [def.pattern];
    if (patterns.some((p) => t.includes(String(p).toLowerCase()))) {
      matched.push(def.id || def.label || patterns[0]);
    }
  }
  return matched;
}

// Shared marker groups (evidence only)
export const ISSUER_MARKERS = {
  uidai: [
    { id: 'uidai', patterns: ['unique identification authority of india', 'uidai'] },
    { id: 'aadhaar', patterns: ['aadhaar', 'aadhar'] },
    { id: 'mera_aadhaar', patterns: ['mera aadhaar', 'meri pehchaan'] },
  ],
  income_tax_pan: [
    { id: 'income_tax_dept', patterns: ['income tax department', 'govt. of india', 'government of india'] },
    { id: 'permanent_account_number', patterns: ['permanent account number', 'permanent account number card'] },
  ],
  protean_pan: [
    { id: 'protean', patterns: ['protean'] },
    { id: 'nsdl', patterns: ['nsdl', 'national securities depository'] },
  ],
  uti_pan: [
    { id: 'utiitsl', patterns: ['utiitsl', 'uti infrastructure technology'] },
  ],
  eci_voter: [
    { id: 'eci', patterns: ['election commission of india', 'eci'] },
    { id: 'epic', patterns: ['electoral photo identity card', 'epic', 'e-epic'] },
  ],
  parivahan_dl: [
    { id: 'driving_licence', patterns: ['driving licence', 'driving license'] },
    { id: 'transport', patterns: ['ministry of road transport', 'transport department', 'parivahan', 'sarathi'] },
  ],
  abha: [
    { id: 'abha', patterns: ['abha', 'ayushman bharat health account'] },
    { id: 'abdm', patterns: ['abdm', 'ayushman bharat digital mission', 'national health authority'] },
  ],
  ayushman: [
    { id: 'pmjay', patterns: ['pm-jay', 'pmjay', 'pradhan mantri jan arogya', 'ayushman bharat'] },
    { id: 'nha', patterns: ['national health authority'] },
  ],
  eshram: [
    { id: 'eshram', patterns: ['e-shram', 'eshram', 'shram'] },
    { id: 'mo labour', patterns: ['ministry of labour', 'labour and employment', 'nduw'] },
  ],
  uan: [
    { id: 'uan', patterns: ['universal account number', 'uan'] },
    { id: 'epfo', patterns: ['epfo', 'employees provident fund'] },
  ],
  udid: [
    { id: 'udid', patterns: ['unique disability id', 'udid', 'disability certificate'] },
    { id: 'depwd', patterns: ['department of empowerment of persons with disabilities', 'swavlamban'] },
  ],
  apaar: [
    { id: 'apaar', patterns: ['apaar', 'automated permanent academic account registry'] },
    { id: 'abc', patterns: ['academic bank of credits', 'abc id'] },
  ],
  pmkisan: [
    { id: 'pmkisan', patterns: ['pm-kisan', 'pm kisan', 'pradhan mantri kisan'] },
  ],
  bocw: [
    { id: 'bocw', patterns: ['bocw', 'building and other construction worker', 'labour card', 'labour welfare board', 'shramik'] },
  ],
};

export const CATEGORY_MARKERS = {
  aadhaar: [
    ...ISSUER_MARKERS.uidai,
    { id: 'dob', patterns: ['dob', 'year of birth', 'date of birth'] },
    { id: 'gender', patterns: ['male', 'female'] },
  ],
  pan: [
    ...ISSUER_MARKERS.income_tax_pan,
    ...ISSUER_MARKERS.protean_pan,
    ...ISSUER_MARKERS.uti_pan,
    { id: 'pan_number_label', patterns: ['permanent account number'] },
  ],
  voter: [
    ...ISSUER_MARKERS.eci_voter,
    { id: 'epic_no', patterns: ['epic no', 'elector', 'assembly constituency'] },
  ],
  dl: [
    ...ISSUER_MARKERS.parivahan_dl,
    { id: 'dl_no', patterns: ['dl no', 'licence no', 'license no', 'date of issue'] },
  ],
  ayushman: [
    ...ISSUER_MARKERS.ayushman,
    { id: 'pmjay_card', patterns: ['pmjay', 'ayushman card'] },
  ],
  abha: [
    ...ISSUER_MARKERS.abha,
    { id: 'abha_number', patterns: ['abha number', 'health id'] },
  ],
  apaar: [
    ...ISSUER_MARKERS.apaar,
    { id: 'student', patterns: ['student', 'school'] },
  ],
  pmjay: [
    ...ISSUER_MARKERS.ayushman,
  ],
  health10lakh: [
    { id: 'health_scheme', patterns: ['chiranjeevi', 'health card', 'sehat', 'swasthya'] },
  ],
  eshram: [
    ...ISSUER_MARKERS.eshram,
    { id: 'uan_label', patterns: ['uan', 'universal account number'] },
  ],
  uan: [
    ...ISSUER_MARKERS.uan,
  ],
  udid: [
    ...ISSUER_MARKERS.udid,
  ],
  kisan: [
    ...ISSUER_MARKERS.pmkisan,
    { id: 'kisan', patterns: ['kisan', 'farmer'] },
  ],
  labour: [
    ...ISSUER_MARKERS.bocw,
  ],
};
