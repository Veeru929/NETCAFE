#!/usr/bin/env python3
"""
Generate synthetic, fictional Aadhaar-style PDF fixtures for Phase 5.
NO real personal/government IDs are used. All values are fictional placeholders.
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

A4_W, A4_H = 595.276, 841.89

def font(size):
    for name in ["/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", "DejaVuSans.ttf", "Arial.ttf"]:
        try: return ImageFont.truetype(name, size)
        except: pass
    return ImageFont.load_default()

def bold(size):
    for name in ["/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", "DejaVuSans-Bold.ttf", "Arialbd.ttf"]:
        try: return ImageFont.truetype(name, size)
        except: pass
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

    objects=[]
    def add(obj): objects.append(obj); return len(objects)
    add('<< /Type /Catalog /Pages 2 0 R >>')
    add('')
    add(f"<< /Type /XObject /Subtype /Image /Width {img.width} /Height {img.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length {len(img_data)} >>\nstream\n".encode('latin-1') + img_data + b"\nendstream")
    content = f"q {w_pt:.3f} 0 0 {h_pt:.3f} 0 0 cm /Im0 Do Q".encode('latin-1')
    add(f"<< /Length {len(content)} >>\nstream\n".encode('latin-1') + content + b"\nendstream")
    page = add(f"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 {w_pt:.3f} {h_pt:.3f}] /Resources << /XObject << /Im0 3 0 R >> >> /Contents 4 0 R >>")
    objects[1] = f"<< /Type /Pages /Kids [{page} 0 R] /Count 1 >>"
    out=io.BytesIO(); out.write(b"%PDF-1.4\n%\xe2\xe3\xcf\xd3\n")
    xref=[]
    for i,obj in enumerate(objects,start=1):
        xref.append(out.tell())
        if isinstance(obj, bytes): out.write(f"{i} 0 obj\n".encode('latin-1')); out.write(obj); out.write(b"\nendobj\n")
        else: out.write(f"{i} 0 obj\n{obj}\nendobj\n".encode('latin-1'))
    xs=out.tell(); out.write(f"xref\n0 {len(objects)+1}\n".encode('latin-1')); out.write(b"0000000000 65535 f \n")
    for p in xref: out.write(f"{p:010d} 00000 n \n".encode('latin-1'))
    out.write(f"trailer\n<< /Size {len(objects)+1} /Root 1 0 R >>\nstartxref\n{xs}\n%%EOF\n".encode('latin-1'))
    return out.getvalue()


def draw_aadhaar_page(
    *,
    W=1654, H=2339,
    card_y_frac=0.70,
    card_x_left_frac=0.06,
    gap_px=50,
    card_w_px=700,
    card_h_px=None,
    masked=False,
    layout_label='STANDARD-BOTTOM',
    shift_x=0,
    shift_y=0,
    top_instructions=True,
    number_close_to_bottom=False,
    qr_close_to_bottom=False,
    single_sided=False,
    side_by_side=True,
):
    """Create a synthetic (fictional) Aadhaar-style A4 page image."""
    if card_h_px is None:
        card_h_px = int(card_w_px / (85.6/53.98))
    img = Image.new('RGB', (W, H), '#f7f7f2')
    d = ImageDraw.Draw(img)

    # Page header (fictional)
    d.rectangle([0,0,W,180], fill='#eef6f3')
    d.text((W/2, 45), "SAMPLELAND DEMO SERVICE", fill='#1a4d44', font=bold(36), anchor='mm')
    d.text((W/2, 95), f"SYNTHETIC AADHAAR-STYLE TEST DOCUMENT ({layout_label})", fill='#a33', font=bold(24), anchor='mm')
    d.text((W/2, 140), "NOT REAL. FICTIONAL DATA ONLY. FOR SOFTWARE TESTING.", fill='#555', font=font(20), anchor='mm')

    # Card position (needed to avoid overlapping text)
    strip_y = int(H * card_y_frac) + shift_y
    left_x = int(W * card_x_left_frac) + shift_x
    right_x = left_x + card_w_px + gap_px
    card_top = strip_y
    card_bottom = strip_y + (card_h_px if card_h_px is not None else int(card_w_px / (85.6/53.98)))

    def overlaps_card(yy, line_h=30):
        return not (yy + line_h < card_top - 40 or yy > card_bottom + 40)

    if top_instructions:
        y = 220
        lines = [
            "This is a fictional test page used to verify full-page rendering and crop coordinates.",
            "It contains no real personal information and no real government identifiers.",
            "The card cut-outs below simulate front/back placement for layout testing.",
            f"Layout marker: {layout_label}",
        ]
        for ln in lines:
            if not overlaps_card(y, 28):
                d.text((100, y), ln, fill='#333', font=font(20))
            y += 34
        # If card is at top, push sample fields below card
        sample_start = 390
        if card_top < 500:
            sample_start = card_bottom + 80
        for i in range(10):
            yy = sample_start + i*42
            if yy > H - 140:
                break
            if overlaps_card(yy, 24):
                continue
            d.text((100, yy), f"Sample field {i+1}: Lorem ipsum dolor sit amet, consectetur adipiscing elit. Ref {2000+i}.", fill='#666', font=font(18))

    strip_y = int(H * card_y_frac) + shift_y
    left_x = int(W * card_x_left_frac) + shift_x
    right_x = left_x + card_w_px + gap_px

    def draw_card(x, y, side='FRONT'):
        # outer card
        d.rounded_rectangle([x, y, x+card_w_px, y+card_h_px], radius=18, fill='#ffffff', outline='#222222', width=4)
        # header band
        d.rectangle([x+4, y+4, x+card_w_px-4, y+62], fill='#d85a2a')
        d.text((x+card_w_px/2, y+33), "SAMPLE AADHAAR-STYLE CARD", fill='white', font=bold(24), anchor='mm')
        d.text((x+card_w_px-12, y+78), side, fill='#333', font=bold(18), anchor='ra')
        # top border marker (thin line just inside)
        d.line([x+10, y+8, x+card_w_px-10, y+8], fill='#ffcc00', width=2)
        # photo
        d.rectangle([x+28, y+95, x+170, y+275], outline='#999', width=2, fill='#f2f2f2')
        d.text((x+99, y+185), "PHOTO", fill='#999', font=font(20), anchor='mm')
        # fictional fields
        fields = [
            ("Name:", "DEMO PERSON"),
            ("DOB:", "01-01-1990"),
            ("Gender:", "SAMPLE"),
        ]
        fy = y+100
        for k,v in fields:
            d.text((x+190, fy), k, fill='#555', font=font(16))
            d.text((x+285, fy), v, fill='#111', font=bold(18))
            fy += 40

        # QR / content marker
        if side == 'BACK' and qr_close_to_bottom:
            # Put QR near bottom edge to test back-bottom/QR boundary preservation.
            qr_w, qr_h = 120, 120
            qr_x = x + card_w_px - qr_w - 28
            qr_y = y + card_h_px - qr_h - 18
            d.rectangle([qr_x, qr_y, qr_x+qr_w, qr_y+qr_h], outline='#111', width=3, fill='#fff')
            d.text((qr_x+qr_w/2, qr_y+qr_h/2-8), "QR", fill='#111', font=bold(22), anchor='mm')
            d.text((qr_x+qr_w/2, qr_y+qr_h/2+18), "TEST", fill='#111', font=font(14), anchor='mm')
            d.text((x+30, y+130), "Address: 123 DEMO STREET", fill='#333', font=font(16))
            d.text((x+30, y+160), "SAMPLE CITY 000000", fill='#333', font=font(16))
            d.text((x+30, y+210), "BACK-BOTTOM-MARKER", fill='#b03020', font=bold(18))
        else:
            d.rectangle([x+card_w_px-145, y+95, x+card_w_px-28, y+215], outline='#888', width=2, fill='#fff')
            d.text((x+card_w_px-86, y+155), "QR", fill='#888', font=font(18), anchor='mm')
            if side == 'BACK':
                d.text((x+30, y+130), "Address: 123 DEMO STREET", fill='#333', font=font(16))
                d.text((x+30, y+160), "SAMPLE CITY 000000", fill='#333', font=font(16))

        # bottom number strip
        # Make number very close to bottom edge for regression fixture.
        if side == 'FRONT' and number_close_to_bottom:
            band_top = y + card_h_px - 58
            d.rectangle([x+4, band_top, x+card_w_px-4, y+card_h_px-4], fill='#faf3ef')
            d.line([x+20, band_top, x+card_w_px-20, band_top], fill='#cc4a2a', width=2)
            num = "XXXX XXXX 9999" if masked else "0000 1111 2222"
            # Place number very close to bottom border.
            d.text((x+card_w_px/2, y+card_h_px-30), num, fill='#b03020', font=bold(34), anchor='mm')
            d.text((x+card_w_px/2, y+card_h_px-10), "BOTTOM-NUM-MARKER", fill='#111', font=bold(11), anchor='mm')
            # A tiny line at the very bottom inside edge to detect clipping.
            d.line([x+20, y+card_h_px-6, x+card_w_px-20, y+card_h_px-6], fill='#111', width=2)
        else:
            band_top = y + card_h_px - 74
            d.rectangle([x+4, band_top, x+card_w_px-4, y+card_h_px-4], fill='#faf3ef')
            d.line([x+20, band_top, x+card_w_px-20, band_top], fill='#cc4a2a', width=2)
            num = "XXXX XXXX 9999" if masked else "0000 1111 2222"
            d.text((x+card_w_px/2, y+card_h_px-38), num, fill='#b03020', font=bold(32), anchor='mm')
            d.text((x+card_w_px/2, y+card_h_px-14), "FICTIONAL / NOT VALID", fill='#777', font=font(12), anchor='mm')

        # side border markers (to detect over-trimming)
        d.line([x+6, y+90, x+6, y+card_h_px-90], fill='#00aa55', width=2)
        d.line([x+card_w_px-6, y+90, x+card_w_px-6, y+card_h_px-90], fill='#00aa55', width=2)
        d.line([x+20, y+card_h_px-8, x+card_w_px-20, y+card_h_px-8], fill='#00aa55', width=2)
        d.line([x+20, y+8, x+card_w_px-20, y+8], fill='#00aa55', width=1)

        # "VID/issued" style small print near bottom but above number (front only)
        if side == 'FRONT':
            d.text((x+30, band_top-18), "VID: 0000 0000 0000 0000 (FICTIONAL)", fill='#666', font=font(12))

        return (x, y, card_w_px, card_h_px)

    front_box = draw_card(left_x, strip_y, 'FRONT')
    back_box = None
    if not single_sided:
        back_box = draw_card(right_x, strip_y, 'BACK' if side_by_side else 'BACK')

    # Bottom page marker
    d.line([60, H-90, W-60, H-90], fill='#333', width=2)
    d.text((W/2, H-55), "BOTTOM EDGE MARKER - FULL PAGE RENDER MUST INCLUDE THIS LINE", fill='#333', font=bold(20), anchor='mm')

    return img, front_box, back_box


def save_pdf(img, path, page_size_pt=(A4_W, A4_H)):
    pdf = make_image_only_pdf(img, page_size_pt=page_size_pt)
    save_bytes(path, pdf)


def add_password(input_pdf: Path, output_pdf: Path, user_password: str, owner_password: str = 'owner-test-123'):
    with pikepdf.open(input_pdf) as pdf:
        pdf.save(output_pdf, encryption=pikepdf.Encryption(user=user_password, owner=owner_password, R=4))
    print(f'wrote {output_pdf.relative_to(ROOT)} (password-protected)')


def rotate_pdf(input_pdf: Path, output_pdf: Path, angle=90):
    with pikepdf.open(input_pdf) as pdf:
        for page in pdf.pages:
            page.Rotate = angle
        pdf.save(output_pdf)
    print(f'wrote {output_pdf.relative_to(ROOT)} (rotated {angle})')


def main():
    manifest = []

    def rec(name, desc, category='aadhaar', **kw):
        manifest.append({"name": name, "category": category, "description": desc, **kw})

    # 1) Standard e-Aadhaar bottom layout (v1-like)
    img, fb, bb = draw_aadhaar_page(card_y_frac=0.700, layout_label='BOTTOM-V1')
    save_pdf(img, FIX / 'aadhaar_bottom_v1_synthetic.pdf')
    rec('aadhaar_bottom_v1_synthetic.pdf', 'Synthetic Aadhaar-style bottom cutout (v1 position). Fictional.', layout='bottom-v1', front_box=fb, back_box=bb)

    # 2) Alternative bottom layout (v2 lower)
    img, fb, bb = draw_aadhaar_page(card_y_frac=0.735, layout_label='BOTTOM-V2-LOWER')
    save_pdf(img, FIX / 'aadhaar_bottom_v2_synthetic.pdf')
    rec('aadhaar_bottom_v2_synthetic.pdf', 'Synthetic Aadhaar-style bottom cutout lower (v2). Fictional.', layout='bottom-v2', front_box=fb, back_box=bb)

    # 3) Higher bottom layout (v3)
    img, fb, bb = draw_aadhaar_page(card_y_frac=0.665, layout_label='BOTTOM-V3-HIGHER')
    save_pdf(img, FIX / 'aadhaar_bottom_v3_synthetic.pdf')
    rec('aadhaar_bottom_v3_synthetic.pdf', 'Synthetic Aadhaar-style higher bottom cutout (v3). Fictional.', layout='bottom-v3', front_box=fb, back_box=bb)

    # 4) Middle-position layout
    img, fb, bb = draw_aadhaar_page(card_y_frac=0.430, layout_label='MIDDLE-V1')
    save_pdf(img, FIX / 'aadhaar_mid_v1_synthetic.pdf')
    rec('aadhaar_mid_v1_synthetic.pdf', 'Synthetic Aadhaar-style middle layout. Fictional.', layout='middle-v1', front_box=fb, back_box=bb)

    # 5) Masked Aadhaar top layout
    img, fb, bb = draw_aadhaar_page(card_y_frac=0.110, masked=True, layout_label='TOP-MASKED-V1')
    save_pdf(img, FIX / 'aadhaar_top_masked_synthetic.pdf')
    rec('aadhaar_top_masked_synthetic.pdf', 'Synthetic masked Aadhaar-style top layout. Fictional masked number.', layout='top-masked-v1', masked=True, front_box=fb, back_box=bb)

    # 6) Different page dimensions (Letter-like)
    Wl, Hl = 1700, 2200
    img, fb, bb = draw_aadhaar_page(W=Wl, H=Hl, card_y_frac=0.700, layout_label='BOTTOM-V1-LETTER')
    save_pdf(img, FIX / 'aadhaar_bottom_letter_synthetic.pdf', page_size_pt=(612, 792))
    rec('aadhaar_bottom_letter_synthetic.pdf', 'Synthetic Aadhaar-style bottom cutout on Letter-sized page. Fictional.', layout='bottom-letter', page='letter', front_box=fb, back_box=bb)

    # 7) Slightly shifted card position
    img, fb, bb = draw_aadhaar_page(card_y_frac=0.700, shift_x=35, shift_y=25, layout_label='BOTTOM-V1-SHIFTED')
    save_pdf(img, FIX / 'aadhaar_bottom_shifted_synthetic.pdf')
    rec('aadhaar_bottom_shifted_synthetic.pdf', 'Synthetic Aadhaar-style bottom cutout shifted slightly. Fictional.', layout='bottom-shifted', front_box=fb, back_box=bb)

    # 8) Different PDF render scale simulation (larger source image => higher effective DPI)
    img, fb, bb = draw_aadhaar_page(W=2480, H=3508, card_y_frac=0.700, card_w_px=1050, gap_px=75, layout_label='BOTTOM-V1-HIRES')
    save_pdf(img, FIX / 'aadhaar_bottom_hires_synthetic.pdf')
    rec('aadhaar_bottom_hires_synthetic.pdf', 'Synthetic Aadhaar-style bottom cutout at 300DPI-equivalent image size. Fictional.', layout='bottom-hires', front_box=fb, back_box=bb)

    # 9) Rotated page
    # create a normal one then rotate the PDF
    base = FIX / 'aadhaar_bottom_v1_synthetic.pdf'
    rotate_pdf(base, FIX / 'aadhaar_bottom_rotated90_synthetic.pdf', 90)
    rec('aadhaar_bottom_rotated90_synthetic.pdf', 'Rotated 90deg version of synthetic Aadhaar bottom v1. Fictional.', layout='bottom-v1-rotated90')

    # 10) Image-only scanned Aadhaar-style PDF (same as others; these are all image-only)
    img, fb, bb = draw_aadhaar_page(card_y_frac=0.700, layout_label='IMAGE-ONLY-SCAN-STYLE')
    # Add "scan noise" speckles
    d = ImageDraw.Draw(img)
    import random
    random.seed(42)
    for _ in range(4000):
        x = random.randint(0, img.size[0]-1)
        y = random.randint(0, img.size[1]-1)
        v = random.randint(180, 245)
        d.point((x,y), fill=(v,v,v))
    save_pdf(img, FIX / 'aadhaar_scan_style_synthetic.pdf')
    rec('aadhaar_scan_style_synthetic.pdf', 'Synthetic scanned/noisy Aadhaar-style image-only PDF. Fictional.', layout='bottom-scan', front_box=fb, back_box=bb)

    # 11) Password-protected Aadhaar-style PDF
    add_password(FIX / 'aadhaar_bottom_v1_synthetic.pdf', FIX / 'aadhaar_password_synthetic.pdf', 'Test@1234')
    rec('aadhaar_password_synthetic.pdf', 'Password-protected synthetic Aadhaar-style PDF (password: Test@1234). Fictional.', layout='bottom-v1-password', password='Test@1234')

    # 12) Front/back side-by-side (already the default, but make an explicit named one)
    img, fb, bb = draw_aadhaar_page(card_y_frac=0.700, side_by_side=True, layout_label='SIDE-BY-SIDE')
    save_pdf(img, FIX / 'aadhaar_side_by_side_synthetic.pdf')
    rec('aadhaar_side_by_side_synthetic.pdf', 'Synthetic Aadhaar-style side-by-side front/back. Fictional.', layout='side-by-side', front_box=fb, back_box=bb)

    # 13) Single-sided (front only)
    img, fb, bb = draw_aadhaar_page(card_y_frac=0.700, single_sided=True, layout_label='SINGLE-SIDED-FRONT')
    save_pdf(img, FIX / 'aadhaar_single_front_synthetic.pdf')
    rec('aadhaar_single_front_synthetic.pdf', 'Synthetic Aadhaar-style single-sided front-only page. Fictional.', layout='single-front', front_box=fb, back_box=bb)

    # 14) REGRESSION: number very close to bottom edge + QR boundary marker
    img, fb, bb = draw_aadhaar_page(card_y_frac=0.700, number_close_to_bottom=True, qr_close_to_bottom=True, layout_label='REGRESSION-NUMBER-BOTTOM')
    save_pdf(img, FIX / 'aadhaar_regression_bottom_number_synthetic.pdf')
    rec('aadhaar_regression_bottom_number_synthetic.pdf', 'REGRESSION: synthetic Aadhaar-style with fictional number and bottom marker very close to lower card edge; back has QR/bottom markers. Must NOT be clipped.', layout='bottom-regression', regression=True, front_box=fb, back_box=bb)

    # 15) REGRESSION: shifted + number close to bottom (harder)
    img, fb, bb = draw_aadhaar_page(card_y_frac=0.705, shift_x=18, shift_y=12, number_close_to_bottom=True, qr_close_to_bottom=True, layout_label='REGRESSION-SHIFTED')
    save_pdf(img, FIX / 'aadhaar_regression_shifted_bottom_synthetic.pdf')
    rec('aadhaar_regression_shifted_bottom_synthetic.pdf', 'REGRESSION: shifted synthetic Aadhaar-style with bottom number/marker near edge. Fictional.', layout='bottom-regression-shifted', regression=True, front_box=fb, back_box=bb)

    out = FIX / 'aadhaar_phase5_manifest.json'
    out.write_text(json.dumps(manifest, indent=2))
    print(f'wrote {out.relative_to(ROOT)}')

if __name__ == '__main__':
    main()
