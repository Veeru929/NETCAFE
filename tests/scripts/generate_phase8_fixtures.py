"""
Generate SYNTHETIC (non-official) ID document fixtures for Phase 8 categories.

These are NOT government-issued documents and NOT official verified samples.
They exist only to test admin-template calibration/cropping/export workflow.
No real personal data is used.
"""
from PIL import Image, ImageDraw, ImageFont
import io, os, json, math

OUT = os.path.join(os.path.dirname(__file__), '..', 'fixtures')
os.makedirs(OUT, exist_ok=True)

def font(size=24):
    for p in [
        '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',
        '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
        '/usr/share/fonts/truetype/liberation2/LiberationSans-Regular.ttf',
    ]:
        if os.path.exists(p):
            return ImageFont.truetype(p, size)
    return ImageFont.load_default()

def bold(size=24):
    for p in [
        '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
        '/usr/share/fonts/truetype/liberation2/LiberationSans-Bold.ttf',
        '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',
    ]:
        if os.path.exists(p):
            return ImageFont.truetype(p, size)
    return ImageFont.load_default()

def save_pdf(img, name):
    path = os.path.join(OUT, name)
    img.convert('RGB').save(path, 'PDF', resolution=300.0)
    print('wrote', path)
    return path

def A4():
    # A4 at ~150dpi for fixture generation (enough for pipeline)
    return Image.new('RGB', (1240, 1754), 'white')

def mm_to_px(mm, dpi=150):
    return int(round(mm / 25.4 * dpi))

def card_size_px(dpi=150):
    # CR80 85.6 x 53.98 mm
    return (mm_to_px(85.6, dpi), mm_to_px(53.98, dpi))

def draw_card_base(draw, x, y, w, h, fill=(240,248,255), border=(60,90,140), radius=10):
    draw.rounded_rectangle([x,y,x+w,y+h], radius=radius, fill=fill, outline=border, width=3)

def draw_placeholder_photo(draw, x, y, w, h):
    draw.rectangle([x,y,x+w,y+h], fill=(210,225,235), outline=(120,140,160), width=2)
    draw.line([x,y,x+w,y+h], fill=(150,170,190), width=1)
    draw.line([x+w,y,x,y+h], fill=(150,170,190), width=1)
    draw.text((x+8, y+h//2-8), 'PHOTO', fill=(100,120,140), font=font(12))

def draw_qr_placeholder(draw, x, y, size, label='QR'):
    draw.rectangle([x,y,x+size,y+size], fill='white', outline=(40,40,40), width=2)
    # fake QR pattern
    cell = max(3, size//10)
    for i in range(0, size-cell, cell):
        for j in range(0, size-cell, cell):
            if (i//cell + j//cell) % 2 == 0 or (i<cell*3 and j<cell*3) or (i>size-cell*4 and j<cell*3) or (i<cell*3 and j>size-cell*4):
                if ((i*j + i + j) % 3 != 0):
                    draw.rectangle([x+i, y+j, x+i+cell-1, y+j+cell-1], fill=(30,30,30))
    draw.rectangle([x+4,y+4,x+cell*3,y+cell*3], outline=(0,0,0), width=2)
    draw.rectangle([x+size-cell*3-4,y+4,x+size-4,y+cell*3], outline=(0,0,0), width=2)
    draw.rectangle([x+4,y+size-cell*3-4,x+cell*3,y+size-4], outline=(0,0,0), width=2)

def norm_rect(x,y,w,h,W,H):
    return {'x': round(x/W,6), 'y': round(y/H,6), 'w': round(w/W,6), 'h': round(h/H,6)}

def make_side_by_side(name, meta, front_draw_fn, back_draw_fn=None, card_y=260, card_x=60, gap=40, header='SYNTHETIC SAMPLE — NOT A REAL GOVERNMENT DOCUMENT'):
    img = A4(); W,H = img.size
    d = ImageDraw.Draw(img)
    # header
    d.rectangle([0,0,W,70], fill=(245,245,245))
    d.text((40,20), header, fill=(120,40,40), font=bold(20))
    d.text((40,48), f"Fixture: {name}  (synthetic / for calibration test only)", fill=(100,100,100), font=font(14))
    cw,ch = card_size_px(150)
    # front
    front_draw_fn(d, card_x, card_y, cw, ch)
    fx,fy,fw,fh = card_x, card_y, cw, ch
    # back
    bx,by,bw,bh = None,None,None,None
    if back_draw_fn:
        bx,by = card_x + cw + gap, card_y
        bw,bh = cw,ch
        back_draw_fn(d, bx, by, bw, bh)
    # labels under cards
    d.text((card_x, card_y+ch+10), 'FRONT (synthetic)', fill=(80,80,80), font=font(12))
    if back_draw_fn:
        d.text((card_x+cw+gap, card_y+ch+10), 'BACK (synthetic)', fill=(80,80,80), font=font(12))
    save_pdf(img, name)
    result = {'fixture': name, 'pageWidth': W, 'pageHeight': H, 'front': norm_rect(fx,fy,fw,fh,W,H)}
    if back_draw_fn:
        result['back'] = norm_rect(bx,by,bw,bh,W,H)
    else:
        result['back'] = None
    result.update(meta)
    return result

def make_single_card(name, meta, draw_fn, card_y=260, card_x=60):
    return make_side_by_side(name, meta, draw_fn, back_draw_fn=None, card_y=card_y, card_x=card_x)

results = []

# ---------- DL (Parivahan/Sarathi) variant 1 ----------
def dl_front(d,x,y,w,h):
    draw_card_base(d,x,y,w,h,fill=(245,252,245),border=(40,100,70))
    d.rectangle([x,y,x+w,y+38], fill=(40,100,70))
    d.text((x+10,y+8), 'UNION OF INDIA - DRIVING LICENCE', fill='white', font=bold(16))
    d.text((x+10,y+44), 'State: SAMPLE STATE (SYNTHETIC)', fill=(30,60,40), font=font(13))
    draw_placeholder_photo(d, x+12, y+70, 85, 100)
    d.text((x+110,y+70), 'Name: SAMPLE HOLDER', fill=(20,20,20), font=font(14))
    d.text((x+110,y+92), 'DL No: SS00 20240000000', fill=(20,20,20), font=font(13))
    d.text((x+110,y+114), 'DOB: 01-01-1990', fill=(20,20,20), font=font(13))
    d.text((x+110,y+136), 'Valid Till: 01-01-2030', fill=(20,20,20), font=font(13))
    d.text((x+110,y+158), 'S/o: SAMPLE PARENT', fill=(20,20,20), font=font(12))
    d.text((x+10,y+h-28), 'Issue: 01-01-2024  |  Auth: SAMPLE RTO', fill=(50,60,50), font=font(11))
def dl_back(d,x,y,w,h):
    draw_card_base(d,x,y,w,h,fill=(250,255,250),border=(40,100,70))
    d.rectangle([x,y,x+w,y+38], fill=(60,120,80))
    d.text((x+10,y+8), 'DRIVING LICENCE - BACK (SAMPLE)', fill='white', font=bold(16))
    d.text((x+12,y+52), 'Vehicle Class: LMV / MCWG', fill=(20,20,20), font=font(13))
    d.text((x+12,y+76), 'Address: 123 SAMPLE ROAD, SAMPLE CITY', fill=(20,20,20), font=font(12))
    d.text((x+12,y+98), 'SAMPLE STATE - 000000', fill=(20,20,20), font=font(12))
    d.text((x+12,y+130), 'Emergency: 0000000000', fill=(20,20,20), font=font(12))
    draw_qr_placeholder(d, x+w-110, y+60, 90)
    d.text((x+12,y+h-28), 'SYNTHETIC - NOT VALID', fill=(150,60,60), font=font(11))
results.append(make_side_by_side('dl_parivahan_v1_synthetic.pdf',
    {'category':'dl','issuer':'Parivahan / State Transport (Sarathi)','variant':'DL Card v1 (synthetic)','notes':'Synthetic DL sample; not a real licence.'},
    dl_front, dl_back, card_y=260, card_x=60, gap=40))

# ---------- DL variant 2 (different position) ----------
results.append(make_side_by_side('dl_parivahan_v2_synthetic.pdf',
    {'category':'dl','issuer':'Parivahan / State Transport (Sarathi)','variant':'DL Card v2 (synthetic, alternate position)','notes':'Synthetic DL sample; alternate layout position.'},
    dl_front, dl_back, card_y=520, card_x=80, gap=30))

# ---------- Ayushman / PM-JAY ----------
def ayush_front(d,x,y,w,h):
    draw_card_base(d,x,y,w,h,fill=(255,250,235),border=(190,120,20))
    d.rectangle([x,y,x+w,y+38], fill=(200,130,20))
    d.text((x+10,y+8), 'AYUSHMAN BHARAT - PM-JAY', fill='white', font=bold(16))
    draw_placeholder_photo(d, x+12, y+56, 80, 96)
    d.text((x+105,y+58), 'Name: SAMPLE BENEFICIARY', fill=(30,30,30), font=font(13))
    d.text((x+105,y+82), 'PMJAY ID: 0000-0000-0000', fill=(30,30,30), font=font(12))
    d.text((x+105,y+106), 'YOB: 1985  |  Gender: X', fill=(30,30,30), font=font(12))
    d.text((x+105,y+130), 'State: SAMPLE STATE', fill=(30,30,30), font=font(12))
    d.text((x+10,y+h-28), 'National Health Authority (SAMPLE)', fill=(90,70,20), font=font(11))
def ayush_back(d,x,y,w,h):
    draw_card_base(d,x,y,w,h,fill=(255,252,240),border=(190,120,20))
    d.rectangle([x,y,x+w,y+38], fill=(210,150,30))
    d.text((x+10,y+8), 'PM-JAY CARD BACK (SAMPLE)', fill='white', font=bold(16))
    draw_qr_placeholder(d, x+12, y+55, 95)
    d.text((x+120,y+58), 'Family ID: FAM-000000', fill=(30,30,30), font=font(12))
    d.text((x+120,y+82), 'Helpline: 14555 (sample)', fill=(30,30,30), font=font(12))
    d.text((x+120,y+106), 'Cashless benefit scheme', fill=(30,30,30), font=font(11))
    d.text((x+120,y+128), 'Not a real card', fill=(150,60,60), font=font(11))
    d.text((x+10,y+h-28), 'SYNTHETIC - NOT VALID', fill=(150,60,60), font=font(11))
results.append(make_side_by_side('ayushman_pmjay_v1_synthetic.pdf',
    {'category':'ayushman','issuer':'National Health Authority (PM-JAY)','variant':'Ayushman PM-JAY v1 (synthetic)','notes':'Synthetic PM-JAY card sample.'},
    ayush_front, ayush_back, card_y=280, card_x=60, gap=40))

# ---------- Ayushman state co-branded variant ----------
def ayush_state_front(d,x,y,w,h):
    draw_card_base(d,x,y,w,h,fill=(255,248,240),border=(180,90,30))
    d.rectangle([x,y,x+w,y+38], fill=(180,90,30))
    d.text((x+10,y+8), 'STATE HEALTH + AYUSHMAN BHARAT', fill='white', font=bold(15))
    draw_placeholder_photo(d, x+12, y+56, 80, 96)
    d.text((x+105,y+58), 'Name: SAMPLE BENEFICIARY', fill=(30,30,30), font=font(13))
    d.text((x+105,y+82), 'Card: STATE-PMJAY-0000', fill=(30,30,30), font=font(12))
    d.text((x+105,y+106), 'District: SAMPLE', fill=(30,30,30), font=font(12))
    d.text((x+105,y+130), 'Co-branded (SYNTHETIC)', fill=(90,60,20), font=font(11))
def ayush_state_back(d,x,y,w,h):
    draw_card_base(d,x,y,w,h,fill=(255,252,245),border=(180,90,30))
    d.rectangle([x,y,x+w,y+38], fill=(190,110,40))
    d.text((x+10,y+8), 'STATE SCHEME BACK (SAMPLE)', fill='white', font=bold(15))
    draw_qr_placeholder(d, x+w-110, y+55, 90)
    d.text((x+12,y+60), 'Valid at empanelled hospitals', fill=(30,30,30), font=font(11))
    d.text((x+12,y+84), 'Helpline: 104 (sample)', fill=(30,30,30), font=font(11))
    d.text((x+12,y+120), 'SYNTHETIC - NOT VALID', fill=(150,60,60), font=font(11))
results.append(make_side_by_side('ayushman_state_cobranded_v1_synthetic.pdf',
    {'category':'ayushman','issuer':'State Health Scheme (co-branded PM-JAY)','variant':'State co-branded Ayushman v1 (synthetic)','notes':'Synthetic co-branded sample. Real state layouts vary.'},
    ayush_state_front, ayush_state_back, card_y=600, card_x=70, gap=30))

# ---------- ABHA (single-sided card representation) ----------
def abha_front(d,x,y,w,h):
    draw_card_base(d,x,y,w,h,fill=(240,252,250),border=(20,130,110))
    d.rectangle([x,y,x+w,y+40], fill=(20,130,110))
    d.text((x+10,y+9), 'AYUSHMAN BHARAT HEALTH ACCOUNT', fill='white', font=bold(15))
    d.text((x+10,y+48), 'ABHA (Health ID) - SAMPLE', fill=(20,80,70), font=font(13))
    draw_placeholder_photo(d, x+12, y+72, 78, 94)
    d.text((x+102,y+74), 'Name: SAMPLE PERSON', fill=(20,20,20), font=font(14))
    d.text((x+102,y+98), 'ABHA No: 00-0000-0000-0000', fill=(20,20,20), font=font(13))
    d.text((x+102,y+122), 'ABHA Addr: sample@abdm', fill=(20,20,20), font=font(12))
    d.text((x+102,y+146), 'DOB: 01/01/1990  M/F/X', fill=(20,20,20), font=font(12))
    draw_qr_placeholder(d, x+w-105, y+68, 90)
    d.text((x+10,y+h-26), 'SYNTHETIC SAMPLE - NOT A REAL ABHA', fill=(150,60,60), font=font(10))
results.append(make_single_card('abha_card_v1_synthetic.pdf',
    {'category':'abha','issuer':'NHA / ABDM','variant':'ABHA card v1 (synthetic, single-sided)','notes':'Synthetic ABHA card. Not an ABHA certificate. Single-sided card representation.'},
    abha_front, card_y=300, card_x=80))

# ---------- APAAR / ABC ID ----------
def apaar_front(d,x,y,w,h):
    draw_card_base(d,x,y,w,h,fill=(245,245,255),border=(70,60,160))
    d.rectangle([x,y,x+w,y+38], fill=(70,60,160))
    d.text((x+10,y+8), 'APAAR / ABC STUDENT ID (SAMPLE)', fill='white', font=bold(15))
    draw_placeholder_photo(d, x+12, y+56, 78, 96)
    d.text((x+102,y+58), 'Name: SAMPLE STUDENT', fill=(20,20,30), font=font(13))
    d.text((x+102,y+82), 'APAAR ID: 0000 0000 0000', fill=(20,20,30), font=font(13))
    d.text((x+102,y+106), 'Institution: SAMPLE COLLEGE', fill=(20,20,30), font=font(11))
    d.text((x+102,y+128), 'DOB: 01-01-2002', fill=(20,20,30), font=font(12))
    d.text((x+10,y+h-26), 'Academic Bank of Credits (SYNTHETIC)', fill=(80,70,130), font=font(10))
def apaar_back(d,x,y,w,h):
    draw_card_base(d,x,y,w,h,fill=(248,248,255),border=(70,60,160))
    d.rectangle([x,y,x+w,y+38], fill=(90,80,170))
    d.text((x+10,y+8), 'APAAR / ABC BACK (SAMPLE)', fill='white', font=bold(15))
    draw_qr_placeholder(d, x+w-110, y+58, 90)
    d.text((x+12,y+60), 'One Nation One Student ID', fill=(30,30,40), font=font(12))
    d.text((x+12,y+86), 'APAAR: 0000 0000 0000', fill=(30,30,40), font=font(12))
    d.text((x+12,y+120), 'SYNTHETIC - NOT VALID', fill=(150,60,60), font=font(11))
results.append(make_side_by_side('apaar_abc_v1_synthetic.pdf',
    {'category':'apaar','issuer':'Ministry of Education / APAAR','variant':'APAAR ABC ID v1 (synthetic)','notes':'Synthetic APAAR/ABC card. Not a real student document.'},
    apaar_front, apaar_back, card_y=320, card_x=60, gap=40))

# ---------- PMJAY (distinct category) ----------
def pmjay_front(d,x,y,w,h):
    draw_card_base(d,x,y,w,h,fill=(255,248,235),border=(170,100,20))
    d.rectangle([x,y,x+w,y+38], fill=(170,100,20))
    d.text((x+10,y+8), 'PM-JAY BENEFICIARY CARD (SAMPLE)', fill='white', font=bold(15))
    draw_placeholder_photo(d, x+12, y+56, 80, 96)
    d.text((x+105,y+58), 'Name: SAMPLE BENEFICIARY', fill=(30,30,30), font=font(13))
    d.text((x+105,y+82), 'ID: PMJAY-0000-0000', fill=(30,30,30), font=font(12))
    d.text((x+105,y+106), 'Family: FAM-000000', fill=(30,30,30), font=font(12))
    d.text((x+105,y+130), 'NHA (SYNTHETIC)', fill=(90,70,20), font=font(11))
def pmjay_back(d,x,y,w,h):
    draw_card_base(d,x,y,w,h,fill=(255,252,242),border=(170,100,20))
    d.rectangle([x,y,x+w,y+38], fill=(190,120,30))
    d.text((x+10,y+8), 'PM-JAY BACK (SAMPLE)', fill='white', font=bold(15))
    draw_qr_placeholder(d, x+12, y+55, 95)
    d.text((x+120,y+60), 'Pradhan Mantri Jan Arogya Yojana', fill=(30,30,30), font=font(10))
    d.text((x+120,y+86), 'Cashless / paperless', fill=(30,30,30), font=font(11))
    d.text((x+120,y+120), 'SYNTHETIC - NOT VALID', fill=(150,60,60), font=font(11))
results.append(make_side_by_side('pmjay_card_v1_synthetic.pdf',
    {'category':'pmjay','issuer':'National Health Authority (PM-JAY)','variant':'PM-JAY card v1 (synthetic)','notes':'Synthetic PM-JAY card. Distinct category from Ayushman; real layouts may overlap/vary.'},
    pmjay_front, pmjay_back, card_y=650, card_x=60, gap=40))

# ---------- Health 10 Lakh (state scheme) ----------
def h10_front(d,x,y,w,h):
    draw_card_base(d,x,y,w,h,fill=(255,245,245),border=(180,50,60))
    d.rectangle([x,y,x+w,y+38], fill=(180,50,60))
    d.text((x+10,y+8), 'STATE HEALTH CARD (10 LAKH) SAMPLE', fill='white', font=bold(14))
    draw_placeholder_photo(d, x+12, y+56, 78, 96)
    d.text((x+102,y+58), 'Name: SAMPLE BENEFICIARY', fill=(30,30,30), font=font(13))
    d.text((x+102,y+82), 'Card No: H10L-0000-0000', fill=(30,30,30), font=font(12))
    d.text((x+102,y+106), 'Scheme: SAMPLE STATE 10 Lakh', fill=(30,30,30), font=font(11))
    d.text((x+102,y+130), 'District: SAMPLE', fill=(30,30,30), font=font(12))
def h10_back(d,x,y,w,h):
    draw_card_base(d,x,y,w,h,fill=(255,250,250),border=(180,50,60))
    d.rectangle([x,y,x+w,y+38], fill=(200,70,80))
    d.text((x+10,y+8), 'STATE HEALTH BACK (SAMPLE)', fill='white', font=bold(14))
    draw_qr_placeholder(d, x+w-110, y+58, 90)
    d.text((x+12,y+62), 'Coverage: Rs. 10,00,000 (sample)', fill=(30,30,30), font=font(11))
    d.text((x+12,y+88), 'State-specific scheme', fill=(30,30,30), font=font(11))
    d.text((x+12,y+122), 'SYNTHETIC - NOT VALID', fill=(150,60,60), font=font(11))
results.append(make_side_by_side('health10lakh_state_v1_synthetic.pdf',
    {'category':'health10lakh','issuer':'State Health Scheme (sample)','variant':'10 Lakh Health Card v1 (synthetic state variant)','notes':'Synthetic state-scheme sample. Real state layouts vary; do not assume universal format.'},
    h10_front, h10_back, card_y=320, card_x=60, gap=40))

# ---------- e-Shram ----------
def eshram_front(d,x,y,w,h):
    draw_card_base(d,x,y,w,h,fill=(255,250,240),border=(200,110,30))
    d.rectangle([x,y,x+w,y+38], fill=(210,120,30))
    d.text((x+10,y+8), 'e-SHRAM CARD (Ministry of Labour)', fill='white', font=bold(15))
    draw_placeholder_photo(d, x+12, y+56, 78, 96)
    d.text((x+102,y+58), 'Name: SAMPLE WORKER', fill=(20,20,20), font=font(13))
    d.text((x+102,y+82), 'UAN (e-Shram): 0000-0000-0000', fill=(20,20,20), font=font(11))
    d.text((x+102,y+106), 'DOB: 01/01/1985', fill=(20,20,20), font=font(12))
    d.text((x+102,y+130), 'Occupation: SAMPLE', fill=(20,20,20), font=font(12))
def eshram_back(d,x,y,w,h):
    draw_card_base(d,x,y,w,h,fill=(255,252,245),border=(200,110,30))
    d.rectangle([x,y,x+w,y+38], fill=(220,140,50))
    d.text((x+10,y+8), 'e-SHRAM BACK (SAMPLE)', fill='white', font=bold(15))
    draw_qr_placeholder(d, x+w-110, y+58, 90)
    d.text((x+12,y+60), 'Ministry of Labour & Employment', fill=(30,30,30), font=font(11))
    d.text((x+12,y+84), 'NDUW - Unorganised Worker', fill=(30,30,30), font=font(11))
    d.text((x+12,y+120), 'SYNTHETIC - NOT VALID', fill=(150,60,60), font=font(11))
results.append(make_side_by_side('eshram_v1_synthetic.pdf',
    {'category':'eshram','issuer':'Ministry of Labour & Employment','variant':'e-Shram card v1 (synthetic)','notes':'Synthetic e-Shram sample. Do not confuse e-Shram UAN with EPFO UAN card.'},
    eshram_front, eshram_back, card_y=320, card_x=60, gap=40))

# ---------- UAN (EPFO) ----------
def uan_front(d,x,y,w,h):
    draw_card_base(d,x,y,w,h,fill=(240,250,255),border=(20,100,160))
    d.rectangle([x,y,x+w,y+38], fill=(20,100,160))
    d.text((x+10,y+8), 'EPFO UAN CARD (SAMPLE)', fill='white', font=bold(16))
    draw_placeholder_photo(d, x+12, y+56, 78, 96)
    d.text((x+102,y+58), 'Name: SAMPLE MEMBER', fill=(20,20,20), font=font(13))
    d.text((x+102,y+82), 'UAN: 000000000000', fill=(20,20,20), font=font(14))
    d.text((x+102,y+108), 'Father: SAMPLE PARENT', fill=(20,20,20), font=font(12))
    d.text((x+102,y+132), 'DOB: 01/01/1990', fill=(20,20,20), font=font(12))
def uan_back(d,x,y,w,h):
    draw_card_base(d,x,y,w,h,fill=(245,252,255),border=(20,100,160))
    d.rectangle([x,y,x+w,y+38], fill=(40,120,180))
    d.text((x+10,y+8), 'UAN BACK (SAMPLE)', fill='white', font=bold(16))
    draw_qr_placeholder(d, x+w-110, y+58, 90)
    d.text((x+12,y+62), 'Employees Provident Fund Org.', fill=(30,30,30), font=font(11))
    d.text((x+12,y+86), 'Member ID: SAMPLE', fill=(30,30,30), font=font(11))
    d.text((x+12,y+122), 'SYNTHETIC - NOT VALID', fill=(150,60,60), font=font(11))
results.append(make_side_by_side('uan_epfo_v1_synthetic.pdf',
    {'category':'uan','issuer':'EPFO','variant':'EPFO UAN card v1 (synthetic)','notes':'Synthetic EPFO UAN sample. Distinct from e-Shram.'},
    uan_front, uan_back, card_y=600, card_x=60, gap=40))

# ---------- UDID ----------
def udid_front(d,x,y,w,h):
    draw_card_base(d,x,y,w,h,fill=(245,245,250),border=(90,60,120))
    d.rectangle([x,y,x+w,y+38], fill=(90,60,120))
    d.text((x+10,y+8), 'UNIQUE DISABILITY ID (UDID) SAMPLE', fill='white', font=bold(14))
    draw_placeholder_photo(d, x+12, y+56, 78, 96)
    d.text((x+102,y+58), 'Name: SAMPLE PERSON', fill=(20,20,20), font=font(13))
    d.text((x+102,y+82), 'UDID: XXXX-XXXX-XXXX', fill=(20,20,20), font=font(12))
    d.text((x+102,y+106), 'Disability Type: SAMPLE', fill=(20,20,20), font=font(11))
    d.text((x+102,y+130), 'Valid: SAMPLE', fill=(20,20,20), font=font(11))
def udid_back(d,x,y,w,h):
    draw_card_base(d,x,y,w,h,fill=(248,246,252),border=(90,60,120))
    d.rectangle([x,y,x+w,y+38], fill=(110,80,140))
    d.text((x+10,y+8), 'UDID BACK (SAMPLE)', fill='white', font=bold(14))
    draw_qr_placeholder(d, x+w-110, y+58, 90)
    d.text((x+12,y+62), 'DEPwD / Swavlamban Card', fill=(30,30,30), font=font(11))
    d.text((x+12,y+86), 'Issuer: SAMPLE STATE', fill=(30,30,30), font=font(11))
    d.text((x+12,y+122), 'SYNTHETIC - NOT VALID', fill=(150,60,60), font=font(11))
results.append(make_side_by_side('udid_v1_synthetic.pdf',
    {'category':'udid','issuer':'DEPwD / State UDID','variant':'UDID card v1 (synthetic)','notes':'Synthetic UDID card sample. Not a disability certificate.'},
    udid_front, udid_back, card_y=320, card_x=60, gap=40))

# ---------- KISAN variants (distinct) ----------
def pmkisan_front(d,x,y,w,h):
    draw_card_base(d,x,y,w,h,fill=(245,255,245),border=(40,130,60))
    d.rectangle([x,y,x+w,y+38], fill=(40,130,60))
    d.text((x+10,y+8), 'PM-KISAN (SAMPLE)', fill='white', font=bold(16))
    draw_placeholder_photo(d, x+12, y+56, 78, 96)
    d.text((x+102,y+58), 'Name: SAMPLE FARMER', fill=(20,20,20), font=font(13))
    d.text((x+102,y+82), 'PM-KISAN Reg: 0000000000', fill=(20,20,20), font=font(11))
    d.text((x+102,y+106), 'State: SAMPLE', fill=(20,20,20), font=font(12))
    d.text((x+102,y+130), 'Village: SAMPLE', fill=(20,20,20), font=font(12))
def pmkisan_back(d,x,y,w,h):
    draw_card_base(d,x,y,w,h,fill=(248,255,248),border=(40,130,60))
    d.rectangle([x,y,x+w,y+38], fill=(60,150,80))
    d.text((x+10,y+8), 'PM-KISAN BACK (SAMPLE)', fill='white', font=bold(16))
    draw_qr_placeholder(d, x+w-110, y+58, 90)
    d.text((x+12,y+62), 'Pradhan Mantri Kisan Samman', fill=(30,30,30), font=font(10))
    d.text((x+12,y+122), 'SYNTHETIC - NOT VALID', fill=(150,60,60), font=font(11))
results.append(make_side_by_side('kisan_pmkisan_v1_synthetic.pdf',
    {'category':'kisan','issuer':'PM-KISAN','variant':'PM-KISAN beneficiary card v1 (synthetic)','notes':'Synthetic PM-KISAN sample. Distinct from KCC/State Farmer ID.'},
    pmkisan_front, pmkisan_back, card_y=260, card_x=60, gap=40))

def kcc_front(d,x,y,w,h):
    draw_card_base(d,x,y,w,h,fill=(245,252,245),border=(20,110,80))
    d.rectangle([x,y,x+w,y+38], fill=(20,110,80))
    d.text((x+10,y+8), 'KISAN CREDIT CARD (KCC) SAMPLE', fill='white', font=bold(15))
    draw_placeholder_photo(d, x+12, y+56, 78, 96)
    d.text((x+102,y+58), 'Name: SAMPLE FARMER', fill=(20,20,20), font=font(13))
    d.text((x+102,y+82), 'KCC No: 0000-0000-0000', fill=(20,20,20), font=font(12))
    d.text((x+102,y+106), 'Bank: SAMPLE BANK', fill=(20,20,20), font=font(12))
    d.text((x+102,y+130), 'Branch: SAMPLE', fill=(20,20,20), font=font(12))
def kcc_back(d,x,y,w,h):
    draw_card_base(d,x,y,w,h,fill=(248,255,250),border=(20,110,80))
    d.rectangle([x,y,x+w,y+38], fill=(40,130,100))
    d.text((x+10,y+8), 'KCC BACK (SAMPLE)', fill='white', font=bold(15))
    d.text((x+12,y+62), 'Account: XXXX0000', fill=(30,30,30), font=font(12))
    d.text((x+12,y+88), 'IFSC: SAMP0000000', fill=(30,30,30), font=font(12))
    d.text((x+12,y+122), 'SYNTHETIC - NOT VALID', fill=(150,60,60), font=font(11))
results.append(make_side_by_side('kisan_kcc_v1_synthetic.pdf',
    {'category':'kisan','issuer':'Bank / KCC','variant':'Kisan Credit Card (KCC) v1 (synthetic)','notes':'Synthetic KCC sample. Distinct from PM-KISAN/State Farmer ID.'},
    kcc_front, kcc_back, card_y=580, card_x=60, gap=40))

def farmerid_front(d,x,y,w,h):
    draw_card_base(d,x,y,w,h,fill=(250,255,245),border=(80,140,40))
    d.rectangle([x,y,x+w,y+38], fill=(90,150,40))
    d.text((x+10,y+8), 'STATE FARMER ID (SAMPLE)', fill='white', font=bold(16))
    draw_placeholder_photo(d, x+12, y+56, 78, 96)
    d.text((x+102,y+58), 'Name: SAMPLE FARMER', fill=(20,20,20), font=font(13))
    d.text((x+102,y+82), 'Farmer ID: FRM-000000', fill=(20,20,20), font=font(12))
    d.text((x+102,y+106), 'State: SAMPLE STATE', fill=(20,20,20), font=font(12))
    d.text((x+102,y+130), 'District: SAMPLE', fill=(20,20,20), font=font(12))
def farmerid_back(d,x,y,w,h):
    draw_card_base(d,x,y,w,h,fill=(252,255,248),border=(80,140,40))
    d.rectangle([x,y,x+w,y+38], fill=(100,160,60))
    d.text((x+10,y+8), 'FARMER ID BACK (SAMPLE)', fill='white', font=bold(16))
    draw_qr_placeholder(d, x+w-110, y+58, 90)
    d.text((x+12,y+62), 'Farmer Registry / State ID', fill=(30,30,30), font=font(11))
    d.text((x+12,y+122), 'SYNTHETIC - NOT VALID', fill=(150,60,60), font=font(11))
results.append(make_side_by_side('kisan_farmerid_state_v1_synthetic.pdf',
    {'category':'kisan','issuer':'State Farmer Registry (sample)','variant':'State Farmer ID v1 (synthetic)','notes':'Synthetic state Farmer Registry ID sample. Distinct from PM-KISAN/KCC.'},
    farmerid_front, farmerid_back, card_y=900, card_x=60, gap=40))

# ---------- Labour / BOCW state variants ----------
def labour_front(state_name, color):
    def fn(d,x,y,w,h):
        draw_card_base(d,x,y,w,h,fill=(255,252,240),border=color)
        d.rectangle([x,y,x+w,y+38], fill=color)
        d.text((x+10,y+8), f'{state_name} BOCW / LABOUR CARD', fill='white', font=bold(14))
        draw_placeholder_photo(d, x+12, y+56, 78, 96)
        d.text((x+102,y+58), 'Name: SAMPLE WORKER', fill=(20,20,20), font=font(13))
        d.text((x+102,y+82), 'Reg No: LB-000000', fill=(20,20,20), font=font(12))
        d.text((x+102,y+106), f'State: {state_name}', fill=(20,20,20), font=font(12))
        d.text((x+102,y+130), 'Trade: SAMPLE', fill=(20,20,20), font=font(12))
    return fn
def labour_back(state_name, color):
    def fn(d,x,y,w,h):
        draw_card_base(d,x,y,w,h,fill=(255,253,245),border=color)
        d.rectangle([x,y,x+w,y+38], fill=color)
        d.text((x+10,y+8), f'{state_name} BOCW BACK (SAMPLE)', fill='white', font=bold(14))
        draw_qr_placeholder(d, x+w-110, y+58, 90)
        d.text((x+12,y+62), 'Building & Other Construction Worker', fill=(30,30,30), font=font(10))
        d.text((x+12,y+86), 'State Labour Welfare Board', fill=(30,30,30), font=font(10))
        d.text((x+12,y+122), 'SYNTHETIC - NOT VALID', fill=(150,60,60), font=font(11))
    return fn

results.append(make_side_by_side('labour_up_bocw_v1_synthetic.pdf',
    {'category':'labour','issuer':'Uttar Pradesh BOCW Board','variant':'UP BOCW Labour Card v1 (synthetic)','notes':'Synthetic UP labour/BOCW sample. Real layouts vary by state and revision.'},
    labour_front('Uttar Pradesh',(170,120,30)), labour_back('Uttar Pradesh',(190,140,40)), card_y=260, card_x=60, gap=40))

results.append(make_side_by_side('labour_bihar_bocw_v1_synthetic.pdf',
    {'category':'labour','issuer':'Bihar BOCW Board','variant':'Bihar BOCW Labour Card v1 (synthetic)','notes':'Synthetic Bihar labour/BOCW sample. Real layouts vary.'},
    labour_front('Bihar',(140,90,40)), labour_back('Bihar',(160,110,50)), card_y=600, card_x=70, gap=30))

results.append(make_side_by_side('labour_rajasthan_bocw_v1_synthetic.pdf',
    {'category':'labour','issuer':'Rajasthan BOCW Board','variant':'Rajasthan BOCW Labour Card v1 (synthetic)','notes':'Synthetic Rajasthan labour/BOCW sample. Real layouts vary.'},
    labour_front('Rajasthan',(150,80,30)), labour_back('Rajasthan',(170,100,40)), card_y=950, card_x=60, gap=40))

# ---------- manifest ----------
manifest = {
    'note': 'SYNTHETIC FIXTURES ONLY. No real personal/government identity data. For NetCafe Phase 8 admin-template calibration workflow testing.',
    'generatedAt': '2026-12-11',
    'count': len(results),
    'fixtures': results,
}
with open(os.path.join(OUT, 'phase8_manifest.json'), 'w') as f:
    json.dump(manifest, f, indent=2)
print('manifest fixtures:', len(results))
