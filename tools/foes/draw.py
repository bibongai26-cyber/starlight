"""적 캐릭터를 그리는 작은 도구. 점 목록으로 모양을 만들고, 빛은 왼쪽 위에서 오는 것으로 명암을 자동으로 넣는다."""
import colorsys, math

INK = '#17110f'

def rgb(h): h = h.lstrip('#'); return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))
def hexa(c): return '#%02x%02x%02x' % tuple(max(0, min(255, round(v))) for v in c)
def mix(a, b, k): a, b = rgb(a), rgb(b); return hexa([x + (y - x) * k for x, y in zip(a, b)])
def dark(c, k=.38): return mix(c, '#140a1e', k)
def light(c, k=.3): return mix(c, '#fff6df', k)

def f(v): return ('%.1f' % v).rstrip('0').rstrip('.')
def smooth(pts, closed=True, t=.5):
    """점들을 지나는 부드러운 곡선 (Catmull-Rom). 점에 세 번째 값 0 을 주면 그 점은 뾰족하게"""
    n = len(pts); P = [p[:2] for p in pts]; sharp = [len(p) > 2 and p[2] == 0 for p in pts]
    d = f'M{f(P[0][0])} {f(P[0][1])}'
    for i in range(n if closed else n - 1):
        p0, p1, p2, p3 = P[(i - 1) % n] if closed or i else P[i], P[i], P[(i + 1) % n], P[(i + 2) % n] if closed or i + 2 < n else P[(i + 1) % n]
        a = p1 if sharp[i] else (p1[0] + (p2[0] - p0[0]) * t / 3, p1[1] + (p2[1] - p0[1]) * t / 3)
        b = p2 if sharp[(i + 1) % n] else (p2[0] - (p3[0] - p1[0]) * t / 3, p2[1] - (p3[1] - p1[1]) * t / 3)
        d += f'C{f(a[0])} {f(a[1])} {f(b[0])} {f(b[1])} {f(p2[0])} {f(p2[1])}'
    return d + ('Z' if closed else '')
def poly(pts): return 'M' + 'L'.join(f'{f(x)} {f(y)}' for x, y in [p[:2] for p in pts]) + 'Z'
def ellipse(cx, cy, rx, ry=None):
    ry = ry or rx
    return f'M{f(cx - rx)} {f(cy)}A{f(rx)} {f(ry)} 0 1 1 {f(cx + rx)} {f(cy)}A{f(rx)} {f(ry)} 0 1 1 {f(cx - rx)} {f(cy)}Z'
def limb(pts, widths):
    """가운데 선과 굵기로 팔다리 모양"""
    L, R = [], []
    for i, (x, y) in enumerate(pts):
        a, b = pts[max(0, i - 1)], pts[min(len(pts) - 1, i + 1)]
        dx, dy = b[0] - a[0], b[1] - a[1]; q = math.hypot(dx, dy) or 1
        nx, ny = -dy / q * widths[i] / 2, dx / q * widths[i] / 2
        L.append((x + nx, y + ny)); R.append((x - nx, y - ny))
    return smooth(L + R[::-1], t=.8)

class Art:
    def __init__(self, rim, size=500):
        self.rim, self.size, self.out, self.n, self.defs = rim, size, [], 0, ''
    def raw(self, s): self.out.append(s); return self
    def part(self, d, color, off=11, line=5, rim=True, shade=None, extra=''):
        """d 를 color 로 칠하고 오른쪽 아래에 그늘과 속성 색 테두리 빛을 넣는다. extra 는 모양 안쪽에만 그릴 무늬"""
        self.n += 1; k = f'c{self.n}'; sh = shade or dark(color)
        self.out.append(f'<clipPath id="{k}"><path d="{d}"/></clipPath><path d="{d}" fill="{sh}"/><g clip-path="url(#{k})">'
            + (f'<path d="{d}" fill="{mix(self.rim, sh, .25)}"/><path d="{d}" transform="translate({f(-off * .34)} {f(-off * .26)})" fill="{sh}"/>' if rim else '')
            + f'<path d="{d}" transform="translate({f(-off * .85)} {f(-off)})" fill="{color}"/>{extra}</g>'
            + (f'<path d="{d}" fill="none" stroke="{INK}" stroke-width="{line}" stroke-linejoin="round"/>' if line else ''))
        return self
    def line(self, d, color=INK, w=4, op=1): self.out.append(f'<path d="{d}" fill="none" stroke="{color}" stroke-width="{w}" stroke-linecap="round" stroke-linejoin="round" opacity="{op}"/>'); return self
    def fill(self, d, color, op=1): self.out.append(f'<path d="{d}" fill="{color}" opacity="{op}"/>'); return self
    def glow(self, d, color, blur=8, op=1): self.out.append(f'<path d="{d}" fill="{color}" opacity="{op}" filter="url(#b{blur})"/>'); return self
    def flip(self, fn):
        """왼쪽에 그린 것을 오른쪽에도 (명암은 뒤집히지 않게 점을 뒤집어 그린다)"""
        fn(lambda pts: pts); fn(lambda pts: [(self.size - p[0], *p[1:]) for p in pts][::-1]); return self
    def eye(self, x, y, w, h, tilt, color):
        """빛나는 눈"""
        d = smooth([(-w, h * .2, 0), (-w * .1, -h * .75), (w, -h * .35, 0), (w * .15, h * .8)])
        for dd, c, extra in ((d, color, 'filter="url(#b8)" opacity=".9"'), (d, color, ''), (ellipse(w * .1, 0, h * .42, h * .5), '#fffbe8', '')):
            self.out.append(f'<path d="{dd}" transform="translate({f(x)} {f(y)}) rotate({tilt})" fill="{c}" {extra}/>')
        return self
    def svg(self):
        blur = ''.join(f'<filter id="b{b}" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="{b}"/></filter>' for b in (4, 8, 16))
        return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {self.size} {self.size}" width="{self.size * 2}" height="{self.size * 2}"><defs>{blur}{self.defs}</defs>{"".join(self.out)}</svg>'
