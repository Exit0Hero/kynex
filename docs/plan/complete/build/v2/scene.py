"""Life Goal scene 'Walk to the temple at sunrise', drawn in SVG so it can be shown at any stage.
mode 'paint': pencil sketch that fills with colour layer by layer.  mode 'mist': full scene behind fog that clears.
p = progress 0..1 (5 stages: p = stage/5)."""

LAYERS = {
    "sky": '<rect x="0" y="0" width="400" height="260" fill="url(#sky{u})"/>'
           '<circle cx="292" cy="118" r="58" fill="url(#sunglow{u})"/><circle cx="292" cy="118" r="27" fill="#FFB25E"/>',
    "far": '<path d="M0 150 C40 132 80 128 120 138 C160 148 190 120 235 116 C280 112 320 134 400 126 L400 260 L0 260Z" fill="#C7D3DD"/>'
           '<path d="M0 170 C50 156 95 160 140 168 C190 176 230 150 280 150 C330 150 360 166 400 160 L400 260 L0 260Z" fill="#9FB3C3"/>',
    "mid": '<path d="M0 196 C60 178 120 172 175 180 C215 186 238 160 270 156 C310 152 350 176 400 182 L400 260 L0 260Z" fill="#5E7F99"/>'
           # temple on the hill (shikhara)
           '<g transform="translate(255 98)"><path d="M14 0 L18 6 L16 6 C22 16 25 30 26 44 L2 44 C3 30 6 16 12 6 L10 6Z" fill="#F7F5EF"/>'
           '<rect x="-6" y="44" width="40" height="16" fill="#F1E6D8"/><rect x="8" y="49" width="12" height="11" rx="6" fill="#8A6A52"/>'
           '<path d="M14 -10 L14 0" stroke="#7A5A42" stroke-width="1.4"/><path d="M14 -10 L24 -6 L14 -3Z" fill="#FF7800"/></g>',
    "near": '<path d="M0 222 C80 204 160 206 230 214 C300 222 350 210 400 212 L400 260 L0 260Z" fill="#2F4F66"/>'
            '<path d="M150 260 C176 238 214 226 246 212 C258 206 266 196 270 182 L276 182 C276 198 270 212 258 222 C232 240 222 250 214 260Z" fill="#F3E3C8"/>'
            '<g fill="#1F3A4D"><path d="M60 214 C56 196 58 176 64 160 C70 176 72 196 68 214Z"/><path d="M78 212 C75 198 76 184 81 172 C86 184 87 198 84 212Z"/>'
            '<path d="M332 210 C328 192 330 174 336 160 C342 174 344 192 340 210Z"/><path d="M350 212 C347 200 348 188 352 178 C356 188 357 200 354 212Z"/></g>',
    "life": '<g fill="#0B2233"><circle cx="226" cy="214" r="3.2"/><path d="M223 218 h6 l1.5 9 -2 0 -1.2 -6 -1 6 -2 0 z"/></g>'
            '<g fill="none" stroke="#0B2233" stroke-width="1.3" stroke-linecap="round"><path d="M150 72 q4 -4 8 0 q4 -4 8 0"/><path d="M178 58 q3 -3 6 0 q3 -3 6 0"/></g>'
            '',
}
ORDER = ["sky", "far", "mid", "near", "life"]
BRUSH = {"sky": (300, 60), "far": (80, 150), "mid": (270, 150), "near": (200, 240), "life": (230, 200)}


def _lines(u):
    # pencil outline of every shape (no fill)
    import re
    out = []
    for k in ORDER[:-1]:
        g = LAYERS[k].replace("{u}", u)
        g = re.sub(r'<circle cx="292" cy="118" r="58"[^>]*/>', '', g)
        g = re.sub(r'fill="[^"]*"', 'fill="none"', g)
        out.append(g)
    return f'<g stroke="#5A4A3C" stroke-width="1.7" stroke-linejoin="round" opacity=".85" filter="url(#pencil{u})">{"".join(out)}</g>'


def scene(p, mode="paint", u="a", w=400, h=260, label=None):
    defs = (f'<defs><linearGradient id="sky{u}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F6C9A0"/><stop offset=".55" stop-color="#FCE3C8"/><stop offset="1" stop-color="#FFF3E4"/></linearGradient>'
            f'<radialGradient id="sunglow{u}"><stop offset="0" stop-color="#FFD39A" stop-opacity=".95"/><stop offset="1" stop-color="#FFD39A" stop-opacity="0"/></radialGradient>'
            f'<filter id="pencil{u}"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="3"/><feDisplacementMap in="SourceGraphic" scale="1.6"/></filter>'
            f'<filter id="brush{u}" x="-20%" y="-20%" width="140%" height="140%"><feTurbulence type="fractalNoise" baseFrequency=".035" numOctaves="3" seed="7"/><feDisplacementMap in="SourceGraphic" scale="46"/></filter>'
            f'<filter id="paper{u}"><feTurbulence type="fractalNoise" baseFrequency=".75" numOctaves="2" seed="5"/><feColorMatrix values="0 0 0 0 .45  0 0 0 0 .38  0 0 0 0 .3  0 0 0 .07 0"/></filter>')
    body = ""
    if mode == "paint":
        s = p * 5
        masks = ""
        START = {"sky": 1, "far": 1.5, "mid": 2, "near": 3, "life": 4}
        for i, k in enumerate(ORDER):
            r = max(0.0, min(1.0, s - START[k]))
            cx, cy = BRUSH[k]
            masks += (f'<mask id="m{k}{u}"><rect width="400" height="260" fill="black"/>'
                      f'<circle cx="{cx}" cy="{cy}" r="{r*520:.1f}" fill="white" filter="url(#brush{u})"/></mask>')
        defs += masks + "</defs>"
        body += f'<rect width="400" height="260" fill="#F7F1E6"/><rect width="400" height="260" filter="url(#paper{u})"/>'
        body += _lines(u) if p < 1 else f'<g opacity=".25">{_lines(u)}</g>'
        for i, k in enumerate(ORDER):
            if s - START[k] > 0:
                body += f'<g mask="url(#m{k}{u})" opacity=".96">{LAYERS[k].replace("{u}", u)}</g>'
    else:
        defs += f'<filter id="blur{u}" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="{12*(1-p)**1.3:.2f}"/></filter></defs>'
        full = "".join(LAYERS[k].replace("{u}", u) for k in ORDER[:-1])
        life = LAYERS["life"] if p > 0.8 else ""
        body += f'<g filter="url(#blur{u})">{full}<g opacity="{max(0,(p-0.8)/0.2):.2f}">{life}</g></g>'
        fog = 0.92 * (1 - p) ** 1.15
        body += (f'<rect width="400" height="260" fill="#F4F2EE" opacity="{fog:.3f}"/>'
                 f'<path d="M-20 {150+30*(1-p):.0f} C80 {120+20*p:.0f} 180 {170:.0f} 420 {130+30*p:.0f} L420 290 L-20 290Z" fill="#fff" opacity="{0.5*(1-p):.2f}"/>')
    if p >= 1:
        body += f'<rect width="400" height="260" fill="url(#sunglow{u})" opacity=".25"/>'
    lab = f'<div class="scene-lab">{label}</div>' if label else ""
    return (f'<div class="scene" style="position:relative;width:{w}px;height:{h}px;border-radius:20px;overflow:hidden">'
            f'<svg width="{w}" height="{h}" viewBox="0 0 400 260" preserveAspectRatio="xMidYMid slice" style="display:block">{defs}{body}</svg>{lab}</div>')
