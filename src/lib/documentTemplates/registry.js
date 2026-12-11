/**
 * Central template registry.
 *
 * Geometry is PRELIMINARY (existing heuristic profiles) unless marked verified.
 * Do not treat synthetic-tested as official real-PDF verification.
 */

const A4 = { widthPt: 595.276, heightPt: 841.89, orientation: 'portrait' };

function v(category, issuer, id, version, opts) {
  return {
    id,
    category,
    issuer,
    version,
    source: opts.source || { url: null, sampleType: 'unknown' },
    page: {
      expectedWidthPt: opts.expectedWidthPt ?? A4.widthPt,
      expectedHeightPt: opts.expectedHeightPt ?? A4.heightPt,
      orientation: opts.orientation ?? 'portrait',
      tolerance: opts.tolerance ?? 0.08,
    },
    matching: {
      requiredMarkers: opts.requiredMarkers || [],
      optionalMarkers: opts.optionalMarkers || [],
      issuerMarkers: opts.issuerMarkers || [],
      negativeMarkers: opts.negativeMarkers || [],
      pageCount: opts.pageCount || [1],
      aspectRatio: opts.aspectRatio || [A4.widthPt / A4.heightPt - 0.02, A4.widthPt / A4.heightPt + 0.02],
    },
    layout: {
      sides: opts.sides || 'front-back',
      arrangement: opts.arrangement || 'side-by-side',
      band: opts.band || 'unknown', // top/middle/bottom/full
      existingProfileId: opts.existingProfileId || category,
      variantName: opts.variantName || id,
      crop: opts.crop || null, // {front:{x,y,w,h}, back:{x,y,w,h}} normalized
    },
    confidenceThreshold: opts.confidenceThreshold ?? 0.55,
    status: opts.status || 'implemented',
    testFixtures: opts.testFixtures || [],
    notes: opts.notes || '',
  };
}

export const DOCUMENT_TEMPLATES = [
  // ===================== AADHAAR (UIDAI) =====================
  // Geometry is CR80-aspect-correct for A4 portrait (210x297mm).
  // Card physical: 85.6x53.98mm. With ~5mm proportional safety padding:
  //   w = 95.6/210 = 0.4552, h = 60.29/297 = 0.2030 (aspect 1.586 = CR80).
  // X positions center the two side-by-side cutouts with ~4mm gap.
  // Status is "synthetic-tested" only for layouts covered by synthetic fixtures;
  // real UIDAI e-Aadhaar PDF verification is still required (no real samples stored).
  v('aadhaar', 'UIDAI', 'aadhaar.uidai.eaadhaar.bottom.v1', 'e-Aadhaar bottom cutout v1 (CR80-calibrated)', {
    source: { url: 'https://uidai.gov.in/en/my-aadhaar/get-aadhaar.html', sampleType: 'synthetic', note: 'Public UIDAI e-Aadhaar layout (bottom cutout, front+back side-by-side). Geometry CR80-correct; verified against synthetic fixture; NOT verified against real user PDF.' },
    requiredMarkers: [],
    optionalMarkers: ['aadhaar', 'unique identification authority of india', 'uidai', 'mera aadhaar', 'meri pehchaan', 'government of india'],
    issuerMarkers: ['uidai', 'unique identification authority of india'],
    pageCount: [1],
    sides: 'front-back',
    arrangement: 'side-by-side',
    band: 'bottom',
    existingProfileId: 'aadhaar',
    variantName: 'eaadhaar-bottom-v1',
    crop: { front: { x: 0.035, y: 0.690, w: 0.455, h: 0.203 }, back: { x: 0.510, y: 0.690, w: 0.455, h: 0.203 } },
    confidenceThreshold: 0.55,
    status: 'synthetic-tested',
    testFixtures: ['tests/fixtures/aadhaar_style_synthetic.pdf', 'tests/fixtures/aadhaar_bottom_v1_synthetic.pdf'],
    notes: 'Common e-Aadhaar bottom cutout. CR80-aspect-correct with safety padding; content-preservation validator expands if needed. Needs real e-Aadhaar PDF calibration for production confidence.',
  }),
  v('aadhaar', 'UIDAI', 'aadhaar.uidai.eaadhaar.bottom.v2', 'e-Aadhaar bottom cutout v2 (CR80-calibrated)', {
    source: { url: 'https://uidai.gov.in/', sampleType: 'synthetic', note: 'Lower bottom-cutout position variant. Geometry CR80-correct; synthetic-tested only.' },
    optionalMarkers: ['aadhaar', 'unique identification authority of india', 'uidai', 'mera aadhaar', 'meri pehchaan'],
    issuerMarkers: ['uidai', 'unique identification authority of india'],
    pageCount: [1],
    sides: 'front-back',
    arrangement: 'side-by-side',
    band: 'bottom',
    existingProfileId: 'aadhaar',
    variantName: 'eaadhaar-bottom-v2',
    crop: { front: { x: 0.035, y: 0.720, w: 0.455, h: 0.203 }, back: { x: 0.510, y: 0.720, w: 0.455, h: 0.203 } },
    confidenceThreshold: 0.55,
    status: 'synthetic-tested',
    testFixtures: ['tests/fixtures/aadhaar_bottom_v2_synthetic.pdf'],
    notes: 'Lower bottom-cutout position. CR80-correct. Needs real e-Aadhaar PDF calibration.',
  }),
  v('aadhaar', 'UIDAI', 'aadhaar.uidai.eaadhaar.bottom.v3', 'e-Aadhaar bottom cutout v3 (CR80-calibrated)', {
    source: { url: 'https://uidai.gov.in/', sampleType: 'synthetic', note: 'Higher bottom-cutout position variant. Geometry CR80-correct; synthetic-tested only.' },
    optionalMarkers: ['aadhaar', 'uidai', 'unique identification authority of india'],
    issuerMarkers: ['uidai', 'unique identification authority of india'],
    pageCount: [1],
    sides: 'front-back',
    arrangement: 'side-by-side',
    band: 'bottom',
    existingProfileId: 'aadhaar',
    variantName: 'eaadhaar-bottom-v3',
    crop: { front: { x: 0.035, y: 0.655, w: 0.455, h: 0.203 }, back: { x: 0.510, y: 0.655, w: 0.455, h: 0.203 } },
    confidenceThreshold: 0.55,
    status: 'synthetic-tested',
    testFixtures: ['tests/fixtures/aadhaar_bottom_v3_synthetic.pdf'],
    notes: 'Higher bottom-cutout position. CR80-correct. Needs real e-Aadhaar PDF calibration.',
  }),
  v('aadhaar', 'UIDAI', 'aadhaar.uidai.eaadhaar.mid.v1', 'e-Aadhaar middle layout v1 (CR80-calibrated)', {
    source: { url: 'https://uidai.gov.in/', sampleType: 'synthetic', note: 'Middle-band card layout variant (older/alternate formats). Geometry CR80-correct; synthetic-tested only.' },
    optionalMarkers: ['aadhaar', 'uidai', 'unique identification authority of india'],
    issuerMarkers: ['uidai', 'unique identification authority of india'],
    pageCount: [1],
    sides: 'front-back',
    arrangement: 'side-by-side',
    band: 'middle',
    existingProfileId: 'aadhaar',
    variantName: 'eaadhaar-mid-v1',
    crop: { front: { x: 0.035, y: 0.430, w: 0.455, h: 0.203 }, back: { x: 0.510, y: 0.430, w: 0.455, h: 0.203 } },
    confidenceThreshold: 0.55,
    status: 'synthetic-tested',
    testFixtures: ['tests/fixtures/aadhaar_mid_v1_synthetic.pdf'],
    notes: 'Middle-position layout. CR80-correct. Needs real sample calibration.',
  }),
  v('aadhaar', 'UIDAI', 'aadhaar.uidai.masked.top.v1', 'Aadhaar masked/top layout v1 (CR80-calibrated)', {
    source: { url: 'https://myaadhaar.uidai.gov.in/', sampleType: 'synthetic', note: 'Top-band layout (masked/alternate). Geometry CR80-correct; synthetic-tested only. Masked values must remain masked.' },
    optionalMarkers: ['aadhaar', 'uidai', 'masked aadhaar', 'unique identification authority of india', 'masked'],
    issuerMarkers: ['uidai', 'unique identification authority of india'],
    pageCount: [1],
    sides: 'front-back',
    arrangement: 'side-by-side',
    band: 'top',
    existingProfileId: 'aadhaar',
    variantName: 'eaadhaar-top-v1-masked',
    crop: { front: { x: 0.035, y: 0.095, w: 0.455, h: 0.203 }, back: { x: 0.510, y: 0.095, w: 0.455, h: 0.203 } },
    confidenceThreshold: 0.55,
    status: 'synthetic-tested',
    testFixtures: ['tests/fixtures/aadhaar_top_masked_synthetic.pdf'],
    notes: 'Top-position/masked layout. CR80-correct. Must preserve masked format exactly. Needs real sample calibration.',
  }),

  // ===================== PAN (multiple issuers) =====================
  v('pan', 'Protean (NSDL e-Gov)', 'pan.protean.v1', 'Protean/NSDL e-PAN layout v1 (preliminary)', {
    source: { url: 'https://www.protean-tinpan.com/', sampleType: 'unknown', note: 'Protean (formerly NSDL) PAN services; public layout examples vary.' },
    requiredMarkers: [],
    optionalMarkers: ['income tax department', 'permanent account number', 'govt. of india', 'government of india'],
    issuerMarkers: ['protean', 'nsdl', 'tinpan'],
    negativeMarkers: ['utiitsl'],
    pageCount: [1],
    band: 'top',
    crop: { front: { x: 0.035, y: 0.095, w: 0.455, h: 0.175 }, back: { x: 0.515, y: 0.095, w: 0.455, h: 0.175 } },
    confidenceThreshold: 0.58,
    status: 'needs-samples',
    notes: 'Distinguishable by Protean/NSDL markers when present.',
  }),
  v('pan', 'UTIITSL', 'pan.utiitsl.v1', 'UTIITSL e-PAN layout v1 (preliminary)', {
    source: { url: 'https://www.pan.utiitsl.com/', sampleType: 'unknown' },
    optionalMarkers: ['income tax department', 'permanent account number', 'govt. of india'],
    issuerMarkers: ['utiitsl', 'uti infrastructure'],
    negativeMarkers: ['protean', 'nsdl'],
    pageCount: [1],
    band: 'top',
    crop: { front: { x: 0.035, y: 0.120, w: 0.455, h: 0.175 }, back: { x: 0.515, y: 0.120, w: 0.455, h: 0.175 } },
    confidenceThreshold: 0.58,
    status: 'needs-samples',
    notes: 'Distinguishable by UTIITSL markers when present.',
  }),
  v('pan', 'Income Tax Department (Instant e-PAN)', 'pan.incometax.instant.v1', 'Income Tax Instant e-PAN layout v1 (preliminary)', {
    source: { url: 'https://www.incometax.gov.in/', sampleType: 'unknown', note: 'Instant e-PAN via e-filing portal; layout can differ from Protean/UTIITSL.' },
    optionalMarkers: ['income tax department', 'permanent account number', 'instant e-pan', 'e-pan'],
    issuerMarkers: ['income tax department', 'incometax'],
    negativeMarkers: [],
    pageCount: [1],
    band: 'top',
    crop: { front: { x: 0.035, y: 0.060, w: 0.455, h: 0.180 }, back: { x: 0.515, y: 0.060, w: 0.455, h: 0.180 } },
    confidenceThreshold: 0.55,
    status: 'needs-samples',
    notes: 'Instant e-PAN variant. Needs real sample calibration.',
  }),

  // ===================== VOTER / EPIC =====================
  v('voter', 'Election Commission of India', 'voter.eci.epic.v1', 'e-EPIC layout v1 (preliminary)', {
    source: { url: 'https://voters.eci.gov.in/', sampleType: 'synthetic', note: 'ECI e-EPIC portal; synthetic test fixture only.' },
    optionalMarkers: ['election commission of india', 'elector photo identity card', 'epic', 'e-epic', 'electoral registration officer'],
    issuerMarkers: ['election commission of india', 'eci'],
    pageCount: [1],
    band: 'top',
    crop: { front: { x: 0.035, y: 0.055, w: 0.455, h: 0.185 }, back: { x: 0.515, y: 0.055, w: 0.455, h: 0.185 } },
    status: 'synthetic-tested',
    testFixtures: ['tests/fixtures/epic_style_synthetic.pdf'],
  }),
  v('voter', 'Election Commission of India', 'voter.eci.epic.v2', 'e-EPIC layout v2 (preliminary)', {
    source: { url: 'https://voters.eci.gov.in/', sampleType: 'unknown' },
    optionalMarkers: ['election commission of india', 'epic', 'e-epic'],
    issuerMarkers: ['election commission of india', 'eci'],
    pageCount: [1],
    band: 'top',
    crop: { front: { x: 0.035, y: 0.090, w: 0.455, h: 0.180 }, back: { x: 0.515, y: 0.090, w: 0.455, h: 0.180 } },
    status: 'needs-samples',
  }),
  v('voter', 'Election Commission of India', 'voter.eci.epic.v3', 'e-EPIC layout v3 (preliminary)', {
    source: { url: 'https://voters.eci.gov.in/', sampleType: 'unknown' },
    optionalMarkers: ['election commission of india', 'epic', 'e-epic'],
    issuerMarkers: ['election commission of india', 'eci'],
    pageCount: [1],
    band: 'middle-top',
    crop: { front: { x: 0.035, y: 0.150, w: 0.455, h: 0.180 }, back: { x: 0.515, y: 0.150, w: 0.455, h: 0.180 } },
    status: 'needs-samples',
  }),

  // ===================== DRIVING LICENCE =====================
  v('dl', 'Parivahan / State Transport', 'dl.parivahan.v1', 'Driving Licence layout v1 (preliminary)', {
    source: { url: 'https://parivahan.gov.in/', sampleType: 'unknown' },
    optionalMarkers: ['driving licence', 'driving license', 'union of india', 'transport department', 'date of issue', 'valid till'],
    issuerMarkers: ['parivahan', 'transport', 'driving licence', 'driving license'],
    pageCount: [1],
    band: 'top',
    crop: { front: { x: 0.035, y: 0.080, w: 0.455, h: 0.180 }, back: { x: 0.515, y: 0.080, w: 0.455, h: 0.180 } },
    status: 'needs-samples',
  }),
  v('dl', 'Parivahan / State Transport', 'dl.parivahan.v2', 'Driving Licence layout v2 (preliminary)', {
    source: { url: 'https://sarathi.parivahan.gov.in/', sampleType: 'unknown' },
    optionalMarkers: ['driving licence', 'driving license', 'transport', 'dl no'],
    issuerMarkers: ['parivahan', 'transport', 'driving licence'],
    pageCount: [1],
    band: 'top',
    crop: { front: { x: 0.035, y: 0.120, w: 0.455, h: 0.175 }, back: { x: 0.515, y: 0.120, w: 0.455, h: 0.175 } },
    status: 'needs-samples',
  }),
];

// Append remaining templates
const REMAINING_TEMPLATES = [
  // ===================== AYUSHMAN / PMJAY =====================
  v('ayushman', 'National Health Authority (PM-JAY)', 'ayushman.pmjay.v1', 'Ayushman Bharat PM-JAY layout v1 (preliminary)', {
    source: { url: 'https://beneficiary.nha.gov.in/', sampleType: 'unknown' },
    optionalMarkers: ['ayushman bharat', 'pm-jay', 'pmjay', 'pradhan mantri jan arogya', 'national health authority'],
    issuerMarkers: ['pmjay', 'ayushman', 'national health authority'],
    pageCount: [1],
    band: 'top',
    crop: { front: { x: 0.035, y: 0.090, w: 0.455, h: 0.180 }, back: { x: 0.515, y: 0.090, w: 0.455, h: 0.180 } },
    status: 'needs-samples',
  }),
  v('ayushman', 'National Health Authority (PM-JAY)', 'ayushman.pmjay.v2', 'Ayushman Bharat PM-JAY layout v2 (preliminary)', {
    source: { url: 'https://nha.gov.in/', sampleType: 'unknown' },
    optionalMarkers: ['ayushman bharat', 'pmjay', 'pm-jay'],
    issuerMarkers: ['pmjay', 'ayushman'],
    pageCount: [1],
    band: 'top',
    crop: { front: { x: 0.035, y: 0.140, w: 0.455, h: 0.175 }, back: { x: 0.515, y: 0.140, w: 0.455, h: 0.175 } },
    status: 'needs-samples',
  }),

  // ===================== ABHA =====================
  v('abha', 'NHA / ABDM', 'abha.abdm.v1', 'ABHA card layout v1 (preliminary)', {
    source: { url: 'https://abha.abdm.gov.in/', sampleType: 'unknown', note: 'ABHA card download available from official ABHA portal after login.' },
    optionalMarkers: ['abha', 'ayushman bharat health account', 'abha number', 'abdm', 'national health authority'],
    issuerMarkers: ['abha', 'abdm', 'national health authority'],
    pageCount: [1],
    band: 'top',
    crop: { front: { x: 0.035, y: 0.080, w: 0.455, h: 0.180 }, back: { x: 0.515, y: 0.080, w: 0.455, h: 0.180 } },
    status: 'needs-samples',
  }),
  v('abha', 'NHA / ABDM', 'abha.abdm.v2', 'ABHA card layout v2 (preliminary)', {
    source: { url: 'https://abha.abdm.gov.in/', sampleType: 'unknown' },
    optionalMarkers: ['abha', 'ayushman bharat health account', 'health id'],
    issuerMarkers: ['abha', 'abdm'],
    pageCount: [1],
    band: 'top',
    crop: { front: { x: 0.035, y: 0.140, w: 0.455, h: 0.175 }, back: { x: 0.515, y: 0.140, w: 0.455, h: 0.175 } },
    status: 'needs-samples',
  }),

  // ===================== APAAR / ABC =====================
  v('apaar', 'Ministry of Education / APAAR', 'apaar.abc.v1', 'APAAR/ABC ID layout v1 (preliminary)', {
    source: { url: 'https://apaar.education.gov.in/', sampleType: 'unknown', note: 'APAAR/ABC issuance may involve institutional/DigiLocker flows.' },
    optionalMarkers: ['apaar', 'automated permanent academic account registry', 'abc id', 'academic bank of credits'],
    issuerMarkers: ['apaar', 'abc', 'academic bank of credits'],
    pageCount: [1],
    band: 'top',
    crop: { front: { x: 0.035, y: 0.100, w: 0.455, h: 0.180 }, back: { x: 0.515, y: 0.100, w: 0.455, h: 0.180 } },
    status: 'needs-samples',
  }),

  // ===================== PMJAY (separate card type in app) =====================
  v('pmjay', 'National Health Authority (PM-JAY)', 'pmjay.nha.v1', 'PMJAY card layout v1 (preliminary)', {
    source: { url: 'https://beneficiary.nha.gov.in/', sampleType: 'unknown' },
    optionalMarkers: ['pm-jay', 'pmjay', 'pradhan mantri jan arogya', 'ayushman bharat'],
    issuerMarkers: ['pmjay', 'national health authority'],
    pageCount: [1],
    band: 'top',
    crop: { front: { x: 0.035, y: 0.090, w: 0.455, h: 0.180 }, back: { x: 0.515, y: 0.090, w: 0.455, h: 0.180 } },
    status: 'needs-samples',
    notes: 'Separate app category from Ayushman; templates overlap may occur.',
  }),

  // ===================== 10 Lakh / State Health =====================
  v('health10lakh', 'State Health Scheme', 'health10lakh.state.v1', 'State 10-lakh health card layout v1 (preliminary)', {
    source: { url: null, sampleType: 'unknown', note: 'State-specific scheme (e.g., Chiranjeevi/Mukhyamantri schemes vary by state).' },
    optionalMarkers: ['chiranjeevi', 'health card', 'sehat', 'swasthya', 'mukhyamantri', 'ayushman'],
    issuerMarkers: ['health card', 'chiranjeevi', 'sehat'],
    pageCount: [1],
    band: 'top',
    crop: { front: { x: 0.035, y: 0.090, w: 0.455, h: 0.180 }, back: { x: 0.515, y: 0.090, w: 0.455, h: 0.180 } },
    status: 'needs-samples',
    notes: 'State-specific; requires real state samples for verification.',
  }),

  // ===================== E-SHRAM =====================
  v('eshram', 'Ministry of Labour & Employment', 'eshram.mo labour.v1', 'e-Shram card layout v1 (preliminary)', {
    source: { url: 'https://eshram.gov.in/', sampleType: 'unknown' },
    optionalMarkers: ['e-shram', 'eshram', 'ministry of labour', 'unorganised worker', 'nduw', 'uan'],
    issuerMarkers: ['eshram', 'e-shram', 'ministry of labour'],
    pageCount: [1],
    band: 'top',
    crop: { front: { x: 0.035, y: 0.080, w: 0.455, h: 0.185 }, back: { x: 0.515, y: 0.080, w: 0.455, h: 0.185 } },
    status: 'needs-samples',
  }),
  v('eshram', 'Ministry of Labour & Employment', 'eshram.mo labour.v2', 'e-Shram card layout v2 (preliminary)', {
    source: { url: 'https://eshram.gov.in/', sampleType: 'unknown' },
    optionalMarkers: ['e-shram', 'eshram', 'ministry of labour'],
    issuerMarkers: ['eshram', 'e-shram'],
    pageCount: [1],
    band: 'top',
    crop: { front: { x: 0.035, y: 0.140, w: 0.455, h: 0.180 }, back: { x: 0.515, y: 0.140, w: 0.455, h: 0.180 } },
    status: 'needs-samples',
  }),

  // ===================== UAN / EPFO =====================
  v('uan', 'EPFO', 'uan.epfo.v1', 'UAN/EPFO card layout v1 (preliminary)', {
    source: { url: 'https://www.epfindia.gov.in/', sampleType: 'unknown' },
    optionalMarkers: ['universal account number', 'uan', 'epfo', 'employees provident fund'],
    issuerMarkers: ['epfo', 'universal account number', 'uan'],
    pageCount: [1],
    band: 'top',
    crop: { front: { x: 0.035, y: 0.100, w: 0.455, h: 0.175 }, back: { x: 0.515, y: 0.100, w: 0.455, h: 0.175 } },
    status: 'needs-samples',
  }),

  // ===================== UDID =====================
  v('udid', 'DEPwD', 'udid.depwd.v1', 'UDID disability card layout v1 (preliminary)', {
    source: { url: 'https://swavlambancard.gov.in/', sampleType: 'unknown' },
    optionalMarkers: ['unique disability id', 'udid', 'disability', 'department of empowerment of persons with disabilities', 'swavlamban'],
    issuerMarkers: ['udid', 'swavlamban', 'disability'],
    pageCount: [1],
    band: 'top',
    crop: { front: { x: 0.035, y: 0.080, w: 0.455, h: 0.185 }, back: { x: 0.515, y: 0.080, w: 0.455, h: 0.185 } },
    status: 'needs-samples',
  }),

  // ===================== KISAN =====================
  v('kisan', 'PM-KISAN / State Agriculture', 'kisan.pmkisan.v1', 'Kisan/PM-KISAN card layout v1 (preliminary)', {
    source: { url: 'https://pmkisan.gov.in/', sampleType: 'unknown', note: 'Kisan card formats vary by state/scheme; PM-KISAN is not the same as KCC.' },
    optionalMarkers: ['pm-kisan', 'pm kisan', 'kisan', 'farmer', 'pradhan mantri kisan'],
    issuerMarkers: ['pm-kisan', 'kisan', 'farmer'],
    pageCount: [1],
    band: 'top',
    crop: { front: { x: 0.035, y: 0.100, w: 0.455, h: 0.180 }, back: { x: 0.515, y: 0.100, w: 0.455, h: 0.180 } },
    status: 'needs-samples',
  }),

  // ===================== LABOUR / BOCW =====================
  v('labour', 'State Labour / BOCW Board', 'labour.bocw.v1', 'Labour/BOCW card layout v1 (preliminary)', {
    source: { url: null, sampleType: 'unknown', note: 'State-specific; no single universal portal/layout.' },
    optionalMarkers: ['bocw', 'building and other construction', 'labour card', 'labour welfare', 'shramik', 'majdoor'],
    issuerMarkers: ['bocw', 'labour welfare', 'construction worker'],
    pageCount: [1],
    band: 'top',
    crop: { front: { x: 0.035, y: 0.090, w: 0.455, h: 0.180 }, back: { x: 0.515, y: 0.090, w: 0.455, h: 0.180 } },
    status: 'needs-samples',
  }),
  v('labour', 'State Labour / BOCW Board', 'labour.bocw.v2', 'Labour/BOCW card layout v2 (preliminary)', {
    source: { url: null, sampleType: 'unknown', note: 'State-specific variant.' },
    optionalMarkers: ['bocw', 'labour', 'shramik', 'laal kapi', 'majdoor card'],
    issuerMarkers: ['labour', 'bocw', 'shramik'],
    pageCount: [1],
    band: 'top',
    crop: { front: { x: 0.035, y: 0.140, w: 0.455, h: 0.175 }, back: { x: 0.515, y: 0.140, w: 0.455, h: 0.175 } },
    status: 'needs-samples',
  }),
];

// Merge (we used two arrays for readability)
for (const t of REMAINING_TEMPLATES) DOCUMENT_TEMPLATES.push(t);

export const TEMPLATE_BY_ID = Object.fromEntries(DOCUMENT_TEMPLATES.map((t) => [t.id, t]));

export function getTemplatesForCategory(category) {
  return DOCUMENT_TEMPLATES.filter((t) => t.category === category);
}

export function getAllCategories() {
  return Array.from(new Set(DOCUMENT_TEMPLATES.map((t) => t.category)));
}

export function getTemplateStats() {
  const byCategory = {};
  for (const t of DOCUMENT_TEMPLATES) {
    byCategory[t.category] = (byCategory[t.category] || 0) + 1;
  }
  return {
    totalTemplates: DOCUMENT_TEMPLATES.length,
    totalCategories: Object.keys(byCategory).length,
    byCategory,
  };
}
