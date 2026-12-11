#!/usr/bin/env python3
"""
Generate synthetic, fictional PAN and e-EPIC PDF fixtures for Phase 7.
NO real personal/government IDs are used. All values are fictional placeholders.
These are SYNTHETIC layout fixtures for testing template calibration/workflow,
NOT official/verified government document samples.
"""
from __future__ import annotations
import io, json
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

try:
    import pikepdf
except Exception:
    pikepdf = None

ROOT = Path(__file__).resolve().parents[2]
FIX = ROOT / 'tests' / 'fixtures'
FIX.mkdir(parents=True, exist_ok=True)
OUT_MANIFEST = FIX / 'phase7_manifest.json'

A4_W, A4_H = 595.276, 841.89


def font(size):
    for name in ["/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", "DejaVuSans.ttf", "Arial.ttf"]:
        try:
            return ImageFont.truetype(name, size)
        except Exception:
            pass
    return ImageFont.load_default()


def bold(size):
    for name in ["/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", "DejaVuSans-Bold.ttf", "Arialbd.ttf"]:
        try:
            return ImageFont.truetype(name, size)
        except Exception:
            pass
    return font(size)


def save_bytes(path: Path, data: bytes):
    path.write_bytes(data)
    print(f'wrote {path.relative_to(ROOT)} ({len(data)} bytes)')


def make_image_only_pdf(image: Image.Image, page_size_pt=None) -> bytes:
    if page_size_pt is None:
        w_pt = A4_W
        h_pt = w_pt * (image.height / image.width)
        if h_pt > A4_H + 100:
            h_pt = A4_H
            w_pt = h_pt * (image.width / image.height)
    else:
        w_pt, h_pt = page_size_pt
    img = image.convert('RGB')
    buf = io.BytesIO()
    img.save(buf, format='JPEG', quality=92)
    img_data = buf.getvalue()
    objects = []

    def add(obj):
        objects.append(obj)
        return len(objects)

    add('<< /Type /Catalog /Pages 2 0 R >>')
    add('')
    add(f"<< /Type /XObject /Subtype /Image /Width {img.width} /Height {img.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length {len(img_data)} >>\nstream\n".encode('latin-1') + img_data + b"\nendstream")
    content = f"q {w_pt:.3f} 0 0 {h_pt:.3f} 0 0 cm /Im0 Do Q".encode('latin-1')
    add(f"<< /Length {len(content)} >>\nstream\n".encode('latin-1') + content + b"\nendstream")
    page = add(f"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 {w_pt:.3f} {h_pt:.3f}] /Resources << /XObject << /Im0 3 0 R >> >> /Contents 4 0 R >>")
    objects[1] = f"<< /Type /Pages /Kids [{page} 0 R] /Count 1 >>"
    out = io.BytesIO()
    out.write(b"%PDF-1.4\n%\xe2\xe3\xcf\xd3\n")
    xref = []
    for i, obj in enumerate(objects, start=1):
        xref.append(out.tell())
        if isinstance(obj, bytes):
            out.write(f"{i} 0 obj\n".encode('latin-1'))
            out.write(obj)
            out.write(b"\nendobj\n")
        else:
            out.write(f"{i} 0 obj\n{obj}\nendobj\n".encode('latin-1'))
    xs = out.tell()
    out.write(f"xref\n0 {len(objects)+1}\n".encode('latin-1'))
    out.write(b"0000000000 65535 f \n")
    for p in xref:
        out.write(f"{p:010d} 00000 n \n".encode('latin-1'))
    out.write(f"trailer\n<< /Size {len(objects)+1} /Root 1 0 R >>\nstartxref\n{xs}\n%%EOF\n".encode('latin-1'))
    return out.getvalue()


def make_multipage_image_pdf(images, page_size_pt=None):
    pages = []
    for image in images:
        if page_size_pt is None:
            w_pt = A4_W
            h_pt = w_pt * (image.height / image.width)
            if h_pt > A4_H + 100:
                h_pt = A4_H
                w_pt = h_pt * (image.width / image.height)
        else:
            w_pt, h_pt = page_size_pt
        img = image.convert('RGB')
        buf = io.BytesIO()
        img.save(buf, format='JPEG', quality=92)
        pages.append((img.width, img.height, buf.getvalue(), w_pt, h_pt))
    objects = []

    def add(obj):
        objects.append(obj)
        return len(objects)

    add('<< /Type /Catalog /Pages 2 0 R >>')
    add('')  # pages
    kids = []
    for (iw, ih, img_data, w_pt, h_pt) in pages:
        img_obj = add(f"<< /Type /XObject /Subtype /Image /Width {iw} /Height {ih} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length {len(img_data)} >>\nstream\n".encode('latin-1') + img_data + b"\nendstream")
        content = f"q {w_pt:.3f} 0 0 {h_pt:.3f} 0 0 cm /Im0 Do Q".encode('latin-1')
        content_obj = add(f"<< /Length {len(content)} >>\nstream\n".encode('latin-1') + content + b"\nendstream")
        page_obj = add(f"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 {w_pt:.3f} {h_pt:.3f}] /Resources << /XObject << /Im0 {img_obj} 0 R >> >> /Contents {content_obj} 0 R >>")
        kids.append(page_obj)
    objects[1] = f"<< /Type /Pages /Kids [{' '.join(str(k)+' 0 R' for k in kids)}] /Count {len(kids)} >>"
    out = io.BytesIO()
    out.write(b"%PDF-1.4\n%\xe2\xe3\xcf\xd3\n")
    xref = []
    for i, obj in enumerate(objects, start=1):
        xref.append(out.tell())
        if isinstance(obj, bytes):
            out.write(f"{i} 0 obj\n".encode('latin-1'))
            out.write(obj)
            out.write(b"\nendobj\n")
        else:
            out.write(f"{i} 0 obj\n{obj}\nendobj\n".encode('latin-1'))
    xs = out.tell()
    out.write(f"xref\n0 {len(objects)+1}\n".encode('latin-1'))
    out.write(b"0000000000 65535 f \n")
    for p in xref:
        out.write(f"{p:010d} 00000 n \n".encode('latin-1'))
    out.write(f"trailer\n<< /Size {len(objects)+1} /Root 1 0 R >>\nstartxref\n{xs}\n%%EOF\n".encode('latin-1'))
    return out.getvalue()


def rect_norm(x, y, w, h, W, H):
    return {"x": round(x / W, 6), "y": round(y / H, 6), "w": round(w / W, 6), "h": round(h / H, 6)}


def draw_pan_page(*, W=1654, H=2339, variant='protean', card_y_frac=0.70, left_x_frac=0.06, gap=40, card_w=700, card_h=None, single_sided=False):
    if card_h is None:
        card_h = int(card_w / (85.6 / 53.98))
    img = Image.new('RGB', (W, H), '#fbfbf8')
    d = ImageDraw.Draw(img)

    # Header
    d.rectangle([0, 0, W, 170], fill='#f2f7fb')
    if variant == 'protean':
        title = 'PROTEAN (NSDL) e-PAN - SYNTHETIC SAMPLE'
        sub = 'Fictional layout for template calibration testing'
        issuer = 'Protean / NSDL'
    elif variant == 'utiitsl':
        title = 'UTIITSL e-PAN - SYNTHETIC SAMPLE'
        sub = 'Fictional layout for template calibration testing'
        issuer = 'UTIITSL'
    else:
        title = 'INCOME TAX INSTANT e-PAN - SYNTHETIC SAMPLE'
        sub = 'Fictional layout for template calibration testing'
        issuer = 'Income Tax Department'
    d.text((W/2, 45), title, fill='#1f3a5f', font=bold(34), anchor='mm')
    d.text((W/2, 95), sub, fill='#8b1e1e', font=bold(22), anchor='mm')
    d.text((W/2, 138), 'NOT REAL. NO REAL PAN / PERSONAL DATA. SOFTWARE TEST ONLY.', fill='#555', font=font(20), anchor='mm')

    # instructions
    y = 210
    for line in [
        f'Issuer marker (synthetic): {issuer}',
        'This A4 page simulates an e-PAN download layout for crop-calibration tests.',
        'The card panels below are fictional and must not be treated as real identity documents.',
        'Password note (sample metadata only): DOB DDMMYYYY (not a real credential).',
    ]:
        d.text((90, y), line, fill='#333', font=font(24))
        y += 44

    strip_y = int(H * card_y_frac)
    left_x = int(W * left_x_frac)
    right_x = left_x + card_w + gap

    def draw_pan_front(x, y0, w, h):
        d.rectangle([x, y0, x+w, y0+h], outline='#8a8f94', width=3, fill='#eef3fb')
        d.rectangle([x, y0, x+w, y0+56], fill='#dceaf9')
        d.text((x+w/2, y0+28), 'INCOME TAX DEPARTMENT / SAMPLE', fill='#163a63', font=bold(20), anchor='mm')
        # photo
        d.rectangle([x+28, y0+90, x+180, y0+260], outline='#999', width=2, fill='#dde3ea')
        d.text((x+104, y0+175), 'PHOTO', fill='#666', font=font(18), anchor='mm')
        # fields
        labels = [('Name', 'TEST PERSON NAME'), ('Father\'s Name', 'SAMPLE GUARDIAN NAME'), ('Date of Birth', '01/01/1990'), ('PAN', 'ABCDE1234F')]
        fy = y0+88
        for lab, val in labels:
            d.text((x+210, fy), lab, fill='#2b4f77', font=font(15))
            d.text((x+210, fy+22), val, fill='#111', font=bold(20 if lab != 'PAN' else 24))
            fy += 58
        # signature
        d.line([(x+210, y0+h-45), (x+w-30, y0+h-45)], fill='#555', width=2)
        d.text((x+210, y0+h-35), 'Signature', fill='#555', font=font(14))
        # QR
        d.rectangle([x+w-130, y0+120, x+w-30, y0+220], outline='#333', width=2, fill='#fff')
        d.text((x+w-80, y0+170), 'QR', fill='#333', font=bold(20), anchor='mm')
        d.rectangle([x+2, y0+2, x+w-2, y0+h-2], outline='#6aa0d8', width=1)

    def draw_pan_back(x, y0, w, h):
        d.rectangle([x, y0, x+w, y0+h], outline='#8a8f94', width=3, fill='#f4f8fc')
        d.rectangle([x, y0, x+w, y0+56], fill='#dceaf9')
        d.text((x+w/2, y0+28), 'PAN CARD BACK / SAMPLE', fill='#163a63', font=bold(20), anchor='mm')
        d.text((x+30, y0+90), 'This card is a synthetic test sample.', fill='#333', font=font(17))
        d.text((x+30, y0+125), 'No real PAN data is present.', fill='#333', font=font(17))
        d.text((x+30, y0+170), f'Issuer: {issuer}', fill='#333', font=font(17))
        d.rectangle([x+w-170, y0+90, x+w-40, y0+220], outline='#333', width=2, fill='#fff')
        d.text((x+w-105, y0+155), 'QR', fill='#333', font=bold(20), anchor='mm')
        d.line([(x+30, y0+h-55), (x+w-200, y0+h-55)], fill='#555', width=2)
        d.text((x+30, y0+h-42), 'Authorized signatory (sample)', fill='#555', font=font(14))
        d.rectangle([x+2, y0+2, x+w-2, y0+h-2], outline='#6aa0d8', width=1)

    draw_pan_front(left_x, strip_y, card_w, card_h)
    back_rect = None
    if not single_sided:
        draw_pan_back(right_x, strip_y, card_w, card_h)
        back_rect = rect_norm(right_x, strip_y, card_w, card_h, W, H)

    d.rectangle([left_x-10, strip_y-10, (right_x+card_w+10 if not single_sided else left_x+card_w+10), strip_y+card_h+10], outline='#b0b0b0', width=1)
    d.text((W/2, strip_y+card_h+40), 'SYNTHETIC CARD CUTOUT AREA (TEST ONLY)', fill='#777', font=font(18), anchor='mm')

    meta = {
        'variant': variant,
        'issuer': issuer,
        'page_px': {'w': W, 'h': H},
        'front_rect_px': {'x': left_x, 'y': strip_y, 'w': card_w, 'h': card_h},
        'front_rect_norm': rect_norm(left_x, strip_y, card_w, card_h, W, H),
        'back_rect_px': ({'x': right_x, 'y': strip_y, 'w': card_w, 'h': card_h} if not single_sided else None),
        'back_rect_norm': back_rect,
        'single_sided': single_sided,
    }
    return img, meta


def draw_epic_page(*, W=1654, H=2339, variant='v1', front_y_frac=0.20, left_x_frac=0.07, gap=40, card_w=650, card_h=None, single_sided=False):
    if card_h is None:
        card_h = int(card_w / (85.6 / 53.98))
    img = Image.new('RGB', (W, H), '#fbfbf8')
    d = ImageDraw.Draw(img)

    # ECI header
    d.rectangle([0, 0, W, 170], fill='#eef3f0')
    d.text((W/2, 40), 'भारत निर्वाचन आयोग / ELECTION COMMISSION OF INDIA', fill='#1f4d3a', font=bold(28), anchor='mm')
    d.text((W/2, 90), f'E-EPIC SYNTHETIC SAMPLE ({variant.upper()})', fill='#8b1e1e', font=bold(24), anchor='mm')
    d.text((W/2, 135), 'NOT REAL. NO REAL VOTER DATA. SOFTWARE TEST ONLY.', fill='#555', font=font(20), anchor='mm')

    y = 210
    for line in [
        'Fictional e-EPIC layout for admin template calibration testing.',
        'Contains synthetic elector fields and QR placeholder only.',
        'Do not treat as a real voter identity document.',
    ]:
        d.text((90, y), line, fill='#333', font=font(24))
        y += 42

    strip_y = int(H * front_y_frac)
    left_x = int(W * left_x_frac)
    right_x = left_x + card_w + gap

    def draw_front(x, y0, w, h):
        d.rectangle([x, y0, x+w, y0+h], outline='#7a7a7a', width=3, fill='#f3f6f4')
        d.rectangle([x, y0, x+w, y0+52], fill='#dfeee6')
        d.text((x+w/2, y0+26), 'ELECTION COMMISSION OF INDIA', fill='#1f4d3a', font=bold(18), anchor='mm')
        d.rectangle([x+24, y0+80, x+170, y0+255], outline='#888', width=2, fill='#dde5df')
        d.text((x+97, y0+168), 'PHOTO', fill='#666', font=font(18), anchor='mm')
        fields = [('EPIC No', 'ABC1234567'), ('Name', 'SAMPLE ELECTOR'), ('Relative', 'SAMPLE RELATIVE'), ('DOB/Age', '01-01-1990')]
        fy = y0+82
        for lab, val in fields:
            d.text((x+195, fy), lab, fill='#2d5a45', font=font(14))
            d.text((x+195, fy+20), val, fill='#111', font=bold(18))
            fy += 52
        d.rectangle([x+w-120, y0+90, x+w-24, y0+186], outline='#333', width=2, fill='#fff')
        d.text((x+w-72, y0+138), 'QR', fill='#333', font=bold(18), anchor='mm')
        d.rectangle([x+2, y0+2, x+w-2, y0+h-2], outline='#7fb59a', width=1)

    def draw_back(x, y0, w, h):
        d.rectangle([x, y0, x+w, y0+h], outline='#7a7a7a', width=3, fill='#f6f8f7')
        d.rectangle([x, y0, x+w, y0+52], fill='#dfeee6')
        d.text((x+w/2, y0+26), 'ELECTOR DETAILS / SAMPLE', fill='#1f4d3a', font=bold(18), anchor='mm')
        d.text((x+24, y0+85), 'Address: 123 SAMPLE STREET, DEMO CITY', fill='#222', font=font(16))
        d.text((x+24, y0+120), 'Assembly Constituency: 000 SAMPLE', fill='#222', font=font(16))
        d.text((x+24, y0+155), 'Part No: 000  Serial No: 000', fill='#222', font=font(16))
        d.text((x+24, y0+205), 'Issue Date: 01-01-2024 (synthetic)', fill='#222', font=font(16))
        d.rectangle([x+w-150, y0+95, x+w-30, y0+215], outline='#333', width=2, fill='#fff')
        d.text((x+w-90, y0+155), 'QR', fill='#333', font=bold(18), anchor='mm')
        d.rectangle([x+2, y0+2, x+w-2, y0+h-2], outline='#7fb59a', width=1)

    draw_front(left_x, strip_y, card_w, card_h)
    back_rect = None
    if not single_sided:
        draw_back(right_x, strip_y, card_w, card_h)
        back_rect = rect_norm(right_x, strip_y, card_w, card_h, W, H)

    # details block below (to mimic e-EPIC extra content)
    details_y = strip_y + card_h + 80
    d.rectangle([90, details_y, W-90, details_y+360], outline='#bbb', width=2, fill='#fff')
    d.text((120, details_y+30), 'SYNTHETIC DETAILS BLOCK (NOT A CARD) — should not be cropped as card', fill='#666', font=font(20))
    d.rectangle([130, details_y+90, 390, details_y+320], outline='#999', width=2, fill='#fafafa')
    d.text((260, details_y+205), 'LARGE QR AREA', fill='#777', font=bold(20), anchor='mm')

    meta = {
        'variant': variant,
        'issuer': 'ECI',
        'page_px': {'w': W, 'h': H},
        'front_rect_px': {'x': left_x, 'y': strip_y, 'w': card_w, 'h': card_h},
        'front_rect_norm': rect_norm(left_x, strip_y, card_w, card_h, W, H),
        'back_rect_px': ({'x': right_x, 'y': strip_y, 'w': card_w, 'h': card_h} if not single_sided else None),
        'back_rect_norm': back_rect,
        'single_sided': single_sided,
    }
    return img, meta

def main():
    manifest = {
        'note': 'SYNTHETIC FIXTURES ONLY. No real personal/government identity data. For NetCafe Phase 7 template calibration workflow testing.',
        'fixtures': []
    }

    def add_fixture(name, pdf_bytes, meta, purpose, expected):
        path = FIX / name
        save_bytes(path, pdf_bytes)
        manifest['fixtures'].append({
            'file': f'tests/fixtures/{name}',
            'purpose': purpose,
            'expected': expected,
            'meta': meta,
        })

    # PAN - Protean / NSDL (bottom strip, side-by-side)
    img, meta = draw_pan_page(variant='protean', card_y_frac=0.70, left_x_frac=0.06, gap=40, card_w=700)
    add_fixture(
        'pan_protean_synthetic.pdf',
        make_image_only_pdf(img),
        meta,
        'Synthetic Protean/NSDL e-PAN layout (bottom side-by-side). For admin template calibration test.',
        {'category': 'pan', 'issuer': 'Protean / NSDL', 'front': meta['front_rect_norm'], 'back': meta['back_rect_norm']},
    )

    # PAN - UTIITSL (slightly different position)
    img, meta = draw_pan_page(variant='utiitsl', card_y_frac=0.62, left_x_frac=0.08, gap=30, card_w=680)
    add_fixture(
        'pan_utiitsl_synthetic.pdf',
        make_image_only_pdf(img),
        meta,
        'Synthetic UTIITSL e-PAN layout (different position). For admin template calibration test.',
        {'category': 'pan', 'issuer': 'UTIITSL', 'front': meta['front_rect_norm'], 'back': meta['back_rect_norm']},
    )

    # PAN - Instant e-PAN (different layout, single-sided card panel)
    img, meta = draw_pan_page(variant='instant', card_y_frac=0.18, left_x_frac=0.10, gap=40, card_w=700, single_sided=True)
    add_fixture(
        'pan_instant_epan_synthetic.pdf',
        make_image_only_pdf(img),
        meta,
        'Synthetic Income Tax Instant e-PAN layout (single-sided, upper position). For admin template calibration test.',
        {'category': 'pan', 'issuer': 'Income Tax Department', 'front': meta['front_rect_norm'], 'back': meta['back_rect_norm']},
    )

    # EPIC v1 (upper band)
    img, meta = draw_epic_page(variant='v1', front_y_frac=0.18, left_x_frac=0.07, gap=40, card_w=650)
    add_fixture(
        'epic_v1_synthetic.pdf',
        make_image_only_pdf(img),
        meta,
        'Synthetic e-EPIC v1 layout (upper side-by-side). For admin template calibration test.',
        {'category': 'voter', 'issuer': 'ECI', 'front': meta['front_rect_norm'], 'back': meta['back_rect_norm']},
    )

    # EPIC v2 (lower/mid)
    img, meta = draw_epic_page(variant='v2', front_y_frac=0.38, left_x_frac=0.06, gap=30, card_w=670)
    add_fixture(
        'epic_v2_synthetic.pdf',
        make_image_only_pdf(img),
        meta,
        'Synthetic e-EPIC v2 layout (mid position). For admin template calibration test.',
        {'category': 'voter', 'issuer': 'ECI', 'front': meta['front_rect_norm'], 'back': meta['back_rect_norm']},
    )

    # EPIC v3 (single-sided/front only variant)
    img, meta = draw_epic_page(variant='v3', front_y_frac=0.28, left_x_frac=0.08, gap=40, card_w=660, single_sided=True)
    add_fixture(
        'epic_v3_single_sided_synthetic.pdf',
        make_image_only_pdf(img),
        meta,
        'Synthetic e-EPIC v3 layout (single-sided/front only). For admin template calibration test.',
        {'category': 'voter', 'issuer': 'ECI', 'front': meta['front_rect_norm'], 'back': None},
    )

    # Password-protected PAN (Protean layout) - for PDF password flow test
    img, meta = draw_pan_page(variant='protean', card_y_frac=0.70, left_x_frac=0.06, gap=40, card_w=700)
    plain = make_image_only_pdf(img)
    enc_name = 'pan_protean_password_synthetic.pdf'
    enc_path = FIX / enc_name
    if pikepdf is not None:
        with pikepdf.open(io.BytesIO(plain)) as pdf:
            out = io.BytesIO()
            pdf.save(out, encryption=pikepdf.Encryption(owner='owner', user='01011990', R=4))
            enc_path.write_bytes(out.getvalue())
        print(f'wrote tests/fixtures/{enc_name} ({enc_path.stat().st_size} bytes) [password=01011990]')
    else:
        enc_path.write_bytes(plain)
        print(f'wrote tests/fixtures/{enc_name} (NO ENCRYPTION - pikepdf missing)')
    manifest['fixtures'].append({
        'file': f'tests/fixtures/{enc_name}',
        'purpose': 'Password-protected synthetic Protean e-PAN layout. For password-handling test.',
        'expected': {'category': 'pan', 'issuer': 'Protean / NSDL', 'password': '01011990', 'front': meta['front_rect_norm'], 'back': meta['back_rect_norm']},
        'meta': meta,
    })

    (FIX / 'phase7_manifest.json').write_text(json.dumps(manifest, indent=2))
    print(f'wrote tests/fixtures/phase7_manifest.json ({len(manifest["fixtures"])} fixtures)')


if __name__ == '__main__':
    main()
