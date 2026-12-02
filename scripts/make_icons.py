#!/usr/bin/env python
"""Genera el icono de lanzador de Jogo Bonito Walking F.C.

Dibuja un escudo lima con un balón y el monograma JB, sobre un fondo
verde oscuro con líneas de campo. Genera:
  - iconos legacy (mipmap-*/ic_launcher.png y _round.png)
  - capas adaptive (foreground/background a 108dp)
  - una hoja de vista previa en dist/icon-preview.png
"""

from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageOps

ROOT = Path(__file__).resolve().parent.parent
RES = ROOT / "android" / "app" / "src" / "main" / "res"
DIST = ROOT / "dist"

LIME_TOP = (236, 255, 134, 255)
LIME_BOTTOM = (166, 219, 42, 255)
GOLD = (255, 210, 94, 255)
DARK = (8, 18, 7, 255)
DARK_2 = (11, 24, 11, 255)
CREAM = (248, 252, 242, 255)

FONT_CANDIDATES = [
    Path(r"C:\Windows\Fonts\impact.ttf"),
    Path(r"C:\Windows\Fonts\seguibl.ttf"),
    Path(r"C:\Windows\Fonts\arialbd.ttf"),
]


def font(size):
    for path in FONT_CANDIDATES:
        if path.exists():
            return ImageFont.truetype(str(path), int(size))
    return ImageFont.load_default()


def radial_background(size):
    grad = Image.radial_gradient("L").resize((size, size), Image.LANCZOS)
    bg = ImageOps.colorize(grad, black=(18, 53, 27), white=(4, 9, 5)).convert("RGBA")

    overlay = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(overlay)
    d.ellipse(
        [size * 0.18, size * 0.02, size * 0.82, size * 0.66],
        fill=(217, 255, 87, 42),
    )
    overlay = overlay.filter(ImageFilter.GaussianBlur(size * 0.10))
    bg = Image.alpha_composite(bg, overlay)

    lines = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(lines)
    lw = max(1, int(size * 0.004))
    line_color = (217, 255, 87, 16)
    cx, cy = size * 0.5, size * 0.62
    d.ellipse([cx - size * 0.18, cy - size * 0.18, cx + size * 0.18, cy + size * 0.18], outline=line_color, width=lw)
    d.line([0, cy, size, cy], fill=line_color, width=lw)
    d.rectangle([size * 0.24, size * 0.86, size * 0.76, size], outline=line_color, width=lw)
    for i in range(6):
        x = size * i / 6
        d.line([x, 0, x, size], fill=(255, 255, 255, 6), width=lw)
    bg = Image.alpha_composite(bg, lines)
    return bg


def shield_mask(size, left, top, right, shoulder, bottom, radius):
    """Escudo clásico: esquinas superiores redondeadas y laterales curvos."""
    import math
    mask = Image.new("L", (size, size), 0)
    d = ImageDraw.Draw(mask)
    cx = (left + right) / 2
    pts = []
    # Arco superior izquierdo.
    cxl, cyl = left + radius, top + radius
    for deg in range(180, 271, 6):
        a = math.radians(deg)
        pts.append((cxl + radius * math.cos(a), cyl + radius * math.sin(a)))
    # Arco superior derecho.
    cxr, cyr = right - radius, top + radius
    for deg in range(270, 361, 6):
        a = math.radians(deg)
        pts.append((cxr + radius * math.cos(a), cyr + radius * math.sin(a)))
    # Lateral derecho hasta el hombro.
    pts.append((right, shoulder))
    # Curva derecha hasta la punta.
    ctrl_y = shoulder + (bottom - shoulder) * 0.58
    for i in range(1, 25):
        t = i / 24
        mt = 1 - t
        x = mt * mt * right + 2 * mt * t * right + t * t * cx
        y = mt * mt * shoulder + 2 * mt * t * ctrl_y + t * t * bottom
        pts.append((x, y))
    # Curva izquierda desde la punta hasta el hombro.
    for i in range(1, 25):
        t = i / 24
        mt = 1 - t
        x = mt * mt * cx + 2 * mt * t * left + t * t * left
        y = mt * mt * bottom + 2 * mt * t * ctrl_y + t * t * shoulder
        pts.append((x, y))
    # Lateral izquierdo hasta el arco superior.
    pts.append((left, top + radius))
    d.polygon(pts, fill=255)
    return mask


def vertical_gradient(size, top_color, bottom_color):
    grad = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(grad)
    for y in range(size):
        t = y / max(1, size - 1)
        color = tuple(int(top_color[i] + (bottom_color[i] - top_color[i]) * t) for i in range(4))
        d.line([(0, y), (size, y)], fill=color)
    return grad


def star_points(cx, cy, outer, inner):
    import math
    pts = []
    for i in range(10):
        r = outer if i % 2 == 0 else inner
        a = -math.pi / 2 + i * math.pi / 5
        pts.append((cx + math.cos(a) * r, cy + math.sin(a) * r))
    return pts


def draw_ball(img, cx, cy, radius):
    layer = Image.new("RGBA", img.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    d.ellipse([cx - radius * 1.02 + radius * 0.16, cy - radius * 1.02 + radius * 0.28,
               cx + radius * 1.02 + radius * 0.16, cy + radius * 1.02 + radius * 0.28],
              fill=(0, 0, 0, 95))
    layer = layer.filter(ImageFilter.GaussianBlur(radius * 0.18))
    img.alpha_composite(layer)

    d = ImageDraw.Draw(img)
    outline = max(1, int(radius * 0.09))
    d.ellipse([cx - radius, cy - radius, cx + radius, cy + radius], fill=CREAM, outline=DARK, width=outline)

    import math
    pent_r = radius * 0.36
    pent = []
    for i in range(5):
        a = -math.pi / 2 + i * math.pi * 2 / 5
        pent.append((cx + math.cos(a) * pent_r, cy + math.sin(a) * pent_r))
    d.polygon(pent, fill=DARK)
    for px, py in pent:
        ex = cx + (px - cx) * (radius * 0.98 / pent_r)
        ey = cy + (py - cy) * (radius * 0.98 / pent_r)
        d.line([(px, py), (ex, ey)], fill=DARK, width=max(1, int(radius * 0.075)))
    for i in range(5):
        a = -math.pi / 2 + (i + 0.5) * math.pi * 2 / 5
        d.arc([cx - radius * 0.96, cy - radius * 0.96, cx + radius * 0.96, cy + radius * 0.96],
              math.degrees(a) - 18, math.degrees(a) + 18, fill=DARK, width=max(1, int(radius * 0.06)))


def draw_crest(base, cx, top, width, height, star=True, star_scale=0.065, star_gap=0.105):
    size = base.size[0]
    left = cx - width / 2
    right = cx + width / 2
    shoulder = top + height * 0.62
    bottom = top + height
    radius = width * 0.14

    shadow_mask = shield_mask(size, left - width * 0.05, top - height * 0.02,
                              right + width * 0.05, shoulder, bottom + height * 0.03, radius)
    shadow = Image.new("RGBA", base.size, (0, 0, 0, 0))
    shadow.paste((0, 0, 0, 130), (0, 0), shadow_mask)
    shadow = shadow.filter(ImageFilter.GaussianBlur(width * 0.05))
    shadow = Image.composite(shadow, Image.new("RGBA", base.size, (0, 0, 0, 0)), shadow_mask)
    shadow_layer = Image.new("RGBA", base.size, (0, 0, 0, 0))
    shadow_layer.alpha_composite(shadow, (0, int(height * 0.025)))
    base.alpha_composite(shadow_layer)

    outer = shield_mask(size, left - width * 0.035, top - height * 0.012,
                        right + width * 0.035, shoulder, bottom + height * 0.018, radius)
    gold = shield_mask(size, left - width * 0.018, top - height * 0.006,
                       right + width * 0.018, shoulder, bottom + height * 0.009, radius)
    inner = shield_mask(size, left, top, right, shoulder, bottom, radius)

    base.paste(DARK, (0, 0), outer)
    base.paste(GOLD, (0, 0), gold)
    base.paste(vertical_gradient(size, LIME_TOP, LIME_BOTTOM), (0, 0), inner)

    shade = Image.new("RGBA", base.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(shade)
    d.polygon([(left, shoulder * 0.92), (right, top), (right, top + height * 0.16),
               (left, shoulder * 1.08)], fill=(8, 18, 7, 26))
    d.polygon([(left, bottom - height * 0.20), (right, bottom - height * 0.32),
               (right, bottom), (left, bottom)], fill=(8, 18, 7, 18))
    base.alpha_composite(Image.composite(shade, Image.new("RGBA", base.size, (0, 0, 0, 0)), inner))

    shine = Image.new("RGBA", base.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(shine)
    d.rounded_rectangle([left + width * 0.06, top + height * 0.03, right - width * 0.06,
                         top + height * 0.12], radius=width * 0.05, fill=(255, 255, 255, 38))
    base.alpha_composite(Image.composite(shine, Image.new("RGBA", base.size, (0, 0, 0, 0)), inner))

    if star:
        sr = width * star_scale
        sy = top - height * star_gap
        if sy - sr < 0:
            sy = top - height * 0.06
        pts = star_points(cx, sy, sr, sr * 0.44)
        d = ImageDraw.Draw(base)
        d.polygon(pts, fill=GOLD, outline=DARK, width=max(1, int(sr * 0.13)))

    ball_r = width * 0.155
    draw_ball(base, cx, top + height * 0.30, ball_r)

    text_size = int(width * 0.39)
    f = font(text_size)
    d = ImageDraw.Draw(base)
    ty = top + height * 0.68
    bbox = d.textbbox((0, 0), "JB", font=f)
    tw = bbox[2] - bbox[0]
    if tw > width * 0.78:
        f = font(text_size * (width * 0.78) / tw)
        bbox = d.textbbox((0, 0), "JB", font=f)
        tw = bbox[2] - bbox[0]
    d.text((cx, ty), "JB", font=f, fill=DARK, anchor="mm",
           stroke_width=max(1, int(text_size * 0.018)), stroke_fill=DARK)
    line_w = width * 0.26
    line_y = ty + text_size * 0.42
    if line_y + height * 0.03 < bottom:
        d.rounded_rectangle([cx - line_w / 2, line_y, cx + line_w / 2, line_y + max(2, height * 0.012)],
                            radius=max(2, height * 0.006), fill=(8, 18, 7, 120))


def render_full(size):
    ss = 4
    work = size * ss
    img = radial_background(work)
    draw_crest(img, work * 0.5, work * 0.245, work * 0.585, work * 0.66)
    return img.resize((size, size), Image.LANCZOS)


def render_round(size):
    ss = 4
    work = size * ss
    img = radial_background(work)
    draw_crest(img, work * 0.5, work * 0.255, work * 0.56, work * 0.63)
    mask = Image.new("L", (work, work), 0)
    d = ImageDraw.Draw(mask)
    d.ellipse([0, 0, work - 1, work - 1], fill=255)
    out = Image.new("RGBA", (work, work), (0, 0, 0, 0))
    out.paste(img, (0, 0), mask)
    return out.resize((size, size), Image.LANCZOS)


def radial_background_rect(w, h):
    grad = Image.radial_gradient("L").resize((w, h), Image.LANCZOS)
    bg = ImageOps.colorize(grad, black=(18, 53, 27), white=(4, 9, 5)).convert("RGBA")
    overlay = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(overlay)
    d.ellipse([w * 0.08, h * 0.06, w * 0.92, h * 0.78], fill=(217, 255, 87, 38))
    overlay = overlay.filter(ImageFilter.GaussianBlur(min(w, h) * 0.10))
    bg = Image.alpha_composite(bg, overlay)

    lines = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(lines)
    lw = max(1, int(min(w, h) * 0.004))
    color = (217, 255, 87, 13)
    cx, cy = w * 0.5, h * 0.58
    r = min(w, h) * 0.22
    d.ellipse([cx - r, cy - r, cx + r, cy + r], outline=color, width=lw)
    d.line([0, cy, w, cy], fill=color, width=lw)
    d.rectangle([w * 0.25, h * 0.90, w * 0.75, h], outline=color, width=lw)
    return bg


def draw_spaced(draw, center_x, y, text, f, fill, spacing=0.0, anchor="ls"):
    widths = [draw.textlength(ch, font=f) for ch in text]
    total = sum(widths) + spacing * (len(text) - 1)
    x = center_x - total / 2
    for ch, cw in zip(text, widths):
        draw.text((x, y), ch, font=f, fill=fill, anchor=anchor)
        x += cw + spacing


def render_splash(w, h):
    img = radial_background_rect(w, h)
    landscape = w > h
    crest_size = int(min(w, h) * (0.48 if landscape else 0.54))
    title_size = max(15, int(min(w, h) * (0.044 if landscape else 0.055)))
    sub_size = max(9, int(title_size * 0.48))
    gap = title_size * 1.10
    group_h = crest_size + gap + title_size + sub_size * 3.2
    top = max(0, int((h - group_h) / 2))

    crest = Image.new("RGBA", (crest_size, crest_size), (0, 0, 0, 0))
    glow = Image.new("RGBA", (crest_size, crest_size), (0, 0, 0, 0))
    d = ImageDraw.Draw(glow)
    d.ellipse([crest_size * 0.12, crest_size * 0.10, crest_size * 0.88, crest_size * 0.88],
              fill=(217, 255, 87, 48))
    glow = glow.filter(ImageFilter.GaussianBlur(crest_size * 0.09))
    crest.alpha_composite(glow)
    draw_crest(crest, crest_size * 0.5, crest_size * 0.14, crest_size * 0.72,
               crest_size * 0.66, star_scale=0.06, star_gap=0.09)

    img.alpha_composite(crest, ((w - crest_size) // 2, top))

    f_title = font(title_size)
    f_sub = font(sub_size)
    y_title = top + crest_size + gap
    d = ImageDraw.Draw(img)
    draw_spaced(d, w / 2, y_title, "JOGO BONITO", f_title, (244, 248, 239, 255), spacing=title_size * 0.05)
    draw_spaced(d, w / 2, y_title + sub_size * 2.0, "WALKING F.C.", f_sub, (217, 255, 87, 255),
                spacing=sub_size * 0.22)

    rule_w = min(w * 0.22, title_size * 7)
    ry = y_title + sub_size * 3.1
    d.rounded_rectangle([w / 2 - rule_w / 2, ry, w / 2 + rule_w / 2, ry + max(1, int(sub_size * 0.16))],
                        radius=max(1, int(sub_size * 0.08)), fill=(217, 255, 87, 120))
    return img.convert("RGB")


def render_foreground(size):
    ss = 4
    work = size * ss
    img = Image.new("RGBA", (work, work), (0, 0, 0, 0))
    glow = Image.new("RGBA", (work, work), (0, 0, 0, 0))
    d = ImageDraw.Draw(glow)
    d.ellipse([work * 0.16, work * 0.12, work * 0.84, work * 0.86], fill=(217, 255, 87, 44))
    glow = glow.filter(ImageFilter.GaussianBlur(work * 0.08))
    img.alpha_composite(glow)
    draw_crest(img, work * 0.5, work * 0.27, work * 0.48, work * 0.52,
               star_scale=0.05, star_gap=0.085)
    return img.resize((size, size), Image.LANCZOS)


def render_background(size):
    ss = 2
    return radial_background(size * ss).resize((size, size), Image.LANCZOS)


def main():
    DIST.mkdir(exist_ok=True)
    legacy = {"mdpi": 48, "hdpi": 72, "xhdpi": 96, "xxhdpi": 144, "xxxhdpi": 192}
    for density, size in legacy.items():
        folder = RES / f"mipmap-{density}"
        folder.mkdir(parents=True, exist_ok=True)
        render_full(size).save(folder / "ic_launcher.png")
        render_round(size).save(folder / "ic_launcher_round.png")
        render_foreground(int(108 * size / 48)).save(folder / "ic_launcher_foreground.png")
        render_background(int(108 * size / 48)).save(folder / "ic_launcher_background.png")
        print("mipmap-" + density)

    render_full(512).save(DIST / "icon-512.png")
    render_round(512).save(DIST / "icon-round-512.png")

    pwa = ROOT / "icons"
    pwa.mkdir(exist_ok=True)
    render_full(192).save(pwa / "icon-192.png")
    render_full(512).save(pwa / "icon-512.png")
    render_full(180).save(pwa / "apple-touch-icon.png")
    Image.alpha_composite(render_background(512), render_foreground(512)).save(pwa / "icon-maskable-512.png")
    print("PWA icons -> icons/")

    ios_icon = ROOT / "ios" / "App" / "App" / "Assets.xcassets" / "AppIcon.appiconset" / "AppIcon-512@2x.png"
    if ios_icon.parent.exists():
        render_full(1024).convert("RGB").save(ios_icon)
        print("iOS AppIcon")

    ios_splash = ROOT / "ios" / "App" / "App" / "Assets.xcassets" / "Splash.imageset"
    if ios_splash.exists():
        splash = render_splash(2732, 2732)
        for name in ("splash-2732x2732.png", "splash-2732x2732-1.png", "splash-2732x2732-2.png"):
            splash.save(ios_splash / name)
        print("iOS Splash")

    splashes = {
        "drawable/splash.png": (480, 320),
        "drawable-land-mdpi/splash.png": (480, 320),
        "drawable-land-hdpi/splash.png": (800, 480),
        "drawable-land-xhdpi/splash.png": (1280, 720),
        "drawable-land-xxhdpi/splash.png": (1600, 960),
        "drawable-land-xxxhdpi/splash.png": (1920, 1280),
        "drawable-port-mdpi/splash.png": (320, 480),
        "drawable-port-hdpi/splash.png": (480, 800),
        "drawable-port-xhdpi/splash.png": (720, 1280),
        "drawable-port-xxhdpi/splash.png": (960, 1600),
        "drawable-port-xxxhdpi/splash.png": (1280, 1920),
    }
    for rel, (w, h) in splashes.items():
        target = RES / rel
        target.parent.mkdir(parents=True, exist_ok=True)
        render_splash(w, h).save(target)
        print("splash " + rel)

    render_splash(1080, 1920).save(DIST / "splash-preview.png")

    sheet = Image.new("RGBA", (920, 300), (18, 24, 18, 255))
    x = 20
    for size in (192, 144, 96, 72, 48):
        icon = render_full(size)
        sheet.alpha_composite(icon, (x, 20))
        x += size + 16
    x = 20
    y = 20 + 192 + 10
    for size in (192, 144, 96, 72, 48):
        icon = render_foreground(size)
        sheet.alpha_composite(icon, (x, y))
        x += size + 16
    sheet.save(DIST / "icon-preview.png")
    print("Preview: dist/icon-preview.png")


if __name__ == "__main__":
    main()
