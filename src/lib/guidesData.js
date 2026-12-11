export const GUIDES = [
  {
    slug: 'id-card-size-cm-inch-mm',
    title: 'ID Card Size in cm, inch, mm (CR80 Standard)',
    short: 'Exact Indian ID card dimensions in mm, cm, inches, and pixels for perfect PVC prints.',
    category: 'Sizing',
    updated: 'November 2026',
    intro: 'If your printed ID card comes out too small or doesn’t fit the PVC pouch, the size settings are usually the reason. This guide gives you the exact CR80 ID card dimensions used by most Indian ID cards and the correct pixel size for 300 DPI printing.',
    sections: [
      { heading: 'Standard CR80 ID card size', paragraphs: [
        'Most Indian ID cards (Aadhaar, PAN, Voter ID, Driving Licence, Ayushman, e-Shram, ABHA, etc.) are printed to the CR80 / ISO/IEC 7810 ID-1 standard.',
        'Exact size: 85.60 mm × 53.98 mm (commonly rounded to 85.6 × 54 mm). In centimeters that is 8.56 × 5.40 cm. In inches that is 3.370 × 2.125 inches.'
      ]},
      { heading: 'Pixel size at 300 DPI', paragraphs: [
        'For sharp printing, use 300 DPI. At 300 DPI, a CR80 card is 1011 × 638 pixels. This is the size NETCAFE uses for card outputs.'
      ]},
      { heading: 'Quick reference table', table: {
        headers: ['Unit', 'Width', 'Height'],
        rows: [
          ['Millimeters (mm)', '85.60 mm', '53.98 mm'],
          ['Centimeters (cm)', '8.56 cm', '5.40 cm'],
          ['Inches (in)', '3.370 in', '2.125 in'],
          ['Pixels @ 300 DPI', '1011 px', '638 px'],
        ]
      }},
      { heading: 'Common printing mistake', paragraphs: [
        'The most common mistake is printing with “Fit to Page” or “Shrink to Printable Area”. This shrinks the card by a few percent and makes it loose in the pouch. Always print at 100% Actual Size on A4 paper.'
      ]}
    ]
  },
  {
    slug: 'cr80-print-settings',
    title: 'CR80 100% Print Settings (Chrome/Edge)',
    short: 'The exact browser print settings to get perfect-size PVC card prints every time.',
    category: 'Printing',
    updated: 'November 2026',
    intro: 'Correct print settings matter as much as correct cropping. Use these settings in Chrome or Edge to print NETCAFE A4 sheets at the exact CR80 card size.',
    sections: [
      { heading: 'Recommended print settings', bullets: [
        'Paper size: A4',
        'Scale: 100% (Actual Size)',
        'Margins: None (or Default only if None is unavailable, but verify size)',
        'Background graphics: ON',
        'Layout: Portrait',
        'Printer quality: High / Best / Photo (if using photo paper)',
      ]},
      { heading: 'Step-by-step in Chrome / Edge', paragraphs: [
        '1. Open the downloaded A4 sheet or click Print Now in NETCAFE.',
        '2. In the print dialog, choose your printer.',
        '3. Set Paper size to A4.',
        '4. Set Scale to 100% (not “Fit to printable area”).',
        '5. Open “More settings” and turn on Background graphics.',
        '6. Print a test page and measure the card (should be 85.6 × 54 mm).'
      ]},
      { heading: 'Paper recommendations', paragraphs: [
        'For pouch lamination, use 180–260 GSM glossy photo paper. For direct PVC card tray printing, use the printer’s PVC tray settings and the correct card media profile.'
      ]},
      { heading: 'If the card prints small', paragraphs: [
        'Recheck Scale (must be 100%). Also confirm the PDF/image viewer is not adding extra margins. When in doubt, print the A4 PNG downloaded from NETCAFE and use the browser print dialog.'
      ]}
    ]
  },
  {
    slug: 'pvc-dragon-sheet-vs-pvc-tray',
    title: 'PVC Dragon Sheet vs PVC Tray Printing',
    short: 'Which PVC card printing method is better for your shop? A practical comparison.',
    category: 'PVC Printing',
    updated: 'November 2026',
    intro: 'There are two common ways to make PVC ID cards in local shops: Dragon sheet (lamination/fusing) and direct PVC tray printing. Here’s how to choose.',
    sections: [
      { heading: 'PVC Dragon Sheet (fusing method)', paragraphs: [
        'You print the design on special paper, place it with PVC sheets in a fusing tray, and heat-press it. This is popular for bulk work and gives durable cards when done correctly.',
      ], bullets: [
        'Pros: durable, good for bulk, professional finish',
        'Cons: needs heat press, more setup, higher initial cost',
        'Best for: high-volume CSC/cyber cafes'
      ]},
      { heading: 'PVC Card Tray (inkjet printer tray)', paragraphs: [
        'You print directly onto a blank PVC card using a compatible printer (like Epson models with PVC tray support). It’s faster for single cards.',
      ], bullets: [
        'Pros: quick for 1–2 cards, simple workflow',
        'Cons: printer compatibility required, ink cost, card surface quality varies',
        'Best for: low-volume, quick walk-in jobs'
      ]},
      { heading: 'Which one should you use?', paragraphs: [
        'If you print many cards daily, Dragon sheet/fusing is usually more economical per card. If you print occasional cards and want speed, a PVC tray setup is convenient. NETCAFE outputs work for both — use the A4 sheet for paper/lamination workflows and the individual front/back PNGs for tray or design workflows.'
      ]}
    ]
  },
  {
    slug: 'fix-aadhaar-qr-not-scanning',
    title: 'Fix Aadhaar QR Not Scanning After Print',
    short: 'Why Aadhaar QR codes fail after printing and how to get a clean, scannable result.',
    category: 'Troubleshooting',
    updated: 'November 2026',
    intro: 'A blurry or shrunken Aadhaar QR code is a common issue. The good news: it’s usually easy to fix with the right print settings.',
    sections: [
      { heading: 'Main reasons QR codes fail', bullets: [
        'Print scale was not 100% (Fit to Page shrinks the QR)',
        'Low print quality / draft mode',
        'Low-quality paper or ink smearing',
        'Over-compression when sharing images on WhatsApp',
        'Dirty scanner camera or low light while scanning',
      ]},
      { heading: 'How to fix it', paragraphs: [
        '1. Reprint at 100% Actual Size (A4, no scaling).',
        '2. Set printer quality to High or Photo.',
        '3. Use glossy/matte photo paper (180+ GSM).',
        '4. Make sure Background graphics is ON.',
        '5. Download the PNG from NETCAFE (don’t screenshot the preview).',
        '6. If laminating, avoid bubbles/wrinkles over the QR area.'
      ]},
      { heading: 'Check the source PDF', paragraphs: [
        'If the QR is already blurry in the original PDF, download the e-Aadhaar again from the official UIDAI portal. NETCAFE preserves the source quality; it cannot restore a low-quality original QR.'
      ]}
    ]
  },
  {
    slug: 'nsdl-vs-utiitsl-epan-pdf-guide',
    title: 'NSDL vs UTIITSL e-PAN PDF Guide',
    short: 'How to crop both NSDL and UTIITSL e-PAN PDFs and handle password formats.',
    category: 'PAN',
    updated: 'November 2026',
    intro: 'e-PAN PDFs can come from NSDL or UTIITSL, and their layouts/password rules can differ. NETCAFE supports both.',
    sections: [
      { heading: 'Two e-PAN sources', paragraphs: [
        'NSDL (Protean) and UTIITSL both issue e-PAN PDFs. The design/layout may look slightly different, but both can be cropped to standard CR80 card size.'
      ]},
      { heading: 'Password format', paragraphs: [
        'In many cases, the e-PAN PDF password is your date of birth in DDMMYYYY format (for individuals). For example, 01 Jan 1990 becomes 01011990. If that doesn’t work, check the instructions from the portal where you downloaded the e-PAN.'
      ]},
      { heading: 'Cropping tips', bullets: [
        'Upload the original PDF (not a screenshot) for best quality.',
        'If the PDF is password-protected, enter the password when prompted.',
        'Check that the front and back are both detected; if not, re-upload a clearer file.',
        'Print at 100% Actual Size on A4 for correct PVC dimensions.'
      ]},
      { heading: 'Use the right tool', paragraphs: [
        'You can use the dedicated PAN Card tool or the Smart Cropper Online with “PAN Card” selected. For batch jobs, use the 5-in-1 tool and choose PAN as the card type.'
      ]}
    ]
  },
  {
    slug: '5-in-1-a4-paper-cost-calculator',
    title: '5-in-1 A4 Paper Cost Math (Save on Prints)',
    short: 'See how much photo paper and lamination cost you can save by batching 5 cards on one A4 sheet.',
    category: 'Savings',
    updated: 'November 2026',
    intro: 'Printing one ID card per A4 sheet wastes paper and pouches. Batching cards on one sheet can cut costs significantly.',
    sections: [
      { heading: 'The simple math', paragraphs: [
        'If you print 1 card per A4 sheet, 5 customers = 5 sheets. With NETCAFE 5-in-1, 5 customers = 1 sheet (in many cases). That’s up to 80% less photo paper for that batch.'
      ]},
      { heading: 'Example savings', table: {
        headers: ['Item', '1 card per sheet', '5-in-1 batch'],
        rows: [
          ['A4 photo sheets for 5 cards', '5 sheets', '1 sheet'],
          ['Paper used', '100%', '20%'],
          ['Cutting/handling time', 'Higher', 'Lower'],
          ['Best for', 'Single urgent card', 'Daily CSC/cyber cafe work'],
        ]
      }},
      { heading: 'Tips to save more', bullets: [
        'Group customer jobs and print in batches of 5.',
        'Use the correct 0.4cm gap layout (NETCAFE does this automatically).',
        'Print at 100% scale to avoid reprints.',
        'Keep a standard paper profile for consistent colors.',
      ]},
      { heading: 'When not to batch', paragraphs: [
        'If a customer needs only one urgent card and you have no other jobs in queue, single-card printing is fine. NETCAFE supports both workflows.'
      ]}
    ]
  },
  {
    slug: 'passport-photo-sheet-sizes-india',
    title: 'Passport Photo Sizes (30/42 on A4) – India Guide',
    short: 'Indian passport photo size, pixel dimensions, and how to print 30 or 42 photos on A4.',
    category: 'Photos',
    updated: 'November 2026',
    intro: 'Passport photo size mistakes can cause reprints or form rejections. Here are the common sizes and the NETCAFE sheet layouts.',
    sections: [
      { heading: 'Standard Indian passport photo size', paragraphs: [
        'The common Indian passport photo size is 35 mm × 45 mm (3.5 cm × 4.5 cm). At 300 DPI, that is 413 × 531 pixels.'
      ]},
      { heading: 'A4 sheet options in NETCAFE', table: {
        headers: ['Layout', 'Grid', 'Photo size', 'Best for'],
        rows: [
          ['30 Photos', '5 × 6', '35 × 45 mm (413×531 px)', 'Standard passport size'],
          ['42 Photos', '6 × 7', '30.5 × 38.1 mm (360×450 px)', 'Maximum copies per sheet'],
        ]
      }},
      { heading: 'Print tips', bullets: [
        'Use 100% Actual Size in print dialog.',
        'Use 180+ GSM glossy photo paper for best results.',
        'Keep face centered with good lighting and plain background.',
        'Turn on high-quality print mode for sharp edges.',
      ]},
      { heading: 'Digital use', paragraphs: [
        'If you need a single photo for an online form, use the “Download Single Photo” option in NETCAFE Passport Photo Studio after cropping.'
      ]}
    ]
  },
  {
    slug: 'pdf-password-formats-indian-documents',
    title: 'Indian ID PDF Password Formats (Aadhaar, PAN, etc.)',
    short: 'Common password patterns for e-Aadhaar and e-PAN PDFs, plus tips when they don’t work.',
    category: 'Passwords',
    updated: 'November 2026',
    intro: 'Password-protected government PDFs are common. Here are the usual password formats and what to try when a file won’t unlock.',
    sections: [
      { heading: 'e-Aadhaar PDF password', paragraphs: [
        'Common format: first 4 letters of your name (as in Aadhaar) in CAPITAL letters + year of birth (YYYY).',
        'Example: Name SURESH KUMAR, birth year 1990 → SURE1990.'
      ], bullets: [
        'Use CAPITAL letters for the name part',
        'Use the name as printed on Aadhaar',
        'If the name has fewer than 4 letters, use the available letters + YYYY (as per UIDAI format)',
      ]},
      { heading: 'e-PAN PDF password', paragraphs: [
        'Common format: date of birth / incorporation in DDMMYYYY.',
        'Example: 01 Jan 1990 → 01011990.'
      ]},
      { heading: 'When the password doesn’t work', bullets: [
        'Check for spelling/initial differences in the name (Aadhaar).',
        'Confirm DOB/year format (PAN/Aadhaar).',
        'Make sure there are no extra spaces when typing/pasting.',
        'Download the PDF again from the official portal if it may be corrupted.',
      ]},
      { heading: 'Privacy note', paragraphs: [
        'In NETCAFE, the password is used in your browser session to unlock the PDF for cropping. It is not saved by NETCAFE.'
      ]}
    ]
  },
  {
    slug: 'fix-color-inversion-health-cards',
    title: 'Fix Health Card Color Inversion / Wrong Colors',
    short: 'How to avoid weird colors when printing health cards like Ayushman/ABHA PDFs.',
    category: 'Troubleshooting',
    updated: 'November 2026',
    intro: 'Some health card PDFs can look odd when printed due to color profiles, browser print settings, or source PDF rendering. Here’s how to fix it.',
    sections: [
      { heading: 'Common causes', bullets: [
        'Background graphics turned off in print dialog',
        'Printer set to grayscale or “ink saver” mode',
        'Wrong paper type setting (plain paper on glossy sheet)',
        'Low-quality source PDF or screenshot',
        'Color management conflicts in printer driver',
      ]},
      { heading: 'Fix checklist', paragraphs: [
        '1. Turn ON Background graphics in the browser print dialog.',
        '2. Set printer to Color (not grayscale).',
        '3. Choose the correct paper type (Glossy Photo Paper if applicable).',
        '4. Use High quality print mode.',
        '5. Download the NETCAFE PNG and print it directly (avoid screenshots).'
      ]},
      { heading: 'For Ayushman / 10 Lakh / ABHA cards', paragraphs: [
        'Use the dedicated card tool in NETCAFE for the correct crop. If the source PDF itself has unusual colors, re-download it from the official portal and try again.'
      ]}
    ]
  },
  {
    slug: 'apaar-abc-id-school-printing-guide',
    title: 'APAAR / ABC ID School Printing Guide',
    short: 'How to crop and print APAAR (ABC ID) cards for students in clean CR80 format.',
    category: 'Education',
    updated: 'November 2026',
    intro: 'Schools and CSC centers often need to print APAAR/ABC ID cards for students. NETCAFE makes it easy to crop them to standard wallet-size PVC cards.',
    sections: [
      { heading: 'What is APAAR / ABC ID?', paragraphs: [
        'APAAR (Automated Permanent Academic Account Registry) is linked to the Academic Bank of Credits (ABC) ecosystem. Students may need a printed card for convenience and records.'
      ]},
      { heading: 'How to print with NETCAFE', paragraphs: [
        '1. Open the APAAR tool in NETCAFE.',
        '2. Upload the student’s APAAR/ABC PDF or image.',
        '3. NETCAFE crops the front and back to CR80 size.',
        '4. Download or print the A4 sheet at 100% Actual Size.'
      ]},
      { heading: 'Batch printing for schools', paragraphs: [
        'If you need to print multiple student cards, use the 5-in-1 tool to place up to 5 cards on one A4 sheet. This saves paper and speeds up bulk work.'
      ]},
      { heading: 'Quality tips', bullets: [
        'Use the original downloaded PDF for best QR clarity.',
        'Print at 300 DPI / High quality.',
        'Verify student details before laminating.',
      ]}
    ]
  },
  {
    slug: 'browser-privacy-ephemeral-pdf-processing',
    title: 'Browser Privacy & Ephemeral PDF Processing',
    short: 'How NETCAFE processes files in your browser and what “no database storage” means.',
    category: 'Privacy',
    updated: 'November 2026',
    intro: 'People often ask whether their Aadhaar/PAN PDFs are uploaded when using an online crop tool. Here’s how NETCAFE approaches privacy.',
    sections: [
      { heading: 'Browser-based processing', paragraphs: [
        'NETCAFE is designed to run the cropping workflow in your browser. When you select a file, the app reads it locally to render, crop, and generate the output sheet.'
      ]},
      { heading: 'No document database', paragraphs: [
        'NETCAFE does not require an account and does not store your uploaded documents, generated cards, or PDF passwords in a NETCAFE database.'
      ]},
      { heading: 'What is stored locally', paragraphs: [
        'Only small preferences like theme mode and accent color may be saved in your browser’s local storage on your device. You can clear this anytime from your browser settings.'
      ]},
      { heading: 'Good safety habits', bullets: [
        'Use your own device/browser when possible.',
        'Close the tab after printing if using a shared computer.',
        'Download outputs to a trusted folder and delete them when no longer needed.',
        'Always verify printed details against the official source document.',
      ]}
    ]
  },
]

export const GUIDES_MAP = Object.fromEntries(GUIDES.map(g => [g.slug, g]))
