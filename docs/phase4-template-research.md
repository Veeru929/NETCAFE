# Phase 4 — Document Template Research Inventory (NetCafe)

Date: 2026-12-10  
Scope: Public/official source research for template recognition (Phase 4). **No real personal identity documents were downloaded or used.** No logins were bypassed.

## Reference inspected (idmakers.in)
- https://idmakers.in/ — shows 16 ID tools, 5-in-1 batch, smart cropper, passport studio; CR80 85.6x53.98mm (1011x638px @300DPI), A4 2480x3508.
- https://idmakers.in/smart-cropper-online — user selects document type from dropdown (Aadhaar/PAN/Voter/ABHA/e-Shram/Driving Licence/Ayushman/Ayushman PVC/PMJAY/UAN/UDID/APAAR/10 Lakh). No visible automatic issuer-variant detection UI; user-driven type selection.
- https://idmakers.in/multi-card — batch 1-5 files, auto-detect card type from filename/heuristic, per-card type/password, generates one A4 sheet.

## Research inventory

| Category | Issuer / authority | Official/public source URL | PDF format availability (public) | Sample availability | Observed layout variations (publicly evidenced) | Expected page dims/orientation | Front/back structure | Verification status |
|---|---|---|---|---|---|---|---|---|
| Aadhaar (e-Aadhaar) | UIDAI | https://uidai.gov.in/ ; https://myaadhaar.uidai.gov.in/ | Yes (e-Aadhaar PDF download after OTP) | No official blank specimen PDF captured in repo; public specimen image/layout refs exist | Multiple known e-Aadhaar layouts (bottom cutout common; masked/older variants exist). Not fully enumerated from official specimen PDFs. | A4 portrait (typical) | Front/back cut card, often side-by-side in cutout strip | **Needs real sample verification** (synthetic tested only) |
| PAN (Protean/NSDL) | Protean (formerly NSDL e-Gov) / Income Tax Dept | https://www.protean-tinpan.com/ ; https://tin.tin.nsdl.com/pantan/StatusTrack.html ; https://onlineservices.proteantech.in/ | Yes (e-PAN PDF) | No official blank specimen PDF captured | Protean/NSDL layout differs by issuance channel/version | A4 portrait (typical) | Front/back side-by-side (common) | **Needs real sample verification** |
| PAN (UTIITSL) | UTIITSL / Income Tax Dept | https://www.pan.utiitsl.com/ | Yes (e-PAN PDF) | No official blank specimen PDF captured | UTIITSL layout can differ from Protean | A4 portrait (typical) | Front/back side-by-side (common) | **Needs real sample verification** |
| PAN (Instant e-PAN) | Income Tax Department (e-filing) | https://www.incometax.gov.in/ | Yes (Instant e-PAN PDF) | No official blank specimen PDF captured | Instant e-PAN layout can differ from Protean/UTIITSL | A4 portrait (typical) | Front/back side-by-side (common) | **Needs real sample verification** |
| Voter ID (e-EPIC) | Election Commission of India | https://voters.eci.gov.in/ ; https://www.eci.gov.in/e-epic/ | Yes (e-EPIC PDF) | No official blank specimen PDF captured | e-EPIC layout/notes may vary by rollout/version | A4 portrait (typical) | Front/back side-by-side (common) | **Needs real sample verification** (synthetic tested only) |
| Driving Licence | MoRTH / Parivahan / State Transport | https://parivahan.gov.in/ ; https://sarathi.parivahan.gov.in/ | Varies by state/service (PDF/card print) | No official blank specimen PDF captured | State-specific layouts likely | A4 portrait (typical) | Front/back | **Needs real sample verification** |
| Ayushman (PM-JAY) | National Health Authority | https://beneficiary.nha.gov.in/ ; https://nha.gov.in/ | Card/PDF availability varies | No official blank specimen PDF captured | Layout variations possible | A4 portrait (typical) | Front/back | **Needs real sample verification** |
| ABHA | NHA / ABDM | https://abha.abdm.gov.in/ | Yes (ABHA card download after login) | No official blank specimen PDF captured | Layout may vary by generation flow | A4 portrait (typical) | Front/back or single-side variants possible | **Needs real sample verification** |
| APAAR / ABC ID | Ministry of Education / APAAR | https://apaar.education.gov.in/ | Yes (via portal/DigiLocker flows) | No official blank specimen PDF captured | Layout variations possible | A4 portrait (typical) | Front/back | **Needs real sample verification** |
| e-Shram | Ministry of Labour & Employment | https://eshram.gov.in/ | Yes (card download) | No official blank specimen PDF captured | Layout variations possible | A4 portrait (typical) | Front/back; includes UAN | **Needs real sample verification** |
| UAN / EPFO | EPFO | https://www.epfindia.gov.in/ ; https://unifiedportal-mem.epfindia.gov.in/ | Card/PDF varies | No official blank specimen PDF captured | Layout variations possible | A4 portrait (typical) | Front/back | **Needs real sample verification** |
| UDID | DEPwD / Swavlamban | https://swavlambancard.gov.in/ | Card/PDF varies | No official blank specimen PDF captured | Layout variations possible | A4 portrait (typical) | Front/back | **Needs real sample verification** |
| Labour/BOCW | State Labour Welfare Boards | State portals (e.g. https://www.upbocw.in/, https://bocw.bihar.gov.in/) | Varies by state | No universal specimen | State-specific (high variation) | Varies | Varies | **Needs real sample verification** |
| Kisan (PM-KISAN / KCC related) | PM-KISAN / State agriculture | https://pmkisan.gov.in/ | Varies | No universal specimen | State/scheme-specific | Varies | Varies | **Needs real sample verification** |
| 10 Lakh health (state) | State health schemes | State-specific | Varies | No universal specimen | State-specific | Varies | Varies | **Needs real sample verification** |

## Notes
- This inventory is intentionally conservative. It records public official portals/sources and known layout-variation risks, not verified crop coordinates.
- The system uses synthetic fixtures for automated tests. Synthetic fixtures are **not** official template verification.
- Real calibration requires authorized sample PDFs/specimens or operator-provided samples handled locally (no personal-data retention).
