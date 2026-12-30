"""적 그림 img/foes/*.webp 를 만든다. 웨스노스 전투(The Battle for Wesnoth)의 CC BY-SA 4.0 그림을 속성 색에 맞게 고친다.
사용: python3 tools/build-foes.py <wesnoth 저장소 경로>
그림을 바꾸려면 아래 표만 고친다. 라이선스가 CC BY-SA 4.0 이나 CC0 가 아닌 그림이면 멈춘다."""
import os, sys
import numpy as np
from PIL import Image
SRC = sys.argv[1]
CORE, SOF = 'data/core/images/portraits/', 'data/campaigns/Sceptre_of_Fire/images/portraits/'

# hue: [(색상 범위 시작, 끝, 새 색상 시작, 끝)] 0~360도 / sat, val 배수 / tint: (색, 세기) 전체에 살짝 입히는 색 / fade: 아래쪽을 흐리게 할 비율 / wipe: 지울 영역(왼, 위, 오른, 아래 비율)
FOES = {
    'minion-fire':      (CORE + 'monsters/ant-firebomb.webp', dict(sat=1.15)),
    'minion-water':     (CORE + 'monsters/crocodile.webp', dict(hue=[(40, 130, 188, 215)], sat=1.15, val=1.12)),
    'minion-wind':      (CORE + 'monsters/bat-dread.webp', dict(hue=[(0, 60, 150, 175), (330, 360, 150, 165)], sat=.75, val=1.25)),
    'minion-earth':     (CORE + 'monsters/giant-spider.webp', dict(val=1.1)),
    'minion-electric':  (CORE + 'monsters/herald.webp', dict(hue=[(230, 330, 40, 56)], sat=1.1, val=1.55)),
    'general-fire':     (SOF + 'monsters/wyrm-elder.webp', dict(hue=[(35, 140, 0, 32)], sat=1.25, fade=.1)),
    'general-water':    (CORE + 'nagas/naga-ophidian.webp', dict(hue=[(90, 200, 185, 215)], sat=1.1, fade=.1)),
    'general-wind':     (CORE + 'monsters/roc.webp', dict(tint=((130, 225, 195), .4), val=1.35, wipe=(0, .94, .42, 1))),
    'general-earth':    (CORE + 'monsters/scorpion-rock.webp', dict(tint=((190, 130, 70), .38))),
    'general-electric': (CORE + 'monsters/jinn.webp', dict(hue=[(195, 235, 36, 50), (235, 300, 48, 58)], sat=.95, val=1.12, fade=.12)),
    'boss':             (CORE + 'undead/skeletal_rider.webp', dict(tint=((165, 185, 225), .2), val=1.15, fade=.12)),
}

def edit(im, hue=(), sat=1, val=1, tint=None, fade=0, wipe=None):
    a = np.asarray(im.convert('RGBA')).astype(float)
    alpha = a[..., 3:]
    hsv = np.asarray(Image.fromarray(a[..., :3].astype('uint8')).convert('HSV')).astype(float)
    h = hsv[..., 0] * 360 / 255
    new = h.copy()
    for lo, hi, to_lo, to_hi in hue:
        m = (h >= lo) & (h <= hi)
        new[m] = to_lo + (h[m] - lo) / (hi - lo) * (to_hi - to_lo)
    hsv[..., 0] = new * 255 / 360
    hsv[..., 1] = np.clip(hsv[..., 1] * sat, 0, 255)
    hsv[..., 2] = np.clip(hsv[..., 2] * val, 0, 255)
    rgb = np.asarray(Image.fromarray(hsv.astype('uint8'), 'HSV').convert('RGB')).astype(float)
    if tint:
        color, k = np.array(tint[0], float), tint[1]
        gray = rgb.mean(axis=2, keepdims=True)
        rgb = rgb * (1 - k) + (gray / 160 * color) * k
    if wipe:
        H, W = a.shape[:2]
        alpha = alpha.copy()
        alpha[int(wipe[1] * H):int(wipe[3] * H), int(wipe[0] * W):int(wipe[2] * W)] = 0
    if fade:
        n = a.shape[0]
        ramp = np.clip((n - np.arange(n)) / (n * fade), 0, 1)[:, None, None]
        alpha = alpha * ramp
    out = Image.fromarray(np.dstack([np.clip(rgb, 0, 255), alpha]).astype('uint8'), 'RGBA')
    return out.crop(out.getbbox())

os.makedirs('img/foes', exist_ok=True)
rows = []
for name, (path, opt) in FOES.items():
    im = Image.open(os.path.join(SRC, path)); ex = im.getexif()
    lic, artist = str(ex.get(33432)), str(ex.get(315))
    assert lic in ('CC BY-SA 4.0', 'CC0'), (path, lic)
    out = edit(im, **opt)
    ex2 = Image.Exif(); ex2[33432] = lic; ex2[315] = artist
    out.save(f'img/foes/{name}.webp', quality=86, method=6, exif=ex2)
    rows.append(f'| `{name}.webp` | `{path}` | {artist} | {lic} |')
    print(name, out.size, os.path.getsize(f'img/foes/{name}.webp') // 1024, 'KB', artist)
open('img/foes/CREDITS.md', 'w', encoding='utf-8').write('''# 적 그림 출처

[The Battle for Wesnoth](https://www.wesnoth.org/) 의 그림을 색을 바꾸고 가장자리를 다듬어 사용했습니다.
이 폴더의 수정본은 모두 [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) 입니다.
원본 저장소: https://github.com/wesnoth/wesnoth

| 파일 | 원본 | 작가 | 원본 라이선스 |
|---|---|---|---|
''' + '\n'.join(rows) + '\n')
