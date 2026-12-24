// Copyright (c) 2026 Manish Jani, Doctors Imaging Group, Gainesville, FL. All rights reserved. Not licensed for use, copying or changes without written permission.
/* DIG Ledger — exam matching and worklist parsing.
   Pure functions, no DOM. Shared by the app and the test script. */
(function (root) {
  'use strict';

  // Point values from the department chart (Nov 2026 revision).
  // key -> [points, label]. The app lets the user edit these numbers.
  const DEFAULT_POINTS = {
    xray: [1, 'Xray'],
    us_dvt: [1, 'US DVT / venous / vein mapping'],
    us_aorta: [1, 'US Aorta'],
    nm_lympho: [1, 'NM Lymphoscintigraphy'],
    nm_gastric: [1, 'NM Gastric emptying'],
    or_fluoro: [1, 'OR Fluoro'],
    ct_orbits_metal: [1, 'CT Orbits for metal'],
    mammo_addendum_self: [1, 'Mammo addendum (self)'],
    mm_post_biopsy: [1, 'MM Post biopsy'],

    xray_bilat: [2, 'Xray bilateral'],
    ct_head: [2, 'CT Head'],
    us_body: [2, 'US Body'],
    us_breast: [2, 'US Breast one side'],
    us_breast_bi: [4, 'US Breast both sides'],
    us_breast_linked_uni: [12, 'US Breast one side + linked diag mammo'],
    us_breast_linked_bi: [14, 'US Breast both sides + linked diag mammo'],
    nm_general: [2, 'Nuc Med'],
    ct_calcium: [2, 'CT Cardiac calcium score'],

    xray_bone_survey: [3, 'Xray Bone survey'],
    ct_spine: [3, 'CT Spine'],
    ct_pelvis: [3, 'CT Pelvis'],
    ct_face: [3, 'CT Face / Sinus'],
    ct_orbits: [3, 'CT Orbits'],
    ct_head_perfusion: [3, 'CT Head perfusion'],
    ct_head_wwo: [3, 'CT Head W/ and W/O'],
    ct_ext_wo: [3, 'CT Extremity/joint W/O contrast, no hardware'],
    us_thyroid: [3, 'US Thyroid'],
    us_pelvis: [3, 'US Pelvis'],
    us_ob: [3, 'US Pregnancy / OB'],
    us_scrotum: [3, 'US Scrotum'],
    us_arterial: [3, 'US Arterial'],
    ct_stroke: [3, 'Stroke CT'],
    fluoro_pa: [3, 'Fluoro done by PA'],

    mammo_screening: [4, 'Screening mammo'],
    mammo_addendum_other: [4, 'Mammo addendum (another)'],

    ct_chest: [5, 'CT Chest'],
    ct_lung_screening: [5, 'CT Lung screening (low dose)'],
    ct_abd: [5, 'CT Abd'],
    ct_abd_pelv: [5, 'CT Abd & Pelv'],
    ct_pe: [5, 'CT PE'],
    ct_neck: [5, 'CT Neck'],
    ct_tevar_chest: [5, 'TEVAR (chest only)'],
    ct_myelo: [5, 'CT Myelogram'],
    ct_ext_wc: [5, 'CT Extremity/joint W/ contrast, or hardware'],
    mr_wo: [5, 'MR Body/Brain/Joint/Spine W/O'],
    mra_neck_wo: [5, 'MR Angio Neck (W/, W/O or both)'],
    mra_head: [5, 'MR Angio Head'],
    mrv_brain: [5, 'MR Venogram Brain (MRV)'],
    cta_head: [5, 'CT Angio Head'],
    cta_neck: [5, 'CT Angio Neck'],
    mr_orbits_face_neck_wc: [5, 'MR Orbits/Face/Neck W/'],
    mr_iac: [5, 'MR IAC W/ or W/O'],
    mr_iac_wwo: [7, 'MR IAC W/ and W/O'],
    mr_orbits_face_neck_wwo: [7, 'MR Orbits/Face/Neck W/ and W/O'],
    mr_brain_wc: [5, 'MR Brain W/ contrast only'],
    fluoro_physician: [5, 'Fluoro by physician (incl. read)'],
    nm_special: [5, 'NM Octreoscan / Renal flow / Renal Lasix / Gallium'],
    para_thora: [5, 'Paracentesis / Thoracentesis'],

    ct_abd_wwo: [7, 'CT Abd W/ and W/O'],
    ct_abd_pelv_wwo: [7, 'CT Abd & Pelv W/ and W/O'],
    ct_urogram: [7, 'CT Urogram'],
    ct_orbits_wwo: [7, 'CT Orbits W/ and W/O'],
    ct_spine_wwo: [7, 'CT Spine W/ and W/O'],
    ct_hires_chest: [7, 'Hi-res Chest CT'],
    ct_ext_wwo: [7, 'CT Extremity/joint W/ and W/O'],
    cta_abd_pelv: [7, 'CTA Abd/Pelv'],
    cta_gi_bleed: [7, 'CTA GI bleed'],
    cta_watchman: [7, 'CTA Watchman'],
    mammo_diagnostic: [10, 'MG Diagnostic'],
    mr_brain_wwo: [7, 'MR Brain W/ and W/O'],
    mr_spine_wwo: [7, 'MR Spine W/ and W/O'],
    mr_brach_plex: [7, 'MR Brachial plexus'],
    mr_abd_wwo: [7, 'MR Abd W/ and W/O'],
    mr_joint_wwo: [7, 'MR Joint W/ and W/O'],
    ct_iac: [7, 'CT IAC W/ or W/O'],
    arthrogram: [7, 'CT/MR Arthrogram'],

    ct_iac_wwo: [10, 'CT IAC W/ and W/O'],
    cta_aorta: [10, 'CTA Aorta'],
    cta_cap: [10, 'CTA Chest/Abd/Pelv'],
    cta_coronary: [10, 'CTA Coronary arteries'],
    cta_head_neck: [10, 'CTA Head and Neck'],
    mr_breast: [10, 'MR Breast'],
    mr_pelvis: [10, 'MR Pelvic soft tissue / Prostate / Rectum'],
    pet_ct: [10, 'PET CT'],
    us_procedure: [10, 'US Procedure'],

    ct_tevar_cap: [12, 'TEVAR (Chest/Abd/Pelv)'],
    ct_tavr: [12, 'CT TAVR'],
    // A CTA Chest and a CTA Abd/Pelv linked together (blue box) pay as a TAVR; the points follow
    // whatever CT TAVR is set to.
    cta_linked_pair: [12, 'CTA Chest + CTA Abd/Pelv linked (as TAVR)'],
    cta_linked_part: [0, 'Linked CTA, counted with its pair'],
    cta_runoff: [12, 'CTA Runoff'],

    ct_colonography: [15, 'CT Virtual colonography'],

    ct_guided: [20, 'CT Guided procedure'],
    mg_biopsy_loc: [20, 'MG Biopsy / Needle loc'],
    us_breast_biopsy: [20, 'US Breast biopsy'],
    path_addendum: [0, 'Pathology addendum'],

    mr_breast_biopsy: [25, 'MR Breast biopsy'],
  };

  // Normalize an exam description so OCR noise and RIS spelling variants match.
  function normalize(s) {
    let u = (' ' + String(s || '') + ' ').toUpperCase();
    u = u.replace(/[|‘’'"“”—–_~`]/g, ' ');
    u = u.replace(/HEAD\s*[\/I1L!]\s*BRAIN/g, 'HEAD BRAIN');
    u = u.replace(/\b[A-Z]{10,}\b/g, unglue).replace(/\b(LEFT|RIGHT|BILAT|LT|RT)(WO|W)\b/g, '$1 $2');
    u = u.replace(/\bCT\s*ANGIO(GRAM|GRAPHY)?\b/g, 'CTA');
    // OCR often glues the contrast code onto the body part: "BRAINW WO", "SPINEWO", "VENOGRAMW".
    u = u.replace(/\b(BRAIN|HEAD|NECK|FACE|ORBITS?|SINUS(?:ES)?|IACS?|PITUITARY|SPINE|CHEST|ABDOMEN|ABD|PELVIS|EXTREMITY|JOINT|KNEE|SHOULDER|HIP|ANKLE|WRIST|ELBOW|VENOGRAM|ANGIOGRAM|LEFT|RIGHT|BILAT|FOOT|FEMUR|TIBIA|FIBULA|HUMERUS|FOREARM|HAND|LEG)(W\s*\/?\s*O|W)(?=[\s\/&+]|$)/g, '$1 $2');
    u = u.replace(/\bW\s*\/?\s*(AND|&|\+)\s*W\s*\/?\s*O\b|\bWITH\s*(AND|&)\s*WITHOUT\b/g, ' WWO ');
    u = u.replace(/\bW{3,}O\b/g, ' WWO ');
    // A blurry "W WO" at the end of the name: two W-shaped bits, the second cut or smudged ("W W(",
    // "W WC", "W WE", "WW WO", "V VVWO", "WY W", "W W"). No exam name ends that way otherwise. A lone "WW" is
    // left alone: it may be a smudged "WO", and the reader can still pick.
    u = u.replace(/\s[WV][WVY]?\s+[WV]{1,3}[O0(CET]?\s*$/, ' WWO ');
    // "W WO", "W/WO", "W/W/O"
    u = u.replace(/\bW\s*\/?\s*W\s*\/?\s*O\b/g, ' WWO ');
    // Reversed order: "WO W", "WO/W", "W/O & W/", "WITHOUT AND WITH"
    u = u.replace(/\bW\s*\/?\s*O\s*(?:AND|&|\+|\/)?\s*W\b\s*\/?|\bWITHOUT\s*(?:AND|&)\s*WITH\b/g, ' WWO ');
    u = u.replace(/\bW\s*\/\s*O\b|\bWITHOUT\b/g, ' WO ');
    u = u.replace(/\bWO\s*\(?\s*C[O0]N(TRAST)?\b/g, ' WO ');
    // With contrast, however it's spelled: W CON, W/ CONTRAST, W IV CON, WITH IV CONTRAST, W CONT, W CN.
    u = u.replace(/\b(?:W|WITH)\s*\/?\s*\(?\s*(?:IV\s*)?(?:C[O0]N(?:T|TRAST)?|CN)\b/g, ' WC ');
    // A CT name cut off right after "W" (CT FOOT W): with contrast.
    u = u.replace(/^\s*(CT\b.*\S)\s+W\s*\/?\s*$/, ' $1 WC ');
    // Misread foot and tibia/fibula: F00T, FOQT, T1BIA, FIBUIA.
    u = u.replace(/\bF[O0Q][O0Q]T\b/g, 'FOOT').replace(/\bT[I1L]B[I1L]?A\b/g, 'TIBIA').replace(/\bF[I1L]BU[L1I]A\b/g, 'FIBULA');
    u = u.replace(/\bMRI\b/g, 'MR');
    u = u.replace(/\bMRA\b/g, 'MR MRA');
    u = u.replace(/\bMRV\b/g, 'MR MRV');
    u = u.replace(/\bLDCT\b/g, 'CT LDCT');
    // The worklist cuts "NECK" to "NEC" in long names ("CT ANGIO HEAD AND NEC W PERF").
    u = u.replace(/\bHEAD\s*(AND|&|\/|\+)?\s*NECK?\b/g, 'HEAD AND NECK');
    // Sometimes it cuts the name right after "AND" ("CT ANGIO HEAD AND", "CT ANGIO HEAD AND N W").
    // A dangling AND after HEAD can only be "and neck".
    u = u.replace(/\bHEAD\s*(?:AND|&|\+)\s*(?:NE?)?(?=\s*(?:$|(?:W|WO|WWO|WC|PERF\w*)\b))/g, 'HEAD AND NECK');
    // "CT STROKE ANGIO HEAD+NECK" is a CTA: the word STROKE sits between CT and ANGIO.
    u = u.replace(/\bCT\s+(STROKE|CODE\s*STROKE|STAT)\s+ANGIO(GRAM|GRAPHY)?\b/g, 'CTA $1');
    // VUC = vascular ultrasound on this worklist.
    u = u.replace(/\bVUC\b/g, 'US VUC');
    return u.replace(/\s+/g, ' ').trim();
  }

  const has = (u, re) => re.test(u);
  const WWO = /\bWWO\b/;
  const WC = /\bWC\b/;
  const CT = /\bCT\b/;
  const MR = /\bMR\b/;
  const US = /\b(US|ULTRASOUND)\b/;
  const MAMMO = /\b(MM|MG|MAMMO|MAMMOGRAM|TOMO)\b/;
  const EXT = /\b(EXTREM\w*|KNEE|ANKLE|FOOT|FEET|SHOULDER|ELBOW|WRIST|HAND|HIP|FEMUR|TIB\w*|FIB\w*|HUMER\w*|FOREARM|LEG|ARM|JOINT|FINGER|TOE|HEEL|CALCAN\w*|THUMB)\b/;

  // Returns {key} for a confident match, or {ask: reason} when the chart can't decide it.
  function classify(exam) {
    if (/^\s*UNREADABLE\b/i.test(exam)) return { ask: 'Couldn\'t read the exam name. Check this accession on the screen.' };
    const u = normalize(exam);
    if (!u) return { ask: 'No exam text' };

    // Procedures and biopsies first
    if (has(u, MR) && has(u, /BREAST/) && has(u, /BIOP/)) return { key: 'mr_breast_biopsy' };
    if (has(u, /PARACENT|THORACENT/)) return { key: 'para_thora' };
    if (has(u, CT) && has(u, /GUIDED|BIOP|DRAIN|ABLAT|ASPIR/)) return { key: 'ct_guided' };
    if (has(u, MAMMO) && has(u, /POST\s*-?\s*BIOP|POST\s*PROC/)) return { key: 'mm_post_biopsy' };
    if (has(u, /LOC\s*WIRE|WIRE\s*LOC|NEEDLE\s*LOC|LOCALIZ|STEREO/) || (has(u, MAMMO) && has(u, /BIOP/))) return { key: 'mg_biopsy_loc' };
    if (has(u, US) && has(u, /BREAST/) && has(u, /BIOP|\bBX\b|ASPIR|\bFNA\b/)) return { key: 'us_breast_biopsy' };
    if (has(u, US) && has(u, /BIOP|ASPIR|\bFNA\b|DRAIN|GUIDED|INJECT|PROCEDURE/)) return { key: 'us_procedure' };

    // Cardiac / vascular CT
    if (has(u, /COLONOGRAPH|VIRTUAL\s*COLON/)) return { key: 'ct_colonography' };
    if (has(u, /\bTAVR\b|\bTAVI\b/)) return { key: 'ct_tavr' };
    if (has(u, /\bTEVAR\b/)) return { key: has(u, /ABD|PELV/) ? 'ct_tevar_cap' : 'ct_tevar_chest' };
    if (has(u, /RUN\s*-?\s*OFF/)) return { key: 'cta_runoff' };
    // "CT ANGIO LE BILAT": both legs is the lower extremity runoff.
    if (has(u, /\bCTA\b|ANGIO/) && has(u, /\bB?LE\b|LOWER\s*EXT/) && has(u, /\bBI?LAT|\bBIL\b|\bBLE\b/)) return { key: 'cta_runoff' };
    if (has(u, /CORONARY|\bCCTA\b/)) return { key: 'cta_coronary' };
    if (has(u, /CALCIUM|\bCA\s*SCORE|CAC\b/)) return { key: 'ct_calcium' };
    if (has(u, /WATCHMAN|\bLAA\b|ATRIAL\s*APPEND/)) return { key: 'cta_watchman' };
    if (has(u, /GI\s*BLEED/)) return { key: 'cta_gi_bleed' };
    if (has(u, /\bCTA\b/)) {
      if (has(u, /CHEST/) && has(u, /ABD|PELV/)) return { key: 'cta_cap' };
      if (has(u, /AORT/)) return { key: 'cta_aorta' };
      // Head and neck together is 10; the neck alone is 5.
      if (has(u, /NECK/)) return { key: has(u, /HEAD|BRAIN|STROKE|\bCOW\b|WILLIS/) ? 'cta_head_neck' : 'cta_neck' };
      // Stroke CTA ("CT STROKE ANGIO") is the head and neck angiogram.
      if (has(u, /STROKE/)) return { key: 'cta_head_neck' };
      if (has(u, /HEAD|BRAIN|\bCOW\b|WILLIS/) && !has(u, /VENO/)) return { key: 'cta_head' };
      if (has(u, /ABD|PELV/)) return { key: 'cta_abd_pelv' };
      if (has(u, /CHEST|\bPE\b|PULM/)) return { key: 'ct_pe' };
      return { ask: 'CTA of this region is not on the chart' };
    }

    if (has(u, /\bPET\b/)) return { key: 'pet_ct' };
    if (has(u, /\bDXA\b|\bDEXA\b|BONE\s*DENSIT/)) return { ask: 'DEXA is not on the chart' };
    if (has(u, /ARTHRO/)) return { key: 'arthrogram' };

    // CT
    if (has(u, CT)) {
      if (has(u, /\bIACS?\b|INTERNAL\s*AUD/)) return { key: has(u, WWO) ? 'ct_iac_wwo' : 'ct_iac' };
      if (has(u, /UROGRAM|\bCTU\b/)) return { key: 'ct_urogram' };
      if (has(u, /HI\s*-?\s*RES|HIGH\s*RES|\bHRCT\b/)) return { key: 'ct_hires_chest' };
      if (has(u, /STROKE/)) return { key: 'ct_stroke' };
      if (has(u, /PERFUSION/)) return { key: 'ct_head_perfusion' };
      if (has(u, /MYELO/)) return { key: 'ct_myelo' };
      if (has(u, /CHEST/) && has(u, /ABD|PELV/)) return { ask: 'CT Chest/Abd/Pelv (non-angio) is not on the chart' };
      if (has(u, /ABD/) && has(u, /PELV/) || has(u, /STONE/)) return { key: has(u, WWO) ? 'ct_abd_pelv_wwo' : 'ct_abd_pelv' };
      if (has(u, /ABD/)) return { key: has(u, WWO) ? 'ct_abd_wwo' : 'ct_abd' };
      if (has(u, /\bPE\b|PULM\w*\s*EMBOL/)) return { key: 'ct_pe' };
      if (has(u, /LUNG|CHEST|THORAX/) && has(u, /SCREE\s*N|LOW\s*-?\s*DOSE|\bLDCT\b|\bLCS\b/)) return { key: 'ct_lung_screening' };
      if (has(u, /CHEST|THORAX/)) return { key: 'ct_chest' };
      if (has(u, /ORBIT/)) {
        if (has(u, /METAL|FOREIGN|\bFB\b|MRI\s*CLEAR|PRE\s*-?\s*MR/)) return { key: 'ct_orbits_metal' };
        return { key: has(u, WWO) ? 'ct_orbits_wwo' : 'ct_orbits' };
      }
      if (has(u, /SPINE|CERVICAL|THORACIC|LUMBAR|\b[CTL]\s*-?\s*SPINE\b/)) return { key: has(u, WWO) ? 'ct_spine_wwo' : 'ct_spine' };
      if (has(u, /HEAD|BRAIN/)) return { key: has(u, WWO) ? 'ct_head_wwo' : 'ct_head' };
      if (has(u, /NECK/)) return { key: 'ct_neck' };
      if (has(u, /FACE|FACIAL|SINUS|MAXILLO|MANDIB|TEMPORAL/)) return { key: 'ct_face' };
      if (has(u, /PELV/)) return { key: 'ct_pelvis' };
      if (has(u, EXT)) {
        if (has(u, WWO)) return { key: 'ct_ext_wwo' };
        if (has(u, WC) || has(u, /HARDWARE|\bMARS\b|METAL/)) return { key: 'ct_ext_wc' };
        return { key: 'ct_ext_wo' };
      }
      return { ask: 'CT exam not on the chart' };
    }

    // MR
    if (has(u, MR)) {
      if (has(u, /\bMRV\b|VENOGRA/) && has(u, /HEAD|BRAIN|\bVENOUS\s*SINUS|DURAL/)) return { key: 'mrv_brain' };
      if (has(u, /\bMRA\b|ANGIO/)) {
        // MR angio neck is 5 whether with, without or both.
        if (has(u, /NECK/) && !has(u, /HEAD|BRAIN/)) return { key: 'mra_neck_wo' };
        if (has(u, /HEAD|BRAIN|\bCOW\b|WILLIS/) && !has(u, /NECK/)) return { key: 'mra_head' };
        return { ask: 'MR angiography is not on the chart' };
      }
      if (has(u, /\bIACS?\b|INTERNAL\s*AUD/)) return { key: has(u, WWO) ? 'mr_iac_wwo' : 'mr_iac' };
      if (has(u, /BREAST/)) return { key: 'mr_breast' };
      if (has(u, /PROSTATE|RECT|PELVI?C?\s*SOFT|PELVIS|PELVIC/)) return { key: 'mr_pelvis' };
      if (has(u, /BRACH/)) return { key: 'mr_brach_plex' };
      if (has(u, /ORBIT|FACE|FACIAL|NECK/) && !has(u, /SPINE|CERVICAL/)) {
        if (has(u, WWO)) return { key: 'mr_orbits_face_neck_wwo' };
        if (has(u, /\bWO\b/)) return { key: 'mr_wo' };
        return { key: 'mr_orbits_face_neck_wc' };
      }
      if (has(u, /HEAD|BRAIN/)) return { key: has(u, WWO) ? 'mr_brain_wwo' : has(u, WC) ? 'mr_brain_wc' : 'mr_wo' };
      if (has(u, /SPINE|CERVICAL|THORACIC|LUMBAR/)) return { key: has(u, WWO) ? 'mr_spine_wwo' : 'mr_wo' };
      if (has(u, /ABD|LIVER|MRCP|PANCREA|RENAL|KIDNEY|ADRENAL|ENTERO/)) return { key: has(u, WWO) ? 'mr_abd_wwo' : 'mr_wo' };
      if (has(u, EXT)) return { key: has(u, WWO) ? 'mr_joint_wwo' : 'mr_wo' };
      return { ask: 'MR exam not on the chart' };
    }

    // Mammo
    if (has(u, MAMMO) || has(u, /MAMMO/)) {
      if (has(u, /ADDEND/)) return { ask: 'Mammo addendum: 1 pt for your own, 4 for another reader' };
      if (has(u, /DIAG/)) return { key: 'mammo_diagnostic' };
      if (has(u, /SCREE\s*N|TOMO/)) return { key: 'mammo_screening' };
      return { ask: 'Mammo exam type unclear' };
    }

    // US
    if (has(u, US)) {
      if (has(u, /BREAST/)) return { key: /BILAT|BOTH|\bB\/?L\b|\bBI\b/.test(u) ? 'us_breast_bi' : 'us_breast' };
      if (has(u, /\bOB\b|PREG|FETAL|NUCHAL|\bBPP\b|GESTAT/)) return { key: 'us_ob' };
      if (has(u, /THYROID|PARATHY|NECK/)) return { key: 'us_thyroid' };
      if (has(u, /SCROT|TESTI/)) return { key: 'us_scrotum' };
      if (has(u, /PELV|TRANSVAG|ENDOVAG|UTER|OVAR/)) return { key: 'us_pelvis' };
      if (has(u, /DVT|VENOUS|\bVEIN/)) return { key: 'us_dvt' };
      if (has(u, /ARTER|CAROTID|\bABI\b/)) return { key: 'us_arterial' };
      if (has(u, /AORT/)) return { key: 'us_aorta' };
      if (has(u, /ABD|RENAL|KIDNEY|RETRO|LIVER|GALL|\bRUQ\b|SPLEEN|BLADDER|SOFT\s*TISSUE|APPEND|PYLOR/)) return { key: 'us_body' };
      return { ask: 'US exam not on the chart' };
    }

    // Nuclear medicine
    if (has(u, /\bNM\b|NUC\s*MED|SCINT|\bSPECT\b|\bHIDA\b|\bMUGA\b/)) {
      if (has(u, /OCTREO|LASIX|GALLIUM/) || (has(u, /RENAL/) && has(u, /FL[O0]W/))) return { key: 'nm_special' };
      if (has(u, /LYMPH/)) return { key: 'nm_lympho' };
      if (has(u, /GASTRIC/)) return { key: 'nm_gastric' };
      return { key: 'nm_general' };
    }

    // Fluoro
    if (has(u, /FLUORO|\bFL\b|\bRF\b|C\s*-?\s*ARM/)) {
      if (has(u, /\bOR\b|C\s*-?\s*ARM|INTRAOP/)) return { key: 'or_fluoro' };
      return { ask: 'Fluoro: 3 pts if done by a PA, 5 if by a physician' };
    }

    // Xray
    if (has(u, /BONE\s*SURVEY|SKELETAL\s*SURVEY/)) return { key: 'xray_bone_survey' };
    if (has(u, /\b(XR|DX|CR|X\s*-?\s*RAY|RADIOGRAPH)\b/)) return { key: has(u, /BILAT|\bBI\b|BOTH/) && !has(u, /\b(LEFT|RIGHT|LT|RT|LET|LFT|RGT)\b/) ? 'xray_bilat' : 'xray' };

    return { ask: 'Not on the chart' };
  }

  const MODALITY_START = /\b(CTA|CT|MRI|MRA|MR|US|VUC|MM|MG|MAMMO|XR|DXA|DEXA|DX|CR|NM|PET|FL|IR|RF)\b/;
  // Accession numbers look like A000002157426H; OCR often swaps 0 for O/Q/D.
  const ACCESSION = /\bA[0-9A-Z]{0,5}\d{6,}[A-Z]{0,3}\b/;
  const DATE = /\b(\d{1,2})\/(\d{1,2})\/(20\d{2})\b/;
  // The worklist's second line per exam: "CT - SPINE/LUMBER", "MR - HEAD", "Unknown - Unknown".
  const CATEGORY = /^\W*(CT|MR|US|XR|NM|MM|MG|FL|IR|DX|CR|PET)\s*[-–—~]\s*[A-Z]/;
  const CATEGORY_XR = /^\W*[X32*%]R\s*[-–—~]\s*[A-Z]/;
  const DATE_TIME = /\b(\d{1,2})\/(\d{1,2})\/(20\d{2})\b(?:\s+(\d{1,2})[:.](\d{2})(?::\d{2})?(?:\s*([AaPp])\.?[Mm]?\b)?)?/g;
  // Minutes after midnight, or null when no time was read.
  function clock(h, m, ap) {
    if (h == null) return null;
    h = Number(h); m = Number(m);
    if (ap) { ap = ap.toUpperCase(); if (ap === 'P' && h < 12) h += 12; if (ap === 'A' && h === 12) h = 0; }
    return h < 24 && m < 60 ? h * 60 + m : null;
  }

  // Repair accession numbers the text reader mangles on screen photos: the leading A read as 4 or
  // dropped, and look-alike letters inside the 12 digits ("S" for 5, "O"/"D" for 0, "B" for 8).
  // Only applied to tokens shaped like this worklist's accessions (A + 12 digits starting 000 + 1-3 letters).
  const TO_DIGIT = { O: '0', D: '0', Q: '0', U: '0', I: '1', L: '1', '|': '1', Z: '2', S: '5', G: '6', T: '7', B: '8' };
  // "AB" accessions (AB + 5 or 6 digits) on a dark screen: digits come out as look-alike letters
  // ("AB3SAOSS" for AB354055, "ABIS7352" for AB357352). The first digit is almost always 3, so an
  // I, Y or J there is a 3; a trailing Y or ) is a 3 too. What still can't be read becomes 0: the
  // exam matters more than an exact number, and a row without one is lost.
  const AB_DIGIT = { O: '0', D: '0', Q: '0', U: '0', I: '1', L: '1', '|': '1', J: '1', Z: '2', S: '5', E: '5', A: '4', T: '7', G: '6', B: '8' };
  function fixAbAccession(tok) {
    const m = /^[A4][B8]([0-9A-Z|)%$&#@]{5,7})$/.exec(tok.toUpperCase());
    if (!m || (m[1].match(/\d/g) || []).length < 2) return tok;
    let b = m[1];
    // Seven after AB: one is a stray mark ("ABA416803" for AB416803). Drop the first letter.
    if (b.length === 7) { if (!/\D/.test(b)) return tok; b = b.replace(/\D/, ''); }
    const last = b.length - 1;
    const body = [...b].map((ch, i) => /\d/.test(ch) ? ch : i === 0 && /[IYJ]/.test(ch) ? '3' : i === last && /[Y)]/.test(ch) ? '3' : AB_DIGIT[ch] || '0').join('');
    return 'AB' + body;
  }
  function fixAccessions(line) {
    line = String(line).replace(/(^|\s)([A4][B8][0-9A-Za-z|)%$&#@]{5,7})(?=\s|$)/g, (m, sp, tok) => sp + fixAbAccession(tok));
    // A stray space inside the number ("400000354167 1H", "00000354 1800LC").
    line = String(line).replace(/(\b[A-Z4-9]?[0-9ODQU]{4,}\d+)\s(\d{1,8}[A-Z0-9]{0,3}\b)/g, (m, a, b) => (a + b).length >= 13 && (a + b).length <= 16 ? a + b : m);
    return line.replace(/\S{12,18}/g, (tok) => {
      const t = tok.toUpperCase().replace(/[^A-Z0-9|]/g, '');
      // The leading A is often misread (4, 6, R...) or dropped; try with and without the first character.
      for (const body0 of [t[0] !== '0' ? t.slice(1) : null, t].filter(Boolean)) {
        let body = body0;
        // A final H read as 4: thirteen characters and no letters at the end.
        if (/^.{12}4$/.test(body)) body = body.slice(0, 12) + 'H';
        if (body.length < 13 || body.length > 15) continue;
        const zone = body.slice(0, 12), suffix = body.slice(12);
        // Accessions here start with five zeros; letters there are misread zeros.
        const head = zone.slice(0, 5).replace(/[A-Z|]/g, '0');
        // The sixth digit is 3 on this worklist's numbers; S/B/E there is a misread 3.
        const rest = zone.slice(5, 6).replace(/[SBE]/, '3').replace(/[A-Z|]/g, (ch) => TO_DIGIT[ch] || ch) + zone.slice(6).replace(/[A-Z|]/g, (ch) => TO_DIGIT[ch] || ch);
        const digits = head + rest;
        if (head !== '00000' || !/^\d{12}$/.test(digits) || !/^[A-Z]{1,3}$/.test(suffix)) continue;
        if ((zone.slice(5).match(/\d/g) || []).length < 5) continue;
        return 'A' + digits + suffix;
      }
      return tok;
    });
  }

  function cleanAccession(a) {
    const m = String(a).toUpperCase().match(/^A([0-9A-Z]{0,5}?)(\d{6,})([A-Z]*)$/);
    if (!m) return String(a).toUpperCase();
    // "AB389608"-style numbers keep their letters; on the "A000003…" style, letters there are misread zeros.
    if (/^[A-Z]+$/.test(m[1]) && m[2].length <= 8) return 'A' + m[1] + m[2] + m[3];
    return 'A' + m[1].replace(/[^0-9]/g, '0') + m[2] + m[3];
  }

  function validIso(s) { const [y, m, d] = s.split('-').map(Number); return m >= 1 && m <= 12 && d >= 1 && d <= 31 && y >= 2000; }
  function daysBetween(a, b) { const t = (s) => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d); }; return Math.round((t(b) - t(a)) / 86400000); }

  function isoDate(m) {
    let mo = String(m[1]); if (mo.length === 2 && Number(mo) > 12) mo = mo.replace(/[4779]/g, '1');
    // A year past next year is a misread last digit ("2028" for 2026).
    // One more than two years back is too: "2020" for 2026 (a dim 6 reads 0); the app's records start in 2026.
    let y = m[3]; const now = new Date().getFullYear(); if (Number(y) > now + 1 || Number(y) < now - 1) y = String(now);
    return y + '-' + mo.padStart(2, '0') + '-' + String(m[2]).padStart(2, '0');
  }

  // Parse OCR text of a worklist screenshot into exam rows.
  // Returns {rows:[{exam, accession, examDate, signedDate, ageDays}], workDate}
  // OCR sometimes drops the spaces in an exam name ("CTANGIOHEADANDNECK"). Split long glued words
  // back into known worklist words; leave the word alone if it doesn't split cleanly.
  const VOCAB = ['SCREENING','LOW','DOSE','LUNG','HEPATOBILIARY','THYROID','SOFT','TISSUE','RENAL','FLUOROSCOPY','ESOPHOGRAM','BARIUM','SWALLOW','MODIFIED','GUIDED','THORACENTESIS','PARACENTESIS','CVC','REMOVAL','TUNNEL','PORT','UPPER','GI','EXTREMITY','NONVASCULAR','PELVIC','EF','WO','ABDOMEN','ANGIOGRAM','ANGIO','AND','ANKLE','AORTA','BILAT','BIOPSY','BRAIN','BREAST','CERVICAL','CHEST','COMPLETE','CON','CONTRAST','CONTR','CTA','CT','DIAGNOSTIC','ELBOW','EXTREMITY','HEAD','HIP','KNEE','LEFT','LIMITED','LOWER','LUMBAR','MAMMO','MRA','MRI','MR','NECK','ORBITS','PELVIS','PE','RIGHT','SCREENING','SHOULDER','SINUS','SPINE','STONE','THORACIC','TOMO','UPPER','US','VENOGRAM','WITHOUT','WITH','WO','WRIST','W','BI',
    'FOOT','FEET','TIBIA','TIBA','FIBULA','FEMUR','HUMERUS','FOREARM','HAND','LEG','HEEL','CALCANEUS','TOE','FINGER','THUMB','ARM','FACIAL','MAXILLOFACIAL','MAXIFACIAL','BONES','FACE','JOINT','SACRUM','COCCYX','CLAVICLE','SCAPULA','STERNUM','RIBS','LT','RT'];
  // Words an exam name is made of. A row whose exam can't be read keeps only these, so nothing
  // else from the line (a patient's name before the exam) is ever kept.
  const EXAM_WORDS = new Set(VOCAB.concat(['XR','MG','NM','FL','IR','PET','DXA','DEXA','VUC','MM','CR','STROKE','PERFUSION','PERF','IAC','IACS','ORBIT','SINUSES','PITUITARY','NONCON','IV','CONT',
    'ABD','PELV','PELVIS','KUB','SKULL','RIB','THORAX','LUMBER','SPINEWO','SINGLE','VIEW','VIEWS','MIN','PORTABLE','ADDENDUM','RUNOFF','PROTOCOL','DUPLEX','DOPPLER','VENOUS','ARTERIAL','CAROTID','RETROPERITONEAL','SCROTUM','TESTICULAR','OB','TRANSVAGINAL','VENOGRAPHY','ANGIOGRAPHY','ARTERIOGRAM','MYELOGRAM','MYELO','ENTEROGRAPHY','UROGRAM','CHOLANGIOGRAM','HEPATIC','LIVER','KIDNEY','KIDNEYS','BLADDER','PROSTATE','PANCREAS','GALLBLADDER','SPLEEN','APPENDIX','TEMPORAL','BONE','MANDIBLE','NASAL','SELLA','INTERNAL','AUDITORY','CANAL','CHEST/ABD','ABD/PELVIS','HEAD/BRAIN','PULMONARY','EMBOLISM','CALCIUM','SCORE','CORONARY','CARDIAC','HEART','LYMPHOSCINTIGRAPHY','GASTRIC','EMPTYING','SCAN','WHOLE','BODY','SURVEY','LIMITED','RETRO','FOLLOW','UP','UNILAT','UNILATERAL','BILATERAL','DIAG','DIAGNOSTIC','ULTRASOUND','TOTAL','KNEES','ANKLES','HIPS','SHOULDERS','WRISTS','HANDS','ELBOWS','EXTREMITIES','RIGHT','LEFT']));
  function examWordsOnly(text) {
    return String(text || '').toUpperCase().replace(/HEAD\s*[\/I1L!]\s*BRAIN/g, 'HEAD BRAIN ').replace(/\b([A-Z]{3,})(WO|W)\b/g, (m, a, b) => EXAM_WORDS.has(a) ? a + ' ' + b : m)
      .replace(/[A-Z]{10,}/g, unglue).replace(/\b(LEFT|RIGHT|BILAT|LT|RT)(WO|W)\b/g, '$1 $2')
      .split(/[^A-Z0-9\/]+/).filter(w => EXAM_WORDS.has(w) || /^\d+V$/.test(w) || /^[A-Z]*(GRAPHY|GRAM)$/.test(w)).join(' ');
  }
  function unglue(word) {
    if (word.length < 10 || !/^[A-Z]+$/.test(word)) return word;
    const memo = {};
    const go = (i) => {
      if (i === word.length) return [];
      if (i in memo) return memo[i];
      for (const v of VOCAB) if (word.startsWith(v, i)) { const rest = go(i + v.length); if (rest) return memo[i] = [v, ...rest]; }
      return memo[i] = null;
    };
    const parts = go(0);
    return parts ? parts.join(' ') : word;
  }

  function fixXr(u) {
    // "USABDOMEN", "NMHEPATOBILIARY", "CTLUNG", "FLFLUOROSCOPY", "IRCVC": split the modality off.
    // Bold dark-mode text reads MR as "WR" or "NR": "WRBRAINWITHOUT", "WRLSPINEWITHOUTCONTR".
    u = u.replace(/(^|[^A-Z])(?:WR|NR|IIR)(?=\s?(?:BRAIN|HEAD|[LCT]\s?SPINE|LUMBAR|CERV|THORA|KNEE|SHOULDER|HIP|ANKLE|WRIST|ELBOW|ABD|PELVI|ORBIT|IAC|BREAST|PROSTATE|LIVER|NECK|FACE|ANGIO|FOOT|HAND|MRCP))/g, '$1MR');
    u = u.replace(/(^|[^A-Z])MR(?=[LCT]SPINE)/g, '$1MR ').replace(/(^|[^A-Z])MR ([LCT])SPINE/g, '$1MR $2 SPINE');
    u = u.replace(/(^|[^A-Z])(CT|MR|US|NM|FL|IR|MG|MM|VUC)(?=(ABD|ANGIO|BREAST|BRAIN|CHEST|IAC|CERV|CVC|DUPLEX|ELBOW|ESOPH|EXTREM|FLUORO|GUIDED|HEAD|HEPATO|KNEE|LUMBAR|LUNG|NECK|PELVI|RENAL|SCREEN|SHOULDER|SOFT|SPINE|THORA|THYROID|UPPER|VENOUS|BARIUM|BONE|CAROTID|DOPPLER|PARACENT|BIOPSY|DRAIN|TUNNEL|PORT|PICC|LOWER|OB|SCROT|TESTI|UTER|RETRO|TRANS|AORTA|STROKE|ORBIT|FACE|SINUS|PET)[A-Z]{0,30})/g, '$1$2 ');
    u = u.replace(/\b[A-Z]{10,}\b/g, unglue);
    // "LEFTW CON", "RIGHTWO": the side glued to the contrast code.
    u = u.replace(/\b(LEFT|RIGHT|BILAT|LT|RT)(WO|W)\b/g, '$1 $2');
    // CR (computed radiography) is an X-ray too. Bold dark-mode text runs it into the next word:
    // "CRCHEST", "CRKUB", "CRLEFT SHOULDER", "CRC SPINE", "CRL SPINE".
    u = u.replace(/(^|[^A-Z])CR(?=[CLT] ?SPINE|SI ?JOINT)/g, '$1XR ').replace(/(^|[^A-Z])CRU?(?:L|U)EFT\b/g, '$1XR LEFT');
    return u.replace(/(^|[^A-Z])[X*%AC]R(?=(CHEST|FOOT|HAND|KNEE|WRIST|ANKLE|HIP|SHOULDER|ELBOW|SPINE|PELVIS|ABD|KUB|FEMUR|TIB|HUMER|FOREARM|FINGER|TOE|SKULL|RIB|NECK|SINUS|FACE|LEFT|RIGHT|BILAT|SACRUM|COCCYX|CLAVICLE|SCAPULA|STERNUM|HEEL|CALCAN|BONE)|\b)/g, '$1XR ');
  }
  // An exam name at the start of a row: a modality word followed by a real word.
  const EXAM_START = /(?:^|[^A-Z])((?:CTA|CT|MRI|MRA|MR|US|VUC|MM|MG|XR|DXA|DEXA|NM|PET|FL|IR)\s+)(?=[A-Z<]{2,})/;
  // Words that turn up when an exam name wraps onto a second line.
  const CONT_WORDS = new Set(['AND','NECK','HEAD','DIAGNOSTIC','SCREENING','CON','CONTRAST','WO','W','DOSE','LOW','MODIFIED','SWALLOW','BARIUM','PORT','RIGHT','LEFT','BILAT','NONVASCULAR','VASCULAR','LIMITED','PERF','PERFUSION','WITH','WITHOUT','CHEST','ABDOMEN','PELVIS','SPINE','ORBITS','FACE','VIEWS','VIEW','MIN','1V','2V','3V','4V','PE','RUNOFF','STONE','PROTOCOL','ENTEROGRAPHY','UROGRAM','CHOLANGIOGRAM','COMPLETE']);
  function continuation(line) {
    let u = String(line || '').toUpperCase();
    if (!u.trim() || ACCESSION.test(u) || CATEGORY.test(u) || CATEGORY_XR.test(u) || EXAM_START.test(u.slice(0, 30))) return '';
    // Skip leftovers of the patient column (MRN digits, "(... MTX)") at the start.
    // An icon read as a short word ("CONG", "+ &&®") can come before the MRN: skip it too.
    u = u.replace(/^\W*(\S{1,5}\s+(?=\S*\d))?(?:\S*[\d()]\S*\s+)*/, (m, icon) => icon && CONT_WORDS.has(icon.trim()) ? m : m.replace(/[^\s]/g, ' '));
    const chunk = u.trim().split(/\s{2,}|\s(?=\S*\d\S*\/)/)[0];
    const words = chunk.split(/\s+/).flatMap(w => CONT_WORDS.has(w) ? [w] : splitTwo(w));
    if (!words.length || words.length > 4 || words.some(w => !CONT_WORDS.has(w))) return '';
    if (words.length === 1 && words[0] === 'COMPLETE') return '';
    return words.join(' ');
  }
  function splitTwo(w) {
    for (let k = 1; k < w.length; k++) if (CONT_WORDS.has(w.slice(0, k)) && CONT_WORDS.has(w.slice(k))) return [w.slice(0, k), w.slice(k)];
    return [w];
  }

  // Mend dates the reader garbles: a date run into its time ("11/9/20265:45"), a dot for the
  // space ("11/9/2026.4:40"), and slashes read as 1, 7 or 9 ("411912026", "11797/2026" → 11/9/2026).
  // Month/day of the dates written with real slashes on the photo being read (see fixDates).
  let clearDays = null;
  function fixDates(s) {
    // "112020261045": a date with lost slashes runs straight into a time with no colon.
    s = String(s).replace(/(?<![\d\/])([0-9\/|]{4,7}20\d{2})(1[0-2]|0?[1-9])([0-5]\d)(?![\d:])/g, '$1 $2:$3');
    s = String(s).replace(/(\b|\/|(?<![\d\/])[0-9\/|]{4,7})(20\d{2})[._]*(?=\d{1,2}[:.]\d{2})/g, '$1$2 ').replace(/(20\d{2})[._]+(?=\d{1,2}[:.]\d{2})/g, '$1 ');
    return s.replace(/(?<![\d\/])([0-9\/|]{4,7})(20\d{2})\b/g, (m, P, y) => {
      if (/^\d{1,2}\/\d{1,2}\/$/.test(P)) return m;
      const one = (c) => /[1479]/.test(c) ? '1' : c;
      const mo = '1' + (/[012]/.test(P[1]) ? P[1] : one(P[1]));
      // Too blurry to repair: mark it so the row borrows the date the other rows show.
      const blurry = '0/0/' + y;
      if (!/[147]/.test(P[0]) || Number(mo) > 12) return blurry;
      const sep = /[\/179|]/;
      const ok = (d) => /^\d{1,2}$/.test(d) && Number(d) >= 1 && Number(d) <= 31;
      let day = sep.test(P[2]) ? P.slice(3, -1) : P.slice(2, -1);
      // "12712026": the first slash was lost, not read as a 7 ("12" "7" "1" "2026").
      if (!ok(day) && sep.test(P[2])) day = P.slice(2, -1);
      // "1214/2026" is 12/4 with its slash read as 1, or 12/14 with its slash lost. Both happen;
      // the dates on the photo that read cleanly decide (clearDays, set by parseWorklist).
      else if (P[2] === '1' && ok(P.slice(2, -1)) && clearDays) {
        const md = (dd) => mo + '/' + Number(dd);
        if (clearDays.has(md(P.slice(2, -1))) && !clearDays.has(md(day))) day = P.slice(2, -1);
      }
      // Slashes read as 1s or lost on a dark screen: "10192026", "101192026", "1019/2026" are all
      // 10/19, but read just like 10/1 or 10/9. When a clean date on the photo (the list's own Start
      // Date, usually) is one of the readings and the first guess isn't, take that one.
      if (clearDays && !(ok(day) && clearDays.has(mo + '/' + Number(day)))) {
        const alt = [P.slice(2, -1), P.slice(3), P.slice(2), P.slice(3, -1)].find(c => ok(c) && clearDays.has(mo + '/' + Number(c)));
        if (alt) return mo + '/' + Number(alt) + '/' + y;
      }
      if (!sep.test(P[P.length - 1]) || !ok(day)) return blurry;
      return mo + '/' + Number(day) + '/' + y;
    })
      // "1202026 5:20pm": both slashes lost. Keep the month and the time; a 0 day becomes blurry.
      .replace(/(?<![\d\/])(1[0-2])(\d)(20\d{2})(?=\s*\d{1,2}[:.]\d{2})/g, '$1/$2/$3')
      // "12/7/2026526 pm", "12/7/2026 533pm": the time's colon was lost.
      .replace(/(\/20\d{2})\s*([1-9]|1[0-2])([0-5]\d)\s*([AaPp])\.?\s*[Mm]\b/g, '$1 $2:$3 $4m')
      // "11/20/20261045": the date runs into a time with no colon.
      .replace(/(\/20\d{2})(1[0-2]|0?[1-9])([0-5]\d)(?!\d)/g, '$1 $2:$3')
      // "11/2/2026 1255": the colon lost but the space kept.
      .replace(/(\/20\d{2}\s+)(1[0-2]|[1-9])([0-5]\d)(?![\d:\/])/g, '$1$2:$3')
      // "11/2/2026 0:43": a 12-hour clock never shows 0; on a dark screen it's a dim 9.
      .replace(/(\/20\d{2}\s+)0([:.][0-5]\d)(?!\d)/g, '$19$2')
      // "2:38 pv", "9:10 arn": a smudged am/pm.
      .replace(/(\d[:.]\d{2})\s*([AaPp])(?:[vVnNwW]|r[nm]|rn)\b/g, '$1 $2m')
      // "0:48 am": no 12-hour clock shows 0; on a dark screen it's a dim 9.
      .replace(/(^|[^\d:])0[:.]([0-5]\d)(?=\s*[AaPp]\.?[Mm]?\b)/g, '$19:$2');
  }

  function stampsIn(s) {
    s = fixDates(s);
    return [...String(s).matchAll(DATE_TIME)].map(m => ({ d: isoDate(m), t: clock(m[4], m[5], m[6]),
        marked: !!m[6] || (m[4] != null && (Number(m[4]) > 12 || Number(m[4]) === 0 || /^0\d/.test(m[4]))) }))
      .map(x => /-00-00$|-\d\d-00$|-00-\d\d$/.test(x.d) ? Object.assign(x, { d: '?' }) : x)
      // A day that doesn't exist ("12/47": a dim 1 read as 4) is a blurry date too; keep its time.
      .map(x => x.d !== '?' && !validIso(x.d) ? Object.assign(x, { d: '?' }) : x)   // a 0 day or month ("12/0/2026": a dim 9) is a blurry date; keep its time.filter(x => x.d === '?' || validIso(x.d))
      .sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : (a.t ?? -1) - (b.t ?? -1));
  }

  // Today on this phone, as YYYY-MM-DD.
  const todayIso = () => { const t = new Date(); return t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0') + '-' + String(t.getDate()).padStart(2, '0'); };
  // A date after today can only be a misread ("12/8" read as "12/18", 2026 as 2028). Try the
  // look-alike readings that land on or before today: keep `ref` (the date the other rows show) if
  // it is one of them, else the one nearest today if it is within 2 days, else today.
  function unFuture(date, today, ref) {
    if (!date || date === '?' || date <= today) return date;
    const [y, mo, d] = date.split('-').map(Number), ty = Number(today.slice(0, 4));
    const LOOK = { 0: '89', 9: '08', 8: '0963', 6: '85', 5: '6', 3: '8', 1: '7', 7: '1' };
    const alt = (n) => { const ds = String(n), out = new Set([n]);
      for (let k = 0; k < ds.length; k++) for (const c of (LOOK[ds[k]] || '')) out.add(Number(ds.slice(0, k) + c + ds.slice(k + 1)));
      if (ds.length === 2) { out.add(Number(ds[0])); out.add(Number(ds[1])); }
      return [...out]; };
    const cands = [];
    for (const yy of new Set([y, ty, ty - 1])) for (const mm of alt(mo)) for (const dd of alt(d)) {
      const c = yy + '-' + String(mm).padStart(2, '0') + '-' + String(dd).padStart(2, '0');
      if (validIso(c) && c <= today) cands.push(c);
    }
    // An exam is most often signed the day it's read, so when in doubt it's today. The other rows'
    // date wins only when it is itself one of the look-alike readings.
    if (ref && ref <= today && cands.includes(ref)) return ref;
    cands.sort((a, b) => daysBetween(b, today) - daysBetween(a, today) || (a < b ? 1 : -1));
    return cands.length && daysBetween(cands[0], today) <= 2 ? cands[0] : today;
  }

  function parseWorklist(text, opts) {
    clearDays = new Set([...String(text || '').matchAll(/(?<![\d\/])(1[0-2]|0?[1-9])\/([0-3]?\d)\/20\d{2}/g)].map(m => Number(m[1]) + '/' + Number(m[2])));
    // The day open in the app is most often the day on the photo: it settles a date that reads two
    // ways ("11132026": 11/13 or 11/3), never one that reads only one way.
    const hint = opts && /^\d{4}-\d{2}-\d{2}$/.test(opts.day || '') ? opts.day : null;
    if (hint) clearDays.add(Number(hint.slice(5, 7)) + '/' + Number(hint.slice(8)));
    try { return parseWorklistIn(text, opts); } finally { clearDays = null; }
  }
  function parseWorklistIn(text, opts) {
    const today = (opts && opts.today) || todayIso();
    const lines = String(text || '').split(/\r?\n/).map(fixAccessions);
    const used = new Set();
    const rows = [];
    // The list's Start/End Date filter sits above the first row. When both are the same day,
    // that is the day everything on the list was signed.
    let firstRow = lines.findIndex(l => ACCESSION.test(l.toUpperCase()));
    // Rows start below the column header ("Exam  Accession  RIS Status ..."), or at the first accession.
    const hdr = lines.findIndex(l => /\bEXAM\b/i.test(l) && /ACCESS|STATUS|JOB/i.test(l));
    const firstExam = hdr >= 0 ? hdr + 1 : (firstRow >= 0 ? Math.max(0, firstRow - 1) : 0);
    if (firstRow < 0 && hdr >= 0) firstRow = hdr + 1;
    // A blurry filter date ('?') says nothing about the day.
    // The header's date filter names the list's day only when it is one day. The "262 Reports / 308
    // Exams (11/18 - 12/9)" summary line counts only when both its dates read and are the same day.
    const headLines = lines.slice(0, firstRow < 0 ? lines.length : firstRow);
    const isSum = (l) => /REPORTS?\s*\/|EXAMS\s*\(/i.test(l);
    const headDates = stampsIn(headLines.filter(l => !isSum(l)).join('\n')).map(s => s.d).filter(d => d !== '?');
    const sumDates = stampsIn(headLines.filter(isSum).join('\n')).map(s => s.d).filter(d => d !== '?');
    if (sumDates.length >= 2 && sumDates.every(d => d === sumDates[0])) headDates.push(sumDates[0]);
    // A Start/End Date filter is a range: it names the day only when both dates read and match. With
    // just one read, it might be the start; keep it aside and check it against the rows below.
    const ranged = /START\s*DA|END\s*DA/i.test(headLines.join(' '));
    const same = headDates.length && headDates.every(d => d === headDates[0]);
    let listDate = same && (!ranged || headDates.length >= 2) ? headDates[0] : null;
    // Start Date and End Date both read, and the same day: the radiologist set the list to that one
    // day, so every exam on it was read that day.
    let listSure = !!(listDate && ranged && headDates.length >= 2);
    const listMaybe = same && !listDate ? headDates[0] : null;
    const dateCounts = {};
    for (let i = 0; i < lines.length; i++) {
      if (used.has(i)) continue;
      let line = lines[i];
      let acc = line.toUpperCase().match(ACCESSION);
      let noAcc = false;
      // Above the column header is the toolbar and banners ("Undo Sign: DI16804 - AB380788"), not exams.
      if (acc && hdr >= 0 && i <= hdr) continue;
      if (acc && /UNDO\s*SIGN|SCRATCHPAD|COMPLETED\s*JOBS|CRITICAL\s*FINDINGS/i.test(line)) continue;
      if (!acc) {
        // No readable accession: find the row by its exam name instead. The exam starts with a
        // modality word near the start of the line and runs until the next column.
        const L = fixXr(line.toUpperCase());
        if (i < firstExam || CATEGORY.test(L) || CATEGORY_XR.test(L)) continue;
        const m = L.match(EXAM_START);
        if (!m || m.index > 30) continue;
        const start = m.index + m[1].length;
        const rest = L.slice(start);
        const cut = rest.search(/\s{2,}|\s[-—–=_]*\S*\d\S{4,}|\sCOMPLETE\b|\sADDEND|\s\d{1,2}\/\d/);
        const end = start + (cut < 0 ? rest.length : cut);
        // The exam itself must name a body part; one further along the line belongs to another column
        // ("CR NC   7167759   1G - BREAST" is icons, an MRN and a category, not an exam).
        if (!/(ABD|ANGIO|BREAST|BRAIN|HEAD|CHEST|SPINE|NECK|PELV|RENAL|KIDNEY|THYROID|LUNG|KNEE|HIP|FOOT|HAND|WRIST|ANKLE|SHOULDER|ELBOW|KUB|FLUORO|ESOPH|BARIUM|GI\b|HEPATO|BONE|CAROTID|VENOUS|DOPPLER|EXTREM|SOFT|SCROT|UTER|OB\b|ORBIT|FACE|SINUS|AORTA|STROKE|MAMMO|SCREEN|BIOPSY|DRAIN|THORA|PARACENT|CVC|PICC|PORT|TUNNEL)/.test(L.slice(m.index, Math.max(end, m.index + 24)))) continue;
        // The accession may sit on the next line on a tilted photo.
        const nx = (lines[i + 1] || '').toUpperCase(), nacc = nx.match(ACCESSION);
        if (nacc && !EXAM_START.test(nx.slice(0, nacc.index)) && !/[A-Z]{3,}/.test(nx.slice(0, nacc.index).replace(/\b(COMPLETE|SIGNED|STAT|NORMAL)\b/g, ''))) {
          used.add(i + 1);
          line = L.slice(0, end) + ' ' + nx.slice(nacc.index) + '  ' + L.slice(end);
          acc = line.match(ACCESSION);
        } else {
          line = L; noAcc = true;
          acc = Object.assign([''], { index: end });
        }
      }
      const before = fixXr(line.slice(0, acc.index).toUpperCase().replace(/[A-Z]{10,}/g, unglue));
      // Patient names come first ("LAST, FIRST"); the exam starts at the first modality word after the comma.
      const commaAt = before.indexOf(',');
      const searchFrom = commaAt >= 0 ? commaAt + 1 : 0;
      let tail = before.slice(searchFrom);
      let mod = tail.match(MODALITY_START);
      const nextU = (lines[i + 1] || '').toUpperCase();
      if (!mod) {
        // The photo's left edge clipped the modality ("LUMBAR SPINE WO CON"). The line below
        // carries the category ("CT - SPINE/LUMBER"), which names it.
        const cat = nextU.match(CATEGORY);
        const words = tail.replace(/[^A-Z ]/g, ' ').trim();
        if (cat && /[A-Z]{3,}.*\s[A-Z]{2,}/.test(words)) { tail = (/^ANGIO/.test(words) ? 'CT' : cat[1]) + ' ' + words; mod = tail.match(MODALITY_START); }
        else if (!/[A-Z]{3,}/.test(words)) {
          // Nothing before the accession: on a tilted photo the exam name can land on the line just
          // below or above. Use it if it reads as an exam name (not a category line) and isn't taken.
          for (const k of [i + 1, i - 1]) {
            const L = (lines[k] || '').toUpperCase();
            if (k < 0 || used.has(k) || ACCESSION.test(L) || CATEGORY.test(L)) continue;
            const m = L.match(MODALITY_START);
            if (!m || !/^\W*$/.test(L.slice(0, m.index).replace(/[A-Z]{1,2}\b/g, ''))) continue;
            tail = L.slice(m.index).split(/\s{2,}|\s\d/)[0]; mod = tail.match(MODALITY_START); used.add(k); break;
          }
        }
      }
      let unreadable = false, partial = false;
      // An angiogram whose "CT" was clipped off the edge of the photo.
      // A tomo mammogram whose "MG" blurred ("1G", "14G", "£36 TOMO MAMIO SCREENING").
      // "TOMO SCREENING" with the MAMMO lost between them is still a tomo mammogram.
      const tomo = /\bT[O0][MNL][O0]\s*(?:MA[MNIL1O0S]{1,5}O|[A-Z]{3,7}(?=\s+(?:SCREEN|UNILAT|BILAT|DIAG))|(?=\s+(?:SCREEN|UNILAT|BILAT|DIAG)))\b/;
      if (!mod && tomo.test(tail)) {
        tail = 'MG ' + tail.slice(tail.search(tomo)).replace(tomo, 'TOMO MAMMO'); mod = tail.match(MODALITY_START);
      }
      if (!mod && /^\W*ANGIO\b/.test(tail.trim())) { tail = 'CT ' + tail.trim().replace(/\bMECK\b/g, 'NECK'); mod = tail.match(MODALITY_START); partial = true; }
      if (!mod) {
        // The accession is clear but the exam name isn't. Keep the row (so it isn't silently lost)
        // with whatever letters survived, and let the reader pick its points.
        const bits = examWordsOnly(tail).split(' ').filter(w => w && !/^(COMPLETE|SIGNED|STAT|NORMAL)$/.test(w)).join(' ');
        tail = 'UNREADABLE ' + bits; mod = { index: 0 }; unreadable = true;
      }
      let exam = tail.slice(mod.index).replace(/[^A-Z0-9\/<>&+\- .()]/g, ' ').replace(/\s+/g, ' ').trim();
      // An exam that wraps ("CT CERVICAL SPINE WO" / "CON") — pull a short continuation word from the next line.
      // A long exam name wraps onto the next line ("CT ABDOMEN PELVIS W" / "CON",
      // "US SOFT TISSUE HEAD" / "AND NECK", "CT LUNG SCREENING LOW" / "DOSE").
      if (!used.has(i + 1)) { const more = continuation(lines[i + 1]); if (more) exam += ' ' + more; }
      // Dates for this row: on the same line after the accession, or on the line below it
      // (the worklist shows the exam date and time under the accession number).
      // A blank or smudged line can sit between the row's first line and its date line: look past it.
      const junk = (l) => l != null && !/\d/.test(l) && l.replace(/[^A-Za-z]/g, '').length < 12;
      const lineOk = (k) => lines[k] != null && !ACCESSION.test(lines[k].toUpperCase());
      const nextLine = !lineOk(i + 1) ? '' : junk(lines[i + 1]) && lineOk(i + 2) ? lines[i + 1] + '  ' + lines[i + 2] : lines[i + 1];
      // The status column says "Addendum" when the report was amended (e.g. pathology results).
      const addendum = /ADDEN/i.test(line.slice(acc.index + acc[0].length) + ' ' + nextLine);
      // "Correction" in the status column: an older report being amended, so an old exam date is real.
      const correction = /CORRECT/i.test(line.slice(acc.index + acc[0].length));
      // A row spans two lines: the exam date sits under the accession, and some layouts also show
      // the signed date and time ("Job State") on the first line. Take the dates from both lines.
      const around = line.slice(acc.index + acc[0].length) + '  ' + nextLine;
      let stamps = stampsIn(around);
      // One date on each line: the first line's is the signed date (Job State), the second line's
      // is the exam date. Put them in that order whatever their times say.
      const s1 = stampsIn(line.slice(acc.index + acc[0].length)), s2 = stampsIn(nextLine);
      if (s1.length === 1 && s2.length === 1 && (s2[0].d === '?' || s1[0].d === '?' || s2[0].d <= s1[0].d)) stamps = [s2[0], s1[0]];
      // The signed date reads earlier than the exam date ("12/7" as "12/1"): it's a misread. It was
      // signed no earlier than the exam, so take the exam's date with the signed time.
      else if (s1.length === 1 && s2.length === 1 && s1[0].t != null && daysBetween(s1[0].d, s2[0].d) <= 10) stamps = [s2[0], Object.assign({}, s1[0], { d: s2[0].d })];
      let examDate = null, signedDate = null, signedTime = null, oneDate = false, halfTime = null;
      if (stamps.length > 1) {
        // Both dates on the row: the earlier is the exam, the later is when it was signed.
        examDate = stamps[0].d; signedDate = stamps[stamps.length - 1].d; signedTime = stamps[stamps.length - 1].t;
        // "11/9/2026 1:23" with its "pm" wrapped onto the line below: find the loose am/pm.
        const last = stamps[stamps.length - 1];
        // The am/pm, or the whole time, can wrap further down past a smudged line: look one more
        // line down too (never into the next row, which starts with its own accession).
        // A blank line can sit between (dark screens): look one further then.
        const k3 = lines[i + 2] != null && !lines[i + 2].trim() ? i + 3 : i + 2;
        const third = lines[k3] && !ACCESSION.test(lines[k3].toUpperCase()) ? lines[k3] : '';
        const wide = around + '  ' + third;
        // A narrow Job State column puts the signed date on one line and its time ("9:15 am") on the
        // line below, beside the exam's own date and time. Take the last time there that has no date.
        if (signedTime == null) {
          const lone = [...fixDates(nextLine + '  ' + third).replace(DATE_TIME, '  ').matchAll(/(?:^|[^\d\/:])(\d{1,2})[:.](\d{2})\s*([AaPp])\.?\s*[Mm]?\b/g)]
            .filter(m => Number(m[1]) >= 1 && Number(m[1]) <= 12 && Number(m[2]) < 60);
          const m = lone[lone.length - 1];
          if (m) { last.marked = true; signedTime = (Number(m[1]) % 12 + (/p/i.test(m[3]) ? 12 : 0)) * 60 + Number(m[2]); }
        }
        if (!last.marked && signedTime != null) {
          let loose = wide.toUpperCase().replace(/\d{1,2}[:.]\d{2}\s*[AP]\.?M\b/g, ' ').match(/(?:^|\s)([APO])\.?M(?=\s|$)/);
          // A dim "pm" on a dark screen reads "om", but so can "am": trust it only for 1 to 6 o'clock.
          const h12 = Math.floor(signedTime / 60) % 12;
          if (loose && loose[1] === 'O' && !(h12 >= 1 && h12 <= 6)) loose = null;
          if (loose) { let hh = Math.floor(signedTime / 60) % 12; if (loose[1] !== 'A') hh += 12; signedTime = hh * 60 + signedTime % 60; }
          else { halfTime = (Math.floor(signedTime / 60) % 12) * 60 + signedTime % 60; signedTime = null; }
        }
        // No am/pm: an exam done at 2:56 pm wasn't signed at 6:55 am the same day, so it's 6:55 pm.
        const ex = stamps[0];
        if (halfTime != null && stamps.length > 1 && ex.t != null && ex.marked && (ex.d === signedDate || signedDate === '?') && halfTime < ex.t && halfTime + 720 >= ex.t) {
          signedTime = halfTime + 720; halfTime = null;
        }
      } else if (stamps.length === 1) {
        // One date on the row is the exam date; the list's date filter is the day it was signed.
        examDate = stamps[0].d;
        signedDate = listDate && listDate >= examDate ? listDate : examDate;
        oneDate = !listDate;
      } else signedDate = listDate;
      const ageDays = examDate && signedDate && examDate !== '?' && signedDate !== '?' ? daysBetween(examDate, signedDate) : null;
      // When the exam was done (the earlier of the row's two date-times), and its priority, written
      // under the exam name beside that time ("Stat", "Routine" or "Normal").
      const examTime = stamps.length > 1 && stamps[0].t != null ? stamps[0].t : null;
      const below = lines[i + 2] && !ACCESSION.test(lines[i + 2].toUpperCase()) ? lines[i + 2] : '';
      const pm = /\b(Stat|Slat|Stal|5tat|Rout(?:ine|ing|ne|hes?|h|e)|Norma[l1I]?)\b/i.exec(around + '  ' + below);
      const priority = pm ? (/^r/i.test(pm[1]) ? 'Routine' : /^n/i.test(pm[1]) ? 'Normal' : 'Stat') : null;
      rows.push({ noAcc, unreadable, partial, oneDate, exam, accession: noAcc ? '' : cleanAccession(acc[0]), examDate, examTime, priority, signedDate, signedTime, ageDays, addendum, correction, halfTime });
    }
    // The list is newest first, so the rows around a row bound its signed time. A time read without
    // its am/pm takes the one that fits between them; a time not read at all, between two rows
    // signed within 20 minutes of each other on the same day, takes the earlier one's (timeGuess).
    const near = (i, step) => { for (let j = i + step; j >= 0 && j < rows.length; j += step) {
      if (rows[j].signedDate !== rows[i].signedDate) return null; if (rows[j].signedTime != null) return rows[j].signedTime; } return null; };
    rows.forEach((r, i) => {
      if (r.signedTime != null || !r.signedDate || r.signedDate === '?' || r.oneDate) return;
      const hi = near(i, -1), lo = near(i, 1);
      if (r.halfTime != null) {
        const fit = [r.halfTime, r.halfTime + 720].filter(t => (hi == null || t <= hi) && (lo == null || t >= lo));
        // Both fit (a row at the end of the page): the one nearer its neighbour.
        const gap = (t) => Math.min(hi == null ? 1e9 : hi - t, lo == null ? 1e9 : t - lo);
        if (fit.length && (hi != null || lo != null)) r.signedTime = fit.sort((a, b) => gap(a) - gap(b))[0];
      } else if (hi != null && lo != null && hi >= lo && hi - lo <= 20) { r.signedTime = lo; r.timeGuess = true; }
    });
    // The lone filter date is the list's day only if no row was signed after it and a row was signed
    // on it or the day before (a start date sits weeks earlier than the rows).
    if (listMaybe) {
      const ds = []; rows.forEach(r => { for (const d of [r.examDate, r.signedDate]) if (d && d !== '?') ds.push(d); });
      if (ds.length && ds.every(d => d <= listMaybe) && ds.some(d => daysBetween(d, listMaybe) <= 1)) {
        listDate = listMaybe;
        rows.forEach(r => {
          if (!r.signedDate) r.signedDate = listDate;
          else if (r.oneDate && r.examDate && r.examDate !== '?' && r.examDate <= listDate) { r.signedDate = listDate; r.oneDate = false; r.signedTime = null; }
        });
      }
    }
    // No date can be after today: repair misread future dates against the date the other rows show.
    {
      const c = {}; let ref = null, bn = 0;
      rows.forEach(r => { if (r.signedDate && r.signedDate !== '?' && r.signedDate <= today) c[r.signedDate] = (c[r.signedDate] || 0) + 1; });
      for (const d in c) if (c[d] > bn) { bn = c[d]; ref = d; }
      if (listDate && listDate > today) listDate = unFuture(listDate, today, ref);
      rows.forEach(r => {
        if (r.signedDate && r.signedDate !== '?' && r.signedDate > today) { r.signedDate = unFuture(r.signedDate, today, ref || listDate); r.dateRepaired = true; }
        if (r.examDate && r.examDate !== '?' && r.examDate > today) { r.examDate = unFuture(r.examDate, today, r.signedDate !== '?' ? r.signedDate : ref); r.dateRepaired = true; }
      });
    }
    // One page is one day of reading: the list is set to the day being read, so the rows were
    // signed that day (a 5-1 shift adds the hours after midnight, on the next date). A signed date
    // 2 or more days off that only a stray row or two show is a misread ("12/4" for 12/14). A block
    // of rows on another day is real: a wider date filter shows several days.
    {
      // The day most rows show: the rows outnumber the date filter above them, which misreads too.
      const c = {}; let day = null, bn = 0;
      rows.forEach(r => { if (r.signedDate && r.signedDate !== '?' && !r.oneDate) c[r.signedDate] = (c[r.signedDate] || 0) + 1; });
      for (const d in c) if (c[d] > bn || (c[d] === bn && d === listDate)) { bn = c[d]; day = d; }
      if (!day || bn < 2) day = listDate || day;
      // The list set to one day (Start = End at the top) names the day outright: every row was read
      // then, whatever its date reads as. Not corrections or addenda (signed when they're made), and
      // not a row read in the first hours after midnight on the next date (a 5-1 shift's night).
      if (listSure && listDate <= today) {
        day = listDate;
        const next = (() => { const t = new Date(day + 'T12:00:00Z'); t.setUTCDate(t.getUTCDate() + 1); return t.toISOString().slice(0, 10); })();
        rows.forEach(r => {
          if (r.correction || r.addendum) return;
          if (r.signedDate === next && r.signedTime != null && r.signedTime < 120) return;
          if (r.signedDate !== day) { r.signedDate = day; r.oneDate = false; r.dateRepaired = true; }
          if (r.examDate && r.examDate !== '?' && r.examDate > day) r.examDate = day;
        });
      } else if (day) {
        const stray = Math.max(1, Math.floor(0.15 * rows.length));
        rows.forEach(r => {
          if (!r.signedDate || r.signedDate === '?' || r.signedDate === day) return;
          // A correction or addendum is signed when it's made, often weeks later.
          if (r.correction || r.addendum) return;
          if ((c[r.signedDate] || 0) > stray) return;
          // A day either side is real: the edge of a list sorted by time, or a 5-1 shift's night.
          if (Math.abs(daysBetween(r.signedDate, day)) < 2) return;
          r.signedDate = day; r.oneDate = false; r.dateRepaired = true;
        });
      }
    }
    // A row where the signed date wasn't read has only its exam date. When the other rows on the
    // photo show when they were signed, this one was signed then too, not on its exam date.
    // Blurry dates ('?') borrow from the rest of the photo: the list's date filter, or the date
    // most rows were signed. A blurry exam date is taken as the signed date (no late bonus guessed).
    {
      const c = {}; let best = null, bn = 0;
      rows.forEach(r => { if (r.signedDate && r.signedDate !== '?') c[r.signedDate] = (c[r.signedDate] || 0) + 1; });
      for (const d in c) if (c[d] > bn) { bn = c[d]; best = d; }
      const fill = listDate || best || today;   // when in doubt, it was read today
      // Correct an old-looking exam date only when it's the odd one out: most exams on the photo
      // were read within two days. A page of genuinely old exams (addenda, backlog) is left alone.
      const ages = rows.map(r => { const s = r.signedDate === '?' || !r.signedDate ? fill : r.signedDate, e = r.examDate === '?' ? s : r.examDate;
        return s && e && e <= s ? daysBetween(e, s) : null; }).filter(a => a != null);
      const mostlyFresh = ages.length >= 3 && ages.filter(a => a <= 2).length / ages.length >= 0.6;
      rows.forEach(r => {
        if (r.signedDate === '?' || !r.signedDate) r.signedDate = fill;
        if (r.examDate === '?') { r.examDate = r.signedDate; r.examGuess = true; }
        if (r.examDate && r.signedDate && r.examDate > r.signedDate) r.examDate = r.signedDate;
        // An exam a week or more older than its signing is almost always a misread day: "11/13"
        // read as "11/3" (a dropped digit, or "111312026" split the wrong way). If putting the
        // missing 1 or 2 back gives a date that fits, use it. Over a month old: don't trust it.
        // On a photo of mostly fresh exams any close fit is used; otherwise (the whole photo misread
        // the same way, "1214/2026" for 12/14) only one that lands within 2 days of signing: exams are
        // almost always done the day they're read.
        if (!r.correction && !r.addendum && r.examDate && r.signedDate && daysBetween(r.examDate, r.signedDate) >= 7) {
          const [y, mo, d] = r.examDate.split('-').map(Number);
          let fixed = null;
          // Blurry digits: try the days one look-alike away (9/0, 8/0, 8/9, 6/8, 5/6, 3/8: "20" for 29),
          // or with a digit dropped or doubled ("2" for 29, "3" for 13), and keep the closest to signing.
          const LOOK = { 0: '89', 9: '08', 8: '0963', 6: '85', 5: '6', 3: '8' };
          const ds = String(d), alts = new Set();
          for (let k = 0; k < ds.length; k++) for (const n of (LOOK[ds[k]] || '')) alts.add(ds.slice(0, k) + n + ds.slice(k + 1));
          for (let k = 0; k <= ds.length; k++) for (let n = 0; n <= 9; n++) alts.add(ds.slice(0, k) + n + ds.slice(k));
          if (ds.length === 2) { alts.add(ds[0]); alts.add(ds[1]); }
          let bestAge = 7;
          // The month can be misread too ("11/23" for 12/3): try the signing month as well.
          const months = [...new Set([mo, Number(r.signedDate.slice(5, 7))])];
          for (const mm of months) for (const a of alts) {
            const dd = Number(a); if (!(dd >= 1 && dd <= 31)) continue;
            const c = r.signedDate.slice(0, 4) + '-' + String(mm).padStart(2, '0') + '-' + String(dd).padStart(2, '0');
            if (!validIso(c) || c > r.signedDate) continue;
            const age = daysBetween(c, r.signedDate);
            if (age < bestAge) { bestAge = age; fixed = c; }
          }
          // A misread month ("10/13" for 11/13): the same day in the signing month.
          if (!fixed) { const c = r.signedDate.slice(0, 8) + String(d).padStart(2, '0');
            if (validIso(c) && c <= r.signedDate && daysBetween(c, r.signedDate) < 7) fixed = c; }
          if (fixed && !mostlyFresh && daysBetween(fixed, r.signedDate) > 2) fixed = null;
          // A real late read looks just like a misread, so the reader decides: keep both dates on the
          // row (dateDoubt) and use the repaired one only as the starting guess.
          const readAge = daysBetween(r.examDate, r.signedDate);
          if (fixed && readAge <= 31) r.dateDoubt = { readDate: r.examDate, readAge };
          if (fixed) { r.examDate = fixed; r.dateRepaired = true; }
          else if (readAge > 31) r.examDate = r.signedDate;
        }
        r.ageDays = r.examDate && r.signedDate ? daysBetween(r.examDate, r.signedDate) : null;
      });
    }
    // The worklist is sorted by exam name, so a row whose name came out garbled (the patient's
    // name ran into it, "MARY HMR BRAIN") sits between rows of the same kind. When the words that
    // survived name the same body part as the rows around it, take the exam from them. If the
    // rows above and below score differently ("MR BRAIN W WO" / "MR BRAIN WO"), the reader picks.
    rows.forEach((r, i) => {
      if (!r.unreadable || r.noAcc) return;
      const near = [];
      for (let j = i - 1; j >= 0; j--) if (!rows[j].unreadable) { near.push(rows[j]); break; }
      for (let j = i + 1; j < rows.length; j++) if (!rows[j].unreadable) { near.push(rows[j]); break; }
      const words = r.exam.replace(/^UNREADABLE\s*/, '').split(/\s+/).filter(Boolean);
      const BODY = /^(HEAD|BRAIN|NECK|CHEST|ABDOMEN|PELVIS|SPINE|CERVICAL|THORACIC|LUMBAR|KNEE|HIP|FOOT|ANKLE|HAND|WRIST|SHOULDER|ELBOW|FOREARM|HUMERUS|FEMUR|RIBS|KUB|LIVER|BREAST|THYROID|CAROTID|VENOUS|DOPPLER|DUPLEX|VENOGRAPHY|ANGIO|SINUS|FACE|ORBITS|SENTINEL|NODE|PELVIC|RENAL|AORTA|SCROTUM)$/;
      const fits = near.filter(n => { const nw = new Set(n.exam.split(/[\s\/+]+/)); return words.some(w => BODY.test(w) && nw.has(w)); });
      if (!fits.length) return;
      const mods = new Set(fits.map(n => n.exam.split(' ')[0]));
      if (mods.size !== 1) return;
      const keys = [...new Set(fits.map(n => classify(n.exam).key).filter(Boolean))];
      if (!keys.length) return;
      r.unreadable = false; r.guessed = true;
      // Same exam above and below: it's that one too.
      if (fits.length === 2 && fits[0].exam === fits[1].exam) { r.exam = fits[0].exam; r.guessKeys = keys; return; }
      const from = words.findIndex(w => BODY.test(w)), kept = words.slice(from).filter(w => /^[A-Z]{2,}$/.test(w));
      r.exam = [...mods][0] + ' ' + kept.join(' ');
      // The words that survived say what it is ("ANGIO HEAD NECK", "VENOGRAPHY HEAD"), or match a
      // neighbour: use them. A lone body word ("BRAIN") can't tell with from without contrast, so
      // the reader picks between it and the rows around it.
      const own = classify(r.exam).key;
      if (own && (kept.length >= 2 || keys.length === 1 && keys[0] === own)) r.guessKeys = [own];
      else r.guessKeys = [...new Set([own, ...keys].filter(Boolean))];
    });
    const full = {}; let main = null, mainN = 0;
    rows.forEach(r => { if (!r.oneDate && r.examDate && r.signedDate && r.examDate !== r.signedDate || (!r.oneDate && r.signedTime != null)) full[r.signedDate] = (full[r.signedDate] || 0) + 1; });
    for (const d in full) if (full[d] > mainN) { mainN = full[d]; main = d; }
    // No signed dates anywhere on the photo: most exams are read the day they're done, so the
    // most common date is the reading day, and older exams were read then too.
    if (!main && !listDate) {
      const ex = {}; rows.forEach(r => { if (r.examDate) ex[r.examDate] = (ex[r.examDate] || 0) + 1; });
      for (const d in ex) if (ex[d] > mainN) { mainN = ex[d]; main = d; }
      if (mainN < 2) main = null;
    }
    if (main) rows.forEach(r => {
      if (r.oneDate && r.examDate && main >= r.examDate) { r.signedDate = main; r.signedTime = null; r.ageDays = daysBetween(r.examDate, main); }
    });
    rows.forEach(r => { if (r.signedDate) dateCounts[r.signedDate] = (dateCounts[r.signedDate] || 0) + 1; });
    // On a page of mammograms, a row whose name blurred but still shows "SCREENING" or "DIAGNOSTIC"
    // is one too (dark screens lose the "MG TOMO MAMMO" often).
    {
      const isMammo = (r) => /^mammo_/.test(classify(r.exam).key || '');
      const readable = rows.filter(r => !r.unreadable);
      if (readable.length >= 3 && readable.filter(isMammo).length * 2 > readable.length) rows.forEach(r => {
        if (!r.unreadable) return;
        const kind = /SCREEN/.test(r.exam) ? 'SCREENING' : /DIAG|UNILAT/.test(r.exam) ? 'DIAGNOSTIC' : null;
        if (kind && !/\b(?:CT|MR|MRI|US|XR|NM|PET)\b/.test(r.exam)) { r.exam = 'MG TOMO MAMMO ' + (/UNILAT/.test(r.exam) ? 'UNILATERAL ' : '') + kind; r.unreadable = false; r.guessedExam = true; }
      });
    }
    let workDate = listDate, best = 0;
    if (!workDate) for (const d in dateCounts) if (dateCounts[d] > best) { best = dateCounts[d]; workDate = d; }
    if (!workDate) {
      const any = String(text || '').match(DATE);
      if (any) workDate = isoDate(any);
    }
    if (!workDate || workDate > today) workDate = today;
    // "4 Reports / 4 Exams (12/17 - 12/17)": how many rows the whole list holds.
    const cm = lines.slice(0, Math.max(1, firstRow < 0 ? lines.length : firstRow)).join(' ').match(/(\d{1,4})\s*Reports?\s*\/\s*(\d{1,4})\s*Exams?/i);
    const listCount = cm ? Number(cm[2]) : null;
    return { rows, workDate, listCount };
  }

  // Key used to spot the same exam across overlapping screenshots, tolerant of OCR noise in the leading zeros.
  function accessionKey(a) {
    // The number is A + 12 digits (five zeros, then the exam number) + site letters. The reader
    // adds or drops a leading zero and reads the letters as digits ("LC" as "1", "1L"), so the
    // key is the exam number alone: the 12-digit block, leading zeros dropped. The number is
    // unique on its own; exams ordered together are told apart by what they are.
    const u = String(a || '').toUpperCase();
    const m = u.match(/^A?[0-9]*/);
    let d = m ? m[0].replace(/^A/, '') : '';
    if (d.length < 6) { const t = u.match(/(\d{6,})([A-Z]*)$/); return t ? t[1].slice(-6) + t[2] : u; }
    while (d.length > 12 && d.startsWith('000000')) d = d.slice(1);
    return d.slice(0, 12).replace(/^0+/, '');
  }

  const LATE_DAYS = 3, LATE_BONUS = 1, HARDWARE_BONUS = 2;
  const SPINE_CT_KEYS = ['ct_spine', 'ct_spine_wwo'];
  // A breast ultrasound with the blue linked-exam box carries its diagnostic mammogram:
  // one side 12 points, both sides 14. Biopsies and other linked exams are left as they are.
  function linkedKey(exam) {
    const u = normalize(exam);
    if (/BIOP|\bBX\b|ASPIR|\bFNA\b|LOC\s*WIRE|WIRE\s*LOC|LOCALIZ|STEREO/.test(u)) return null;
    // A CTA Chest with the box is linked to a CTA Abd/Pelv, and the other way round: as a TAVR.
    // A CTA for PE is read on its own: it is never paired, whatever the photo shows.
    const k = classify(exam).key;
    if (k === 'ct_pe' && /\bPE\b|EMBOL/.test(u)) return null;
    if (k === 'ct_pe' || k === 'cta_abd_pelv') return 'cta_linked_pair';
    const usBreast = /\bUS\b|ULTRASOUND|SONO/.test(u) && /BREAST/.test(u);
    if (usBreast) {
      if (/BILAT|BOTH|\bB\/?L\b|\bBI\b/.test(u)) return 'us_breast_linked_bi';
      if (/LEFT|RIGHT|\bLT\b|\bRT\b|UNILAT|\bUNI\b/.test(u)) return 'us_breast_linked_uni';
      return 'ask';
    }
    // A diagnostic mammogram with the box carries a linked ultrasound, most likely of one side:
    // 10 + 2 = 12. (The reader can change it on the review screen.)
    if (classify(exam).key === 'mammo_diagnostic') return 'us_breast_linked_uni';
    return null;
  }

  // Breast biopsies and loc wires: the procedure counts when it's read the same day or the day after.
  // The pathology addendum, written once results are back (usually 4+ days later), counts 0.
  const BREAST_PROC_KEYS = ['mg_biopsy_loc', 'us_breast_biopsy', 'mr_breast_biopsy'];
  function procedureRule(key, ageDays, addendum) {
    if (!BREAST_PROC_KEYS.includes(key)) return null;
    if (addendum) return 'addendum';
    if (ageDays == null || ageDays <= 1) return 'procedure';
    if (ageDays >= 4) return 'addendum';
    return 'ask';
  }

  // A plain non-contrast CT orbits can be a pre-MRI metal screen (1) or read for disease (3);
  // the worklist name doesn't say which, so the reader is asked. Contrast studies are always disease.
  function orbitsNeedsAsk(exam) {
    if (classify(exam).key !== 'ct_orbits') return false;
    return !has(normalize(exam), WC);
  }

  const api = { examWordsOnly, fixAccessions, orbitsNeedsAsk, BREAST_PROC_KEYS, procedureRule, ACCESSION, linkedKey, LATE_DAYS, LATE_BONUS, HARDWARE_BONUS, SPINE_CT_KEYS, daysBetween, DEFAULT_POINTS, normalize, classify, parseWorklist, cleanAccession, accessionKey };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.DIGMatcher = api;
})(typeof window !== 'undefined' ? window : globalThis);
