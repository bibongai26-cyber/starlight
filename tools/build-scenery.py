"""산길 배경 img/ridges.svg, img/ledge.svg 를 만든다. 사용: python3 tools/build-scenery.py"""
import random
W = 1600
def ridge(seed, base, rough, step=8, decay=.55):
    r = random.Random(seed); n = 1
    pts = [base + r.uniform(-rough, rough) for _ in range(6)]
    amp = rough
    while W / (len(pts) - 1) > step:
        amp *= decay; out = []
        for a, b in zip(pts, pts[1:]): out += [a, (a + b) / 2 + r.uniform(-amp, amp)]
        pts = out + [pts[-1]]
    dx = W / (len(pts) - 1)
    return [(round(i * dx), round(y)) for i, y in enumerate(pts)]
def path(pts, h): return 'M0 %d' % h + ''.join('L%d %d' % p for p in pts) + 'L%d %dZ' % (W, h)
H = 700
layers = [(3, 250, 150, '#41585f'), (12, 380, 120, '#2e444b'), (25, 510, 90, '#1e3037')]
svg = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" preserveAspectRatio="xMidYMax slice"><defs>'
for i, (_, _, _, c) in enumerate(layers):
    svg += f'<linearGradient id="g{i}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="{c}"/><stop offset="1" stop-color="#6f878a" stop-opacity=".55"/></linearGradient>'
svg += '</defs>'
for i, (s, b, r, c) in enumerate(layers): svg += f'<path d="{path(ridge(s, b, r), H)}" fill="{c}"/><path d="{path(ridge(s, b, r), H)}" fill="url(#g{i})" opacity=".5"/>'
open('img/ridges.svg', 'w').write(svg + '</svg>')
pts = [(x, y + (abs(x - W / 2) / (W / 2)) ** 2 * -26) for x, y in ridge(41, 46, 12, 10, .6)]
pts = [(x, round(y)) for x, y in pts]
open('img/ledge.svg', 'w').write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} 90" preserveAspectRatio="none"><path d="{path(pts, 90)}" fill="#0c1417"/></svg>')
