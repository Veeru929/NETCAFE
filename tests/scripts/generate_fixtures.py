#!/usr/bin/env python3
"""
Generate synthetic, fictional PDF/image fixtures for Phase 3 tests.
NO real personal/government IDs are used.
"""
from __future__ import annotations
import io, os, math, json, zlib, struct
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

try:
    import pikepdf
except Exception:
    pikepdf = None

ROOT = Path(__file__).resolve().parents[2]
FIX = ROOT / 'tests' / 'fixtures'
FIX.mkdir(parents=True, exist_ok=True)

# A4 at 72pt
A4_W, A4_H = 595.276, 841.89
LETTER_W, LETTER_H = 612, 792

def save_bytes(path: Path, data: bytes):
    path.write_bytes(data)
    print(f'wrote {path.relative_to(ROOT)} ({len(data)} bytes)')

def mm_to_pt(mm: float) -> float:
    return mm * 72.0 / 25.4

# --- raw PDF helpers ---

def pdf_escape_text(s: str) -> str:
    return s.replace('\\', '\\\\').replace('(', '\\(').replace(')', '\\)')


def make_simple_text_pdf(pages_text: list[list[str]], page_size=(A4_W, A4_H)) -> bytes:
    """Build a minimal multi-page text PDF using Helvetica."""
    w, h = page_size
    objects = []
    def add(obj: str) -> int:
        objects.append(obj)
        return len(objects)
    # 1: catalog, 2: pages (filled later), 3: font
    add('<< /Type /Catalog /Pages 2 0 R >>')  # 1
    add('')  # 2 placeholder
    add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>')  # 3
    add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>')  # 4

    page_obj_nums = []
    for page_lines in pages_text:
        content_lines = ["BT", "/F2 18 Tf", f"50 {h-60} Td", f"({pdf_escape_text(page_lines[0] if page_lines else 'Page')}) Tj", "/F1 12 Tf"]
        y = h - 90
        for line in page_lines[1:]:
            content_lines.append(f"1 0 0 1 50 {y:.1f} Tm ({pdf_escape_text(line)}) Tj")
            y -= 18
        content_lines.append("ET")
        # some vector decorations
        content_lines.append(f"0.8 0.8 0.8 RG 1 w 40 40 {w-80} {h-80} re S")
        content_lines.append(f"0.2 0.4 0.8 RG 2 w 50 {h-110} {w-100} 0 re S")
        stream = "\n".join(content_lines).encode('latin-1', errors='replace')
        contents_num = add(f"<< /Length {len(stream)} >>\nstream\n".encode('latin-1') + stream + b"\nendstream")
        page_num = add(f"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 {w:.3f} {h:.3f}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents {contents_num} 0 R >>")
        page_obj_nums.append(page_num)

    kids = ' '.join(f'{n} 0 R' for n in page_obj_nums)
    objects[1] = f"<< /Type /Pages /Kids [{kids}] /Count {len(page_obj_nums)} >>"  # 2

    # assemble xref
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
    xref_start = out.tell()
    out.write(f"xref\n0 {len(objects)+1}\n".encode('latin-1'))
    out.write(b"0000000000 65535 f \n")
    for pos in xref:
        out.write(f"{pos:010d} 00000 n \n".encode('latin-1'))
    out.write(f"trailer\n<< /Size {len(objects)+1} /Root 1 0 R >>\nstartxref\n{xref_start}\n%%EOF\n".encode('latin-1'))
    return out.getvalue()


def make_vector_pdf() -> bytes:
    """Vector-heavy PDF with shapes and paths, no embedded images."""
    w, h = A4_W, A4_H
    objects = []
    def add(obj):
        objects.append(obj); return len(objects)
    add('<< /Type /Catalog /Pages 2 0 R >>')
    add('')
    add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>')
    add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>')
    stream = f"""
BT /F2 20 Tf 50 {h-50} Td (SYNTHETIC VECTOR PDF - NETCAFE TEST) Tj ET
BT /F1 11 Tf 50 {h-75} Td (Contains vector graphics only. No embedded raster images.) Tj ET
0.1 0.6 0.5 rg 60 {h-200} 220 110 re f
0.9 0.3 0.2 rg 320 {h-200} 220 110 re f
0.2 0.3 0.8 RG 3 w 60 {h-360} 480 120 re S
0.95 0.8 0.2 rg 100 {h-320} 60 60 re f
0.4 0.4 0.4 RG 1 w
0 1 0 0 k
"""
    # grid
    for i in range(10):
        y = 120 + i*25
        stream += f"60 {y} m {w-60} {y} l S\n"
    for i in range(18):
        x = 60 + i*28
        stream += f"{x} 120 m {x} 345 l S\n"
    # circles approximated as bezier
    cx, cy, r = 420, 200, 60
    k = 0.5522847498
    stream += f"0.9 0.5 0.1 RG 2 w {cx+r} {cy} m\n"
    stream += f"{cx+r} {cy+r*k} {cx+r*k} {cy+r} {cx} {cy+r} c\n"
    stream += f"{cx-r*k} {cy+r} {cx-r} {cy+r*k} {cx-r} {cy} c\n"
    stream += f"{cx-r} {cy-r*k} {cx-r*k} {cy-r} {cx} {cy-r} c\n"
    stream += f"{cx+r*k} {cy-r} {cx+r} {cy-r*k} {cx+r} {cy} c S\n"
    # diagonal lines
    for i in range(0, 200, 15):
        stream += f"0.7 0.7 0.7 RG 0.5 w {60+i} 360 m {260+i} 470 l S\n"
    stream += f"BT /F1 10 Tf 60 90 Td (Bottom marker line - this text must remain visible in full-page render.) Tj ET\n"
    stream += f"0 0 0 RG 1 w 40 70 m {w-40} 70 l S\n"
    data = stream.encode('latin-1')
    contents = add(f"<< /Length {len(data)} >>\nstream\n".encode('latin-1') + data + b"\nendstream")
    page = add(f"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 {w:.3f} {h:.3f}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents {contents} 0 R >>")
    objects[1] = f"<< /Type /Pages /Kids [{page} 0 R] /Count 1 >>"
    # assemble
    out = io.BytesIO(); out.write(b"%PDF-1.4\n%\xe2\xe3\xcf\xd3\n")
    xref=[]
    for i,obj in enumerate(objects, start=1):
        xref.append(out.tell())
        if isinstance(obj, bytes): out.write(f"{i} 0 obj\n".encode('latin-1')); out.write(obj); out.write(b"\nendobj\n")
        else: out.write(f"{i} 0 obj\n{obj}\nendobj\n".encode('latin-1'))
    xs=out.tell(); out.write(f"xref\n0 {len(objects)+1}\n".encode('latin-1')); out.write(b"0000000000 65535 f \n")
    for p in xref: out.write(f"{p:010d} 00000 n \n".encode('latin-1'))
    out.write(f"trailer\n<< /Size {len(objects)+1} /Root 1 0 R >>\nstartxref\n{xs}\n%%EOF\n".encode('latin-1'))
    return out.getvalue()


def make_image_only_pdf(image: Image.Image, page_size_pt=None) -> bytes:
    """Embed a single raster image as the only page content."""
    if page_size_pt is None:
        # map image pixels to points (72 dpi assumption gives 1:1, but better use A4 width proportion)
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


def make_synthetic_id_page(kind='aadhaar') -> Image.Image:
    """Create a synthetic (fictional) ID card page image with front/back card areas."""
    # A4 at 200 DPI for fixture (smaller but enough) -> 1654x2339
    W, H = 1654, 2339
    img = Image.new('RGB', (W,H), '#f7f7f2')
    d = ImageDraw.Draw(img)

    # Try to use a default font
    def font(size):
        for name in ["DejaVuSans.ttf", "Arial.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"]:
            try: return ImageFont.truetype(name, size)
            except: pass
        return ImageFont.load_default()
    def bold(size):
        for name in ["/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", "DejaVuSans-Bold.ttf", "Arialbd.ttf"]:
            try: return ImageFont.truetype(name, size)
            except: pass
        return font(size)

    # Page header (fictional)
    d.rectangle([0,0,W,180], fill='#eef6f3')
    d.text((W/2, 50), "SAMPLELAND DEMO SERVICE", fill='#1a4d44', font=bold(36), anchor='mm')
    d.text((W/2, 100), f"SYNTHETIC {kind.upper()}-STYLE TEST DOCUMENT (NOT REAL)", fill='#a33', font=bold(26), anchor='mm')
    d.text((W/2, 140), "For NetCafe software testing only. Fictional data.", fill='#555', font=font(20), anchor='mm')

    # Instructional text block
    y = 220
    lines = [
        "This is a fictional test page used to verify full-page rendering and crop coordinates.",
        "It contains no real personal information and no real government identifiers.",
        "The card cut-outs below simulate front/back placement for layout testing.",
        "BOTTOM MARKER: THIS LINE MUST REMAIN VISIBLE IN FULL RENDER." ,
    ]
    for ln in lines:
        d.text((100, y), ln, fill='#333', font=font(20))
        y += 34

    # big body text/noise
    for i in range(18):
        yy = 380 + i*42
        d.text((100, yy), f"Sample field {i+1}: Lorem ipsum dolor sit amet, consectetur adipiscing elit. Ref {1000+i}.", fill='#666', font=font(18))

    # Card placement depends on kind
    # Card size roughly CR80 ratio. On 200 DPI A4 width 1654px, CR80 width is ~674px (85.6mm)
    card_w = 700
    card_h = int(card_w / (85.6/53.98))  # ~442
    gap = 50

    if kind == 'aadhaar':
        # bottom strip (like e-Aadhaar cutout)
        strip_y = int(H * 0.70)
        left_x = int(W * 0.06)
    elif kind == 'pan':
        strip_y = int(H * 0.14)
        left_x = int(W * 0.06)
    elif kind == 'epic':
        strip_y = int(H * 0.10)
        left_x = int(W * 0.06)
    else:
        strip_y = int(H * 0.55)
        left_x = int(W * 0.06)

    right_x = left_x + card_w + gap

    def draw_card(x, y, side='FRONT'):
        # card base
        d.rounded_rectangle([x, y, x+card_w, y+card_h], radius=18, fill='#ffffff', outline='#222', width=3)
        # header band
        band = '#d85a2a' if kind == 'aadhaar' else ('#2b6cb0' if kind == 'pan' else '#5a4fcf')
        d.rectangle([x+2, y+2, x+card_w-2, y+60], fill=band)
        title = {'aadhaar':'SAMPLE IDENTITY CARD', 'pan':'SAMPLE TAX CARD', 'epic':'SAMPLE VOTER CARD'}.get(kind,'SAMPLE CARD')
        d.text((x+card_w/2, y+30), title, fill='white', font=bold(24), anchor='mm')
        d.text((x+card_w-10, y+75), side, fill='#333', font=bold(18), anchor='ra')
        # fake photo area
        d.rectangle([x+25, y+85, x+155, y+250], outline='#999', width=2, fill='#f0f0f0')
        d.text((x+90, y+170), "PHOTO", fill='#999', font=font(18), anchor='mm')
        # fictional fields
        fields = [
            ("Name:", "DEMO PERSON"),
            ("DOB:", "01-01-1990"),
            ("ID No:", "XXXX XXXX 1234" if kind=='aadhaar' else ("ABCDE1234F" if kind=='pan' else "SMP1234567")),
            ("Gender:", "SAMPLE"),
        ]
        fy = y+95
        for k,v in fields:
            d.text((x+175, fy), k, fill='#555', font=font(16))
            d.text((x+260, fy), v, fill='#111', font=bold(18))
            fy += 38
        # bottom area / number line (important for Aadhaar clipping regression)
        d.rectangle([x+2, y+card_h-70, x+card_w-2, y+card_h-2], fill='#faf3ef' if kind=='aadhaar' else '#f5f7fb')
        d.line([x+20, y+card_h-72, x+card_w-20, y+card_h-72], fill='#cc4a2a', width=2)
        num = "XXXX XXXX 1234" if kind=='aadhaar' else ("ABCDE1234F" if kind=='pan' else "SMP1234567")
        d.text((x+card_w/2, y+card_h-35), num, fill='#b03020' if kind=='aadhaar' else '#1a3f7a', font=bold(30), anchor='mm')
        d.text((x+card_w/2, y+card_h-12), "FICTIONAL / NOT VALID", fill='#777', font=font(12), anchor='mm')
        # QR-ish placeholder
        d.rectangle([x+card_w-120, y+90, x+card_w-30, y+180], outline='#888', width=2, fill='#fff')
        d.text((x+card_w-75, y+135), "QR", fill='#888', font=font(16), anchor='mm')

    draw_card(left_x, strip_y, 'FRONT')
    draw_card(right_x, strip_y, 'BACK')

    # Bottom page marker (must not be clipped in full-page render)
    d.line([60, H-90, W-60, H-90], fill='#333', width=2)
    d.text((W/2, H-55), "BOTTOM EDGE MARKER - FULL PAGE RENDER MUST INCLUDE THIS LINE", fill='#333', font=bold(20), anchor='mm')
    return img


def draw_generic_image_pdf_page(label: str, size=(1600, 2200)) -> Image.Image:
    W,H = size
    img = Image.new('RGB', (W,H), 'white')
    d = ImageDraw.Draw(img)
    def font(size):
        for name in ["/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", "DejaVuSans.ttf"]:
            try: return ImageFont.truetype(name, size)
            except: pass
        return ImageFont.load_default()
    def bold(size):
        for name in ["/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", "DejaVuSans-Bold.ttf"]:
            try: return ImageFont.truetype(name, size)
            except: pass
        return font(size)
    d.rectangle([0,0,W,140], fill='#1f6f5f')
    d.text((W/2, 70), label, fill='white', font=bold(42), anchor='mm')
    # content blocks
    colors = ['#fde68a','#bfdbfe','#bbf7d0','#fecaca','#ddd6fe','#fed7aa']
    for i in range(12):
        x = 80 + (i%2)*760
        y = 200 + (i//2)*300
        d.rounded_rectangle([x,y,x+680,y+240], radius=20, fill=colors[i%len(colors)], outline='#555', width=2)
        d.text((x+30,y+30), f"Block {i+1}", fill='#222', font=bold(28))
        d.text((x+30,y+90), "Synthetic image-only PDF test content.", fill='#333', font=font(22))
        d.text((x+30,y+140), "No real personal data.", fill='#333', font=font(22))
    d.text((W/2, H-60), "BOTTOM VISIBLE MARKER", fill='#111', font=bold(28), anchor='mm')
    return img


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


def merge_pdfs(paths, output_pdf: Path):
    out = pikepdf.Pdf.new()
    for p in paths:
        with pikepdf.open(p) as src:
            out.pages.extend(src.pages)
    out.save(output_pdf)
    print(f'wrote {output_pdf.relative_to(ROOT)} (merged {len(paths)} files)')


def main():
    # 1. Normal text-based PDF
    text_pdf = make_simple_text_pdf([
        ["SYNTHETIC TEXT PDF (NETCAFE TEST)", "This is a normal text-based PDF page.", "It contains selectable text rendered by PDF fonts.", "Line A: The quick brown fox jumps over the lazy dog.", "Line B: 0123456789 ABCDEF", "Line C: Full page content must be visible.", "Bottom marker: TEXT-PDF-BOTTOM-OK"],
    ])
    save_bytes(FIX / 'text_normal.pdf', text_pdf)

    # 2. Vector-based PDF
    save_bytes(FIX / 'vector_graphics.pdf', make_vector_pdf())

    # 3. Image-only PDF (raster page)
    img = draw_generic_image_pdf_page("SYNTHETIC IMAGE-ONLY PDF (NETCAFE TEST)")
    save_bytes(FIX / 'image_only.pdf', make_image_only_pdf(img, page_size_pt=(A4_W, A4_H)))

    # 4. Multi-page PDF
    multi = make_simple_text_pdf([
        ["SYNTHETIC MULTI-PAGE PDF - PAGE 1", "Page 1 of 3.", "Used to test page count and rendering.", "Bottom marker: PAGE-1-BOTTOM"],
        ["SYNTHETIC MULTI-PAGE PDF - PAGE 2", "Page 2 of 3.", "Different content.", "Bottom marker: PAGE-2-BOTTOM"],
        ["SYNTHETIC MULTI-PAGE PDF - PAGE 3", "Page 3 of 3.", "Last page.", "Bottom marker: PAGE-3-BOTTOM"],
    ])
    save_bytes(FIX / 'multipage_3.pdf', multi)

    # 5. Rotated PDF (90 degrees)
    rotate_pdf(FIX / 'text_normal.pdf', FIX / 'rotated_90.pdf', 90)

    # 6. Password-protected PDF
    add_password(FIX / 'text_normal.pdf', FIX / 'password_protected.pdf', user_password='Test@1234')

    # 7. Incorrect-password case is a test behavior (same file as #6) - also create another with known password
    add_password(FIX / 'text_normal.pdf', FIX / 'password_JADH2010.pdf', user_password='JADH2010')

    # 8. Different page dimensions (Letter / custom small / wide)
    letter = make_simple_text_pdf([
        ["SYNTHETIC LETTER-SIZE PDF", "US Letter page (612x792 pt).", "Tests non-A4 dimensions.", "Bottom marker: LETTER-BOTTOM"],
    ], page_size=(LETTER_W, LETTER_H))
    save_bytes(FIX / 'letter_size.pdf', letter)

    small = make_simple_text_pdf([
        ["SYNTHETIC SMALL PAGE PDF", "Custom small page (400x500 pt).", "Bottom marker: SMALL-BOTTOM"],
    ], page_size=(400, 500))
    save_bytes(FIX / 'small_page.pdf', small)

    # 9. Different page orientations (landscape)
    landscape = make_simple_text_pdf([
        ["SYNTHETIC LANDSCAPE PDF", "Landscape A4 page.", "Width > height.", "The full page must render without clipping.", "Bottom marker: LANDSCAPE-BOTTOM"],
    ], page_size=(A4_H, A4_W))
    save_bytes(FIX / 'landscape_a4.pdf', landscape)

    # 10. Large PDF (many pages, text + vector). Keep reasonable but "large".
    pages = []
    for i in range(12):
        pages.append([f"SYNTHETIC LARGE PDF - PAGE {i+1}/12", f"Page {i+1} content block.", "Lorem ipsum dolor sit amet " * 8, "Sed do eiusmod tempor incididunt ut labore." , f"Bottom marker: LARGE-PAGE-{i+1}-BOTTOM"])
    save_bytes(FIX / 'large_12page.pdf', make_simple_text_pdf(pages))

    # 11. Synthetic Aadhaar-style front/back layout (fictional)
    aadhaar_img = make_synthetic_id_page('aadhaar')
    aadhaar_img.save(FIX / 'aadhaar_style_source.png')
    save_bytes(FIX / 'aadhaar_style_synthetic.pdf', make_image_only_pdf(aadhaar_img, page_size_pt=(A4_W, A4_H)))
    # also save the full-page render reference image (what "original" should look like)
    aadhaar_img.save(FIX / 'aadhaar_style_reference.png')

    # 12. Synthetic PAN-style layout (fictional)
    pan_img = make_synthetic_id_page('pan')
    pan_img.save(FIX / 'pan_style_source.png')
    save_bytes(FIX / 'pan_style_synthetic.pdf', make_image_only_pdf(pan_img, page_size_pt=(A4_W, A4_H)))

    # 13. Synthetic EPIC-style layout (fictional)
    epic_img = make_synthetic_id_page('epic')
    epic_img.save(FIX / 'epic_style_source.png')
    save_bytes(FIX / 'epic_style_synthetic.pdf', make_image_only_pdf(epic_img, page_size_pt=(A4_W, A4_H)))

    # Bonus: image fixtures for image processing foundation
    aadhaar_img.save(FIX / 'sample_photo.jpg', format='JPEG', quality=90)
    aadhaar_img.resize((1200, 1700)).save(FIX / 'sample_photo.png', format='PNG')

    # A wide image and a very large image
    wide = Image.new('RGB', (2400, 1200), '#f0f9ff')
    d = ImageDraw.Draw(wide)
    d.rectangle([50,50,2350,1150], outline='#0f766e', width=8)
    d.text((1200,600), 'SYNTHETIC WIDE IMAGE', fill='#0f766e', anchor='mm')
    wide.save(FIX / 'wide_image.jpg', quality=90)

    # manifest
    manifest = []
    for p in sorted(FIX.glob('*')):
        if p.is_file():
            manifest.append({'name': p.name, 'size': p.stat().st_size})
    (FIX / 'manifest.json').write_text(json.dumps(manifest, indent=2))
    print(f'wrote { (FIX/"manifest.json").relative_to(ROOT) }')


if __name__ == '__main__':
    main()
