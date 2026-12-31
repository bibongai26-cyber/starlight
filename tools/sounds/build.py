# 효과음 만들기: CC0 녹음(npm game-sound-effects 의 Kenney 등)과 직접 합성한 소리를 겹쳐 sound/*.mp3 로
#   npm pack game-sound-effects@0.2.6 을 풀고
#   python3 -I tools/sounds/build.py <package 폴더>/public/sounds [이름 ...]
# numpy 와 ffmpeg 가 필요하다. 게임 실행에는 필요 없다
import os, subprocess, sys
import numpy as np

SR = 44100
SRC = sys.argv[1]
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../sound')
rng = np.random.default_rng(7)
used = set()

# ---------- 도구 ----------
def rec(name, rate=1.0, gain=1.0, cut=None):
    """녹음 파일. rate<1 이면 낮고 느리게"""
    used.add(name)
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', f'{SRC}/{name}.mp3', '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    x = np.frombuffer(raw, np.float32).astype(float)
    loud = np.where(np.abs(x) > np.abs(x).max() * (.3 if name.startswith('casino') else .1))[0] # 앞의 조용한 부분은 버려 화면과 맞춘다
    x = x[max(0, loud[0] - int(.004 * SR)):]
    if rate != 1: x = np.interp(np.arange(0, len(x) - 1, rate), np.arange(len(x)), x)
    if cut: x = x[:int(cut * SR)] * fade(int(min(len(x), cut * SR)), .25)
    return gain * x / np.abs(x).max()
def fade(n, part): # 끝부분을 부드럽게
    e = np.ones(n); k = max(1, int(n * part)); e[-k:] = np.linspace(1, 0, k) ** 1.5; return e
def T(d): return np.arange(int(d * SR)) / SR
def mix(*parts):
    """(시작 초, 소리) 여러 개를 겹친다"""
    n = max(int(t * SR) + len(x) for t, x in parts); out = np.zeros(n)
    for t, x in parts: i = int(t * SR); out[i:i + len(x)] += x
    return out
def filt(x, lo=None, hi=None, soft=.35):
    S = np.fft.rfft(x, len(x) * 2); f = np.fft.rfftfreq(len(x) * 2, 1 / SR) + 1e-6; g = np.ones_like(f)
    if lo: g *= 1 / (1 + (lo / f) ** (2 / soft))
    if hi: g *= 1 / (1 + (f / hi) ** (2 / soft))
    return np.fft.irfft(S * g)[:len(x)]
def noise(d): return rng.standard_normal(int(d * SR))
def swish(d, path, width=.5, shape=None):
    """바람 가르는 소리: 잡음의 높이가 path(0~1에서 Hz)로 움직인다"""
    n = int(d * SR); w = 1024; h = 256; x = noise(d + .1); out = np.zeros(len(x) + w); win = np.hanning(w); f = np.fft.rfftfreq(w, 1 / SR) + 1
    pts = np.array(path, float); u = np.linspace(0, 1, len(pts))
    for i in range(0, len(x) - w, h):
        c = np.exp(np.interp(i / n, u, np.log(pts)))
        out[i:i + w] += np.fft.irfft(np.fft.rfft(x[i:i + w] * win) * np.exp(-.5 * (np.log(f / c) / width) ** 2)) * win
    out = out[:n]; p = np.linspace(0, 1, n)
    out *= (np.sin(np.pi * p ** .8) ** 1.5 if shape is None else shape(p))
    return out / np.abs(out).max()
def bell(f, d=1.6, bright=1.0):
    t = T(d); x = sum(a * np.sin(2 * np.pi * f * r * t) * np.exp(-t * k / d) for r, a, k in ((1, 1, 4), (2, .55, 5.5), (2.76, .35 * bright, 8), (5.4, .22 * bright, 12), (8.9, .1 * bright, 18)))
    return x * np.minimum(1, t / .002)
def harp(f, d=1.4):
    n = int(d * SR); p = int(SR / f); buf = filt(rng.uniform(-1, 1, p * 4), hi=3800)[:p]; out = np.empty(n); damp = .5
    for i in range(0, n, p):
        m = min(p, n - i); out[i:i + m] = buf[:m]; buf = .996 * (damp * buf + (1 - damp) * np.roll(buf, 1))
    t = T(d)[:n]; out = out * np.exp(-t * 2.2 / d); return out / np.abs(out).max() * fade(n, .3)
def horn(f, d, attack=.05, bright=1.0, swell=False):
    """나팔: 셀수록 배음이 많아진다"""
    t = T(d); e = np.minimum(1, t / attack) * np.minimum(1, (d - t) / min(.25, d * .3)); e *= (.45 + .55 * t / d) if swell else (.75 + .25 * np.exp(-t * 5))
    x = np.zeros_like(t)
    for det in (-.0025, 0, .003):
        ph = 2 * np.pi * f * (1 + det) * t + .02 * f / 100 * np.sin(2 * np.pi * 5.2 * t) * np.minimum(1, t / .4)
        for k in range(1, 15):
            if f * k > 9000: break
            x += np.sin(k * ph + det * 900 * k) * (e ** (1 + k * .28)) * np.exp(-((k - 2.2) / (4.2 * bright)) ** 2)
    return x / np.abs(x).max()
def pad(f, d, vowel=(700, 1150, 2700)):
    """합창 같은 긴 소리"""
    t = T(d); x = np.zeros_like(t)
    for det in (-.006, -.002, .003, .007):
        ph = 2 * np.pi * f * (1 + det) * t + 1.5 * np.sin(2 * np.pi * (4.5 + det * 60) * t) * .15 + det * 1000
        x += sum(np.sin(k * ph) / k for k in range(1, int(min(28, 6000 / f)) + 1))
    y = sum(filt(filt(x, lo=v * .8), hi=v * 1.2) * g for v, g in zip(vowel, (1, .7, .3))) + .25 * filt(x, hi=500)
    p = np.linspace(0, 1, len(y)); y *= np.sin(np.pi * np.minimum(1, p * 1.15) ** .7) ** .9 if d > .8 else np.sin(np.pi * p)
    return y / np.abs(y).max()
def drum(f=70, d=.9, snap=.35):
    t = T(d); ph = 2 * np.pi * (f * t + f * 1.4 * .035 * (1 - np.exp(-t / .035))); x = np.sin(ph) * np.exp(-t * 5.2 / d) + .4 * np.sin(1.51 * ph) * np.exp(-t * 9 / d)
    return x + snap * filt(noise(d), lo=200, hi=2600) * np.exp(-t / .018) * .5
def thump(f=48, d=.5): t = T(d); return np.sin(2 * np.pi * (f * t + f * .05 * (1 - np.exp(-t / .03)) * 2)) * np.exp(-t * 7 / d) * np.minimum(1, t / .003)
def crackle(d, rate=60, hi=6000, decay=True):
    n = int(d * SR); x = np.zeros(n)
    for i in np.flatnonzero(rng.random(n) < rate / SR):
        k = min(n - i, int(rng.uniform(.002, .012) * SR)); x[i:i + k] += rng.standard_normal(k) * np.exp(-np.arange(k) / (k / 4)) * rng.uniform(.2, 1) ** 2
    x = filt(x, lo=700, hi=hi); return x / np.abs(x).max() * (np.exp(-np.linspace(0, 3.2, n)) if decay else 1)
def zap(d, f=110):
    """지지직: 끊기는 톱니파와 잡음"""
    n = int(d * SR); t = T(d); gate = np.repeat(rng.random(n // 330 + 1) ** 1.4, 330)[:n]; pitch = np.repeat(rng.uniform(.8, 1.25, n // 1300 + 1), 1300)[:n]
    saw = 2 * ((np.cumsum(f * pitch) / SR) % 1) - 1; x = (filt(saw, lo=900) * 1.6 + filt(noise(d), lo=2500) * .5) * gate; return x / np.abs(x).max() * np.exp(-np.linspace(0, 3, n))
def room(x, d=1.2, wet=.3, hi=5000, pre=.012):
    """울림 (좌우가 다른 스테레오로)"""
    n = int(d * SR); t = T(d); out = []
    for _ in range(2):
        ir = filt(noise(d), lo=120, hi=hi) * np.exp(-t * 6.5 / d); ir = np.concatenate([np.zeros(int(pre * SR)), ir / np.sqrt((ir ** 2).sum())]); L = len(x) + len(ir)
        y = np.fft.irfft(np.fft.rfft(x, L) * np.fft.rfft(ir, L), L)[:L]; out.append(np.pad(x, (0, L - len(x))) * (1 - wet * .4) + y * wet)
    return np.stack(out)
NOTE = {n: i for i, n in enumerate(['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'])}
def hz(s): return 440 * 2 ** ((NOTE[s[:-1]] + 12 * (int(s[-1]) + 1) - 69) / 12)
def seq(fn, notes, step, **kw): return mix(*[(i * step, fn(hz(n), **kw) * (.8 + .2 * i / len(notes))) for i, n in enumerate(notes)])
def chord(fn, notes, *a, **kw): return sum(fn(hz(n), *a, **kw) for n in notes) / len(notes) ** .7
def rev(x): return x[::-1]
def norm(x): return x / np.abs(x).max()

KK, IM, IF, SF, RP, OG, FS = 'casino-audio/', 'impact-sounds/impact', 'interface-sounds/', 'sci-fi-sounds/', 'rpg-audio/', 'opengameart/', 'freesound/'
S = {}
def snd(loud=-15, stereo=False): # loud: 가장 큰 순간의 세기(dB)
    def add(f): S[f.__name__.strip('_').replace('_', '-')] = (f, loud); return f
    return add

# ---------- 단추와 카드 ----------
@snd(-23)
def tap(): return mix((0, rec(IF + 'click_002')), (0, .4 * thump(180, .06)))
@snd(-21)
def pick(): return rec(KK + 'card-slide-4', 1.1)
@snd(-23)
def unpick(): return rec(KK + 'card-slide-7', .95)
@snd(-19)
def page(): return rec(RP + 'bookFlip2')
@snd(-20)
def shut(): return rec(RP + 'bookClose')
@snd(-20)
def nope(): return mix((0, .8 * harp(hz('D#3'), .35)), (.09, harp(hz('D3'), .5)), (0, .5 * rec(IM + 'Wood_medium_000')))
@snd(-18)
def throw_1(): return mix((0, .8 * rec(KK + 'card-shove-1')), (.02, .9 * swish(.32, (500, 2600, 900))))
@snd(-18)
def throw_2(): return mix((0, .8 * rec(KK + 'card-shove-3')), (.02, .9 * swish(.3, (700, 3200, 1200))))
@snd(-18)
def throw_3(): return mix((0, .8 * rec(KK + 'card-slide-6')), (.02, .9 * swish(.34, (400, 2200, 800))))
@snd(-20)
def deal_1(): return rec(KK + 'card-place-1')
@snd(-20)
def deal_2(): return rec(KK + 'card-place-2')
@snd(-20)
def deal_3(): return rec(KK + 'card-slide-1')
@snd(-20)
def deal_4(): return rec(KK + 'card-slide-3')
@snd(-17)
def reveal(): return room(mix((0, .8 * rec(KK + 'card-place-3')), (.03, .5 * bell(hz('A5'), .7)), (.09, .5 * bell(hz('D6'), .9))), .8, .3)
@snd(-19)
def shuffle(): return rec(KK + 'card-shuffle', 1.35, cut=1.5)
@snd(-17)
def offer(): return room(mix((0, .7 * rec(KK + 'card-place-4')), (.06, .8 * harp(hz('E4'), .8)), (.15, .9 * harp(hz('A4'), 1))), .8, .3)

# ---------- 알림 ----------
@snd(-16)
def myturn(): return room(mix((0, bell(hz('D5'), 1.1, .6)), (.13, bell(hz('A5'), 1.4, .6)), (0, .5 * harp(hz('D4'), 1))), 1.1, .35)
@snd(-19)
def turn(): return room(mix((0, .8 * harp(hz('D4'), .9)), (.09, harp(hz('A4'), 1.1)), (0, .35 * drum(82, .4, .1))), 1, .35)
@snd(-15)
def help(): return room(mix(*[(i * .34 + j * .15, bell(hz(n), .7, .5)) for i in range(2) for j, n in enumerate(('A5', 'E5'))]), .7, .25)
@snd(-18)
def join(): return room(mix((0, .6 * rec(IM + 'Wood_medium_002')), (.02, harp(hz('D4'), 1)), (.1, harp(hz('F#4'), 1)), (.2, harp(hz('A4'), 1.2))), 1, .35)
@snd(-18)
def gone(): return room(mix((0, harp(hz('A4'), 1)), (.14, harp(hz('F4'), 1)), (.28, harp(hz('D4'), 1.3))), 1, .35)
@snd(-13)
def start(): return room(mix((0, drum(65, 1.1)), (.0, .55 * chord(horn, ('D3', 'A3'), .42)), (.42, .5 * chord(horn, ('D3', 'A3'), .16)), (.6, .8 * chord(horn, ('D3', 'A3', 'D4', 'F4'), 1.5, bright=1.2)), (.6, drum(55, 1.4)), (.6, .25 * rec(IM + 'Bell_heavy_001', .8)), (.42, .7 * drum(75, .5))), 1.8, .4)

# ---------- 속성별 공격 ----------
@snd(-17)
def cast_fire(): return mix((0, swish(.42, (300, 900, 2400), .7, lambda p: p ** 1.3 * fade(len(p), .2))), (.05, .5 * crackle(.4, 140, decay=False)))
@snd(-17)
def cast_water(): return mix((0, .9 * swish(.42, (1800, 700, 1500), .45, lambda p: p ** 1.1 * fade(len(p), .2))), (.06, .6 * rec(OG + 'bubbles-2', 1.2, cut=.35)))
@snd(-17)
def cast_wind(): return mix((0, swish(.4, (700, 3400, 1300, 4200), .3, lambda p: p * fade(len(p), .15))), (.1, .5 * swish(.3, (2400, 900, 2800), .25)))
@snd(-17)
def cast_earth(): return mix((0, filt(noise(.45), hi=160) / 4 * np.linspace(.2, 1, int(.45 * SR))), (.03, .5 * rec(IM + 'Mining_002', .8, cut=.3)), (.2, .4 * rec(IM + 'Mining_000', .9, cut=.25)))
@snd(-18)
def cast_electric(): return mix((0, .9 * rev(zap(.42, 140))), (0, .4 * swish(.42, (900, 5200), .3, lambda p: p ** 2)))
@snd(-11)
def hit_fire_1(): return room(mix((0, rec(SF + 'explosionCrunch_002')), (0, .9 * rec(SF + 'lowFrequency_explosion_001')), (.02, .6 * crackle(1.1, 120)), (0, .6 * swish(.8, (2600, 500, 200), .8, lambda p: np.exp(-p * 4)))), 1, .22)
@snd(-11)
def hit_fire_2(): return room(mix((0, rec(SF + 'explosionCrunch_000', 1.1)), (0, .9 * thump(52, .6)), (.02, .7 * crackle(1.2, 150)), (0, .7 * swish(.9, (1800, 420, 180), .8, lambda p: np.exp(-p * 3.6)))), 1, .22)
@snd(-12)
def hit_water_1(): return room(mix((0, rec(OG + 'splash-3', 1.15, cut=1.5)), (0, .9 * thump(60, .4)), (0, .8 * rec(OG + 'splash-2'))), 1, .22)
@snd(-12)
def hit_water_2(): return room(mix((0, .9 * rec(OG + 'splash-5')), (0, .9 * thump(66, .4)), (.05, .8 * rec(OG + 'splash-3', 1.35, cut=1.1)), (.3, .4 * rec(OG + 'bubbles-3'))), 1, .22)
@snd(-12)
def hit_wind_1(): return room(mix((0, rec(RP + 'knifeSlice')), (.08, .9 * rec(RP + 'knifeSlice2')), (0, .9 * swish(.9, (900, 3600, 700, 1900, 500), .35, lambda p: np.exp(-p * 2.6))), (.02, .7 * thump(80, .3)), (.16, .6 * swish(.35, (4000, 1200), .3))), 1.1, .3)
@snd(-12)
def hit_wind_2(): return room(mix((0, rec(RP + 'knifeSlice2', 1.1)), (.1, .8 * rec(RP + 'knifeSlice', .9)), (0, .9 * swish(1, (600, 2800, 900, 2400, 400), .35, lambda p: np.exp(-p * 2.4))), (0, .7 * thump(74, .3)), (.2, .6 * swish(.3, (4600, 1500), .3))), 1.1, .3)
@snd(-11)
def hit_earth_1(): return room(mix((0, rec(OG + 'ground_slam-1', .8)), (0, thump(42, .8)), (.03, .8 * rec(IM + 'Mining_001', .75)), (.12, .5 * rec(IM + 'Mining_003', .85)), (.24, .4 * rec(IM + 'Mining_004', .9)), (0, .5 * rec(SF + 'explosionCrunch_003', .9, cut=1))), 1, .2)
@snd(-11)
def hit_earth_2(): return room(mix((0, rec(OG + 'ground_slam-4', .8)), (0, thump(45, .8)), (.04, .8 * rec(IM + 'Mining_004', .7)), (.15, .5 * rec(IM + 'Mining_000', .8)), (.27, .4 * rec(IM + 'Mining_002', .9)), (0, .5 * rec(SF + 'explosionCrunch_000', .85, cut=.9))), 1, .2)
@snd(-12)
def hit_electric_1(): return room(mix((0, .9 * zap(.55, 95)), (0, .9 * rec(OG + 'thunder-1', 1.5, cut=1.6)), (0, .8 * thump(58, .4)), (.13, .6 * zap(.3, 160)), (0, .7 * filt(noise(.05), lo=1500) / 3)), 1.2, .25)
@snd(-12)
def hit_electric_2(): return room(mix((0, .9 * zap(.5, 120)), (.05, .9 * rec(OG + 'thunder-1', 1.8, cut=1.3)), (0, .8 * thump(62, .4)), (.18, .6 * zap(.35, 80)), (0, .7 * filt(noise(.05), lo=1800) / 3)), 1.2, .25)
@snd(-11)
def heavy(): return room(mix((0, rec(SF + 'lowFrequency_explosion_000')), (0, drum(48, 1.3)), (.0, .4 * rec(IM + 'Bell_heavy_003', .6))), 1.5, .3)
@snd(-17)
def strong(): return room(seq(bell, ('D5', 'F#5', 'A5', 'D6'), .055, d=.8, bright=.7), .9, .3)
@snd(-18)
def weak(): return mix((0, .9 * rec(IM + 'Soft_heavy_001')), (.03, .6 * harp(hz('D3'), .4)), (.14, .6 * harp(hz('C3'), .5)))
@snd(-16)
def blast(): return room(mix((0, .8 * rev(rec(SF + 'explosionCrunch_001', 1.6))), (0, .8 * swish(.8, (200, 700, 3000), .6, lambda p: p ** 2))), .8, .2)

# ---------- 추가 효과와 직업 ----------
@snd(-16)
def heal(): return room(mix((0, seq(harp, ('D4', 'E4', 'F#4', 'A4', 'B4', 'D5', 'E5', 'F#5', 'A5'), .055, d=1.2)), (0, .35 * chord(pad, ('D4', 'A4'), 1.3))), 1.4, .4)
@snd(-17)
def supply(): return mix((0, rec(KK + 'cards-pack-open-1')), (.1, .8 * rec(KK + 'card-fan-1', 1.2)))
@snd(-13)
def weaken(): # 무기가 부러지고 힘이 빠진다
    return room(mix((0, rec(IM + 'Metal_heavy_002', 1.1)), (.02, .8 * rec(IM + 'Wood_heavy_001', .9)), (0, .5 * thump(70, .3)), (.1, .55 * seq(horn, ('A3', 'F#3', 'D#3', 'C3'), .11, d=.2, bright=.8)), (.14, .35 * swish(.7, (2600, 900, 250), .4)), (.5, .4 * rec(IM + 'Metal_light_002', .8))), 1.2, .35)
@snd(-13)
def combo(): return room(mix((0, rec(RP + 'drawKnife1')), (.13, .9 * rec(RP + 'drawKnife2', 1.1)), (.24, rec(IM + 'Metal_medium_001', 1.2)), (.22, .8 * rec(RP + 'knifeSlice', 1.2)), (.0, .5 * swish(.3, (800, 4000, 1000)))), 1, .3)
@snd(-13)
def taunt(): return room(mix((0, chord(horn, ('A2', 'E3'), .22, bright=1.3)), (.24, chord(horn, ('D3', 'A3'), .8, bright=1.4)), (0, .5 * drum(70, .5)), (.24, .6 * drum(60, .7))), 1.4, .35)
@snd(-15)
def star(): return room(mix((0, seq(bell, ('A5', 'D6', 'E6', 'A6', 'F#6', 'D7', 'A6', 'E7'), .07, d=1.5, bright=.4)), (0, .4 * chord(pad, ('D4', 'A4', 'E5'), 2)), (0, .25 * swish(1.2, (1500, 8000), .5))), 2, .45)
@snd(-15)
def rainbow(): return room(mix((0, seq(harp, ('D4', 'F#4', 'A4', 'D5', 'F#5', 'A5', 'D6'), .06, d=1.4)), (.12, .7 * seq(bell, ('D5', 'E5', 'F#5', 'A5', 'B5', 'D6', 'F#6'), .07, d=1.3, bright=.4)), (0, .4 * chord(pad, ('D4', 'F#4', 'A4'), 1.6)), (0, .3 * swish(1, (700, 6000), .5))), 1.6, .4)
@snd(-15)
def boomerang(): # 빙글빙글 도는 소리가 멀어졌다 가까워지고, 착 잡는다
    n = T(.62); spin = swish(.62, (900, 2200, 1100), .4, lambda p: .45 + .55 * np.abs(2 * p - 1)) * (.25 + .75 * np.maximum(0, np.sin(2 * np.pi * 11 * n)) ** 1.5)
    return room(mix((0, spin), (.6, .9 * rec(KK + 'card-place-2')), (.6, .6 * rec(IM + 'Wood_medium_001', 1.2)), (.62, .4 * seq(bell, ('A5', 'D6'), .07, d=.6, bright=.4))), .8, .25)
@snd(-11)
def wall(): return room(mix((0, rec(IM + 'Plate_heavy_001', .8)), (.05, .9 * rec(IM + 'Metal_heavy_002', .8)), (.1, .8 * rec(IM + 'Plate_heavy_003', .7)), (0, drum(50, 1)), (.04, .5 * rec(SF + 'forceField_000', 1.1)), (.06, .6 * chord(horn, ('D3', 'A3', 'D4'), .7, bright=1.3))), 1.5, .35)
@snd(-15)
def mage(): return room(mix((0, .7 * swish(.8, (400, 2400, 900, 5000), .3)), (.1, .7 * seq(bell, ('E5', 'G#5', 'B5', 'D#6'), .09, d=1, bright=.5))), 1.3, .4)
@snd(-14)
def hex(): return room(mix((0, .8 * chord(pad, ('D3', 'G#3', 'B3'), 1.3)), (.05, .6 * seq(bell, ('G#5', 'D5', 'B4', 'F4'), .11, d=1, bright=1.4)), (0, .4 * swish(1, (3000, 500, 2200), .35))), 1.5, .4)
@snd(-16)
def brew(): return room(mix((0, .9 * rec(OG + 'bubbles-2')), (.2, .8 * rec(OG + 'bubbles-3')), (.36, .8 * rec(OG + 'bubbles-2', 1.3)), (.1, .5 * rec(IF + 'glass_001')), (.62, .7 * rec(IF + 'glass_004'))), .8, .25)
@snd(-15)
def gamble(): return mix((0, rec(KK + 'dice-shake-2', 1.1, cut=.75)), (.75, rec(KK + 'dice-throw-1')))
@snd(-18)
def scout(): return room(mix((0, .8 * rec(RP + 'bookFlip1', 1.2)), (.2, .5 * seq(harp, ('A4', 'B4', 'E5'), .12, d=1))), 1, .35)
@snd(-17)
def give(): return room(mix((0, rec(KK + 'card-slide-5')), (.05, .8 * swish(.45, (600, 2400, 900))), (.42, .7 * bell(hz('E5'), .8, .4)), (.4, .6 * rec(KK + 'card-place-2'))), .8, .25)
@snd(-19)
def step(): return mix((0, rec('impact-sounds/footstep_grass_000')), (.2, .8 * rec('impact-sounds/footstep_grass_002')), (.4, .6 * rec('impact-sounds/footstep_grass_003')))

# ---------- 적의 목소리: 나타날 때와 반격할 때 ----------
def shake(x, f=28, depth=.5): return x * (1 - depth * (.5 + .5 * np.sin(2 * np.pi * f * np.arange(len(x)) / SR)))
def growl(rate, name='roar-5'): return rec(OG + name, rate)
@snd(-14)
def slime(): return room(mix((0, rec(OG + 'squish-2', .7)), (.16, .8 * rec(OG + 'bubbles-3', .8)), (.3, .8 * rec(OG + 'bubbles-2', .7)), (0, .4 * thump(90, .3))), .6, .2)
@snd(-14)
def imp(): return room(mix((0, .7 * shake(growl(1.9, 'roar-4'), 17)), (.22, .7 * shake(growl(2.2, 'roar-4'), 17)), (0, .5 * crackle(.8, 160)), (0, .5 * swish(.6, (500, 2000, 700)))), .7, .25)
@snd(-14)
def goblin(): return room(mix((0, growl(1.5, 'roar-4')), (.28, .8 * growl(1.7, 'roar-4')), (0, .4 * rec(IM + 'Wood_heavy_001'))), .7, .25)
@snd(-14)
def skeleton(): return room(mix(*[(i * .085, (.5 + .5 * (i % 2)) * rec(IM + f'Wood_light_00{i % 5}', 1.3 - .07 * i)) for i in range(7)], (.1, .5 * zap(.5, 130)), (.2, .35 * growl(1.3))), .8, .3)
@snd(-11)
def lizard(): return room(mix((0, growl(1.05)), (.02, .5 * swish(.9, (5200, 3800, 6000), .4)), (.0, .6 * rec(OG + 'splash-5', .8)), (0, .5 * rec(IM + 'Metal_heavy_000', .9))), 1.2, .3)
@snd(-10)
def dragon(): return room(mix((0, growl(.62)), (.05, .7 * growl(.8, 'roar-4')), (.12, .6 * swish(1.1, (300, 900, 500), .7)), (.1, .5 * crackle(1.2, 120)), (0, .7 * thump(45, .8))), 1.5, .3)
@snd(-12)
def knight(): return room(mix((0, rec(RP + 'drawKnife1', .7)), (.05, .7 * rec(IM + 'Plate_heavy_002', .7)), (.1, .8 * chord(horn, ('D2', 'G#2'), .9, swell=True)), (.0, .5 * swish(1.1, (400, 1300, 600), .25))), 1.6, .4)
@snd(-10)
def orc(): return room(mix((0, growl(.75)), (.06, .8 * growl(.7, 'roar-4')), (0, .8 * thump(44, .7)), (.0, .5 * rec(OG + 'ground_slam-4', .7))), 1.2, .28)
@snd(-12)
def lich(): return room(mix((0, .9 * chord(pad, ('D3', 'G#3', 'C#4'), 1.3, vowel=(400, 1900, 2500))), (.1, .7 * zap(.8, 90)), (0, .4 * swish(1.2, (900, 2600, 1200), .2)), (0, .3 * rec(IM + 'Bell_heavy_004', .6))), 1.8, .45)
@snd(-12)
def vampire(): return room(mix((0, .8 * chord(pad, ('D3', 'F3', 'G#3'), 1.2, vowel=(500, 1000, 2500))), (0, .5 * swish(.7, (900, 2600, 700), .3)), *[(.05 + i * .11, (.9 - .1 * i) * shake(horn(300 * (1 - .05 * i), .1, .01, 1.5), 45, .4)) for i in range(5)], *[(.1 + i * .07, .3 * rec(RP + 'cloth2', 1.5 + .1 * i, cut=.1)) for i in range(6)]), 1.6, .42)
@snd(-10)
def leviathan(): return room(mix((0, growl(.55)), (.05, .6 * chord(horn, ('D2', 'F2', 'A2'), 1.3, swell=True)), (.0, .8 * rec(OG + 'splash-3', .8, cut=1.6)), (.35, .5 * rec(OG + 'splash-5', .8)), (0, .7 * thump(44, .8))), 1.8, .36)
@snd(-10)
def archdemon(): return room(mix((0, growl(.5)), (.04, .8 * growl(.58, 'roar-4')), (0, .7 * chord(horn, ('D2', 'G#2'), 1.1, bright=1.5)), (0, drum(44, 1)), (.1, .5 * crackle(1, 130))), 1.7, .34)
@snd(-9)
def boss(): return room(mix((0, growl(.45)), (.1, .8 * growl(.4, 'roar-4')), (0, drum(40, 1.6)), (.05, .6 * chord(horn, ('D2', 'A2', 'D#3'), 1.5, swell=True)), (.1, .4 * rec(OG + 'thunder-1', .8, cut=2.2))), 2.2, .35)

# ---------- 등장, 반격, 막기 ----------
@snd(-14)
def land(): return mix((0, rec(OG + 'ground_slam-3', .9)), (0, .7 * thump(66, .3)), (.02, .4 * rec('impact-sounds/footstep_grass_001', .7)))
@snd(-11)
def stomp(): return room(mix((0, rec(OG + 'ground_slam-1', .7)), (0, drum(46, .9)), (.42, rec(OG + 'ground_slam-4', .65)), (.42, drum(42, 1.1)), (.42, .4 * chord(horn, ('D2', 'A2'), .9, bright=1.2))), 1.3, .28)
@snd(-9)
def boss_in(): return room(mix((0, .5 * chord(pad, ('D2', 'A2', 'D#3'), 3.2, vowel=(350, 800, 2400))), (0, .7 * drum(40, 1.2)), (.8, .8 * drum(40, 1.2)), (1.6, drum(38, 1.8)), (1.6, .9 * growl(.42)), (1.62, .7 * growl(.38, 'roar-4')), (1.6, .8 * rec(OG + 'thunder-1', .8, cut=2.4)), (1.6, .7 * chord(horn, ('D2', 'A2', 'D3', 'D#3'), 1.6, bright=1.3))), 2.4, .35)
@snd(-13)
def warn(): return room(mix((0, .8 * chord(horn, ('D2', 'D#2'), .7, swell=True, bright=1.2)), (0, .8 * drum(55, .7)), (.18, .8 * drum(55, .7))), 1.2, .3)
@snd(-14)
def lunge(): return mix((0, swish(.4, (250, 1600, 500), .7)), (.05, .4 * thump(70, .3)))
@snd(-11)
def block_1(): return room(mix((0, rec(IM + 'Metal_heavy_001', .85)), (0, .8 * rec(IM + 'Plate_heavy_000', .85)), (0, .9 * thump(58, .5)), (.02, .4 * rec(IM + 'Metal_light_002'))), 1.2, .3)
@snd(-11)
def block_2(): return room(mix((0, rec(IM + 'Metal_heavy_004', .8)), (0, .8 * rec(IM + 'Plate_heavy_003', .9)), (0, .9 * thump(54, .5)), (.02, .4 * rec(IM + 'Metal_light_000'))), 1.2, .3)
@snd(-17)
def dizzy(): return mix((0, seq(harp, ('A4', 'G4', 'F4', 'E4'), .11, d=.5)), (.44, rec(OG + 'spring-2', .8)))

# ---------- 물리침 ----------
@snd(-12)
def defeat(): return room(mix((0, .8 * rec(SF + 'explosionCrunch_001', 1.3)), (0, .8 * swish(.9, (2500, 300), .6, lambda p: np.exp(-p * 3))), (.05, .6 * rec(IM + 'Glass_heavy_002')), (.12, .7 * chord(horn, ('D4', 'F#4', 'A4'), .5)), (0, .8 * drum(60, .7))), 1.3, .3)
@snd(-10)
def defeat_big(): return room(mix((0, rec(SF + 'explosionCrunch_003')), (0, .9 * rec(SF + 'lowFrequency_explosion_000')), (.05, .6 * growl(.55)), (.1, .6 * rec(IM + 'Glass_heavy_000', .8)), (.45, .7 * chord(horn, ('D3', 'A3', 'D4', 'F#4'), .9, bright=1.2)), (.45, .8 * drum(55, 1))), 1.6, .32)
@snd(-9)
def defeat_boss(): return room(mix((0, .9 * rec(SF + 'explosionCrunch_000')), (.35, .9 * rec(SF + 'explosionCrunch_002', .9)), (.65, .9 * rec(SF + 'explosionCrunch_001', .8)), (.0, .8 * growl(.38)), (1.1, rec(SF + 'lowFrequency_explosion_000', .8)), (1.1, rec(SF + 'explosionCrunch_003', .75)), (1.1, .7 * rec(IM + 'Glass_heavy_000', .7)), (1.1, .6 * rec(OG + 'thunder-1', .8, cut=2.4)), (1.1, drum(38, 1.8))), 2.2, .35)
@snd(-12)
def recruit(): return room(mix((0, .8 * rec(IM + 'Wood_heavy_003', .7)), (0, .8 * drum(62, .5)), (.1, seq(harp, ('D4', 'F#4', 'A4', 'D5', 'F#5'), .07, d=1.3)), (.45, .7 * chord(horn, ('D4', 'F#4', 'A4'), .9)), (.45, .8 * chord(bell, ('D6', 'A6'), 1.6, .5))), 1.6, .38)

# ---------- 위기, 부활, 끝 ----------
@snd(-11)
def crash(): return room(mix((0, rec(IM + 'Glass_heavy_000', .75)), (0, .8 * rec(IM + 'Plate_heavy_002', .6)), (0, .8 * rec(SF + 'explosionCrunch_003', .9, cut=1.1)), (0, drum(46, 1)), (.18, .5 * rec(IM + 'Metal_light_001', .8)), (.34, .4 * rec(IM + 'Metal_light_003', .7))), 1.4, .3)
@snd(-13)
def fallen(): return room(mix((0, .7 * swish(.7, (1600, 200), .5)), (.45, .8 * rec(IM + 'Soft_heavy_002', .7)), (.45, thump(50, .6)), (.5, .5 * rec(RP + 'cloth1', .8)), (.55, .7 * seq(harp, ('F4', 'D4', 'A3', 'F3'), .2, d=1.3)), (.6, .5 * rec(IM + 'Bell_heavy_000', .55))), 1.8, .4)
@snd(-17)
def shelter(): return room(mix((0, .8 * crackle(3.2, 26, decay=False) * fade(int(3.2 * SR), .4)), (0, .5 * swish(1.2, (180, 600, 260), .8)), (.2, seq(harp, ('D4', 'A4', 'F#4', 'B4', 'A4', 'D5'), .28, d=1.8)), (.2, .4 * chord(pad, ('D3', 'A3', 'F#4'), 3))), 1.8, .4)
@snd(-16)
def choose(): return room(mix((0, .7 * rec(IM + 'Wood_medium_001')), (.02, bell(hz('A4'), .9, .5)), (.09, bell(hz('E5'), 1, .5))), .9, .3)
@snd(-14)
def crisis(): return room(mix((0, .9 * chord(horn, ('G#2', 'D3', 'F3'), 1.4, swell=True)), (0, drum(44, 1.2)), (0, .5 * rec(IM + 'Bell_heavy_000', .55))), 1.8, .38)
@snd(-15)
def heart(): return mix((0, filt(drum(48, .3, .1), hi=300)), (.24, .75 * filt(drum(44, .35, .08), hi=300)), (.9, np.zeros(2000)))
@snd(-12)
def revive(): return room(mix((0, .8 * swish(1, (200, 700, 2200), .7)), (.05, .6 * crackle(1.6, 130)), (.2, seq(harp, ('D4', 'A4', 'D5', 'F#5', 'A5', 'D6'), .08, d=1.5)), (.3, .6 * chord(pad, ('D4', 'F#4', 'A4', 'D5'), 2)), (.7, .6 * chord(horn, ('D4', 'A4', 'D5'), 1.1))), 2, .42)
@snd(-10)
def win():
    H = lambda n, d, b=1.2: chord(horn, n, d, bright=b)
    return room(mix((0, drum(65, 1)), (0, .8 * H(('D4', 'F#4', 'A4'), .18)), (.2, .8 * H(('D4', 'F#4', 'A4'), .18)), (.4, .8 * H(('D4', 'F#4', 'A4'), .18)), (.6, .9 * H(('F#4', 'A4', 'D5'), .55)), (.6, drum(60, .9)),
        (1.18, .85 * H(('E4', 'G4', 'C5'), .36)), (1.56, .85 * H(('F#4', 'A4', 'D5'), .2)), (1.78, .8 * H(('G4', 'B4', 'E5'), .2)), (2.0, H(('A4', 'D5', 'F#5', 'D3'), 2.2, 1.3)), (2.0, drum(55, 1.4)), (2.22, .7 * drum(65, .6)), (2.44, .8 * drum(55, 1.2)),
        (2.0, .6 * rec(IM + 'Bell_heavy_002', .7)), (2.0, .5 * seq(harp, ('D4', 'F#4', 'A4', 'D5', 'F#5', 'A5', 'D6', 'F#6'), .06, d=1.6)), (2.1, .5 * chord(bell, ('D6', 'F#6', 'A6'), 2.2, .5)), (2.0, .4 * chord(pad, ('D4', 'A4', 'F#5'), 2.4))), 2.4, .4)
@snd(-12)
def lose():
    H = lambda n, d: chord(horn, n, d, bright=.8)
    return room(mix((0, drum(48, 1.4)), (0, .7 * rec(IM + 'Bell_heavy_000', .5)), (0, .8 * H(('D3', 'F3', 'A3'), .8)), (.9, .8 * H(('C3', 'E3', 'G3'), .8)), (1.8, .8 * H(('A#2', 'D3', 'F3'), .9)), (2.8, .9 * H(('D2', 'A2', 'D3'), 1.8)), (2.8, drum(40, 1.8)), (2.8, .6 * rec(IM + 'Bell_heavy_000', .45))), 2.4, .42)
@snd(-15)
def firework_1(): return room(mix((0, .35 * swish(.5, (900, 3600), .05, lambda p: p * fade(len(p), .1))), (.5, rec(SF + 'lowFrequency_explosion_001', 1.3)), (.5, .6 * rec(SF + 'explosionCrunch_002', 1.4)), (.56, .8 * crackle(1.1, 260, 9000))), 1.4, .35)
@snd(-15)
def firework_2(): return room(mix((0, .35 * swish(.42, (1200, 4300), .05, lambda p: p * fade(len(p), .1))), (.42, rec(SF + 'lowFrequency_explosion_001', 1.6)), (.42, .6 * rec(SF + 'explosionCrunch_000', 1.6)), (.5, .9 * crackle(1.3, 180, 10000))), 1.4, .35)

# ---------- 합체 공격 ----------
@snd(-13)
def team(): return room(mix(*[(i * .09, (.35 + .65 * i / 9) * drum(80, .3, .6)) for i in range(9)], (.85, drum(55, 1.2)), (.85, .8 * chord(horn, ('D3', 'A3', 'D4'), .8, bright=1.3))), 1.3, .3)
@snd(-15)
def ready(): return room(mix((0, rec(IM + 'Plate_medium_001')), (.02, .7 * drum(90, .3))), .7, .25)
@snd(-12)
def count_1(): return room(mix((0, drum(62, 1)), (0, .5 * chord(horn, ('D3', 'A3'), .3))), 1, .3)
@snd(-11)
def count_2(): return room(mix((0, drum(66, 1)), (0, .55 * chord(horn, ('F3', 'C4'), .3))), 1, .3)
@snd(-10)
def count_3(): return room(mix((0, drum(70, 1.1)), (0, .6 * chord(horn, ('A3', 'E4', 'A4'), .4, bright=1.3)), (.1, .6 * swish(.7, (300, 1200, 4000), .6, lambda p: p ** 2))), 1, .3)
@snd(-8)
def strike(): return room(mix((0, rec(SF + 'explosionCrunch_003', .9)), (0, rec(SF + 'lowFrequency_explosion_000')), (0, .7 * rec(OG + 'thunder-1', 1.2, cut=2)), (.0, .6 * rec(OG + 'splash-3', 1, cut=1.4)), (.03, .6 * crackle(1.4, 140)), (0, drum(42, 1.6)), (0, .6 * chord(horn, ('D3', 'A3', 'D4', 'F#4'), 1.1, bright=1.4)), (0, .5 * rec(IM + 'Bell_heavy_003', .7))), 1.8, .3)

# ---------- 장난꾸러기 ----------
@snd(-14)
def witch(): return room(mix(*[(i * .13, (1 - .08 * i) * shake(horn(560 * (1 + .12 * np.sin(i * 2.1)) * (1 - .03 * i), .11, .01, 1.6), 60, .4)) for i in range(7)], (0, .5 * chord(pad, ('D4', 'G#4'), 1.2))), 1.4, .4)
@snd(-14)
def clown(): return mix((0, rec(OG + 'spring-1')), (.42, .8 * horn(330, .16, .01, 1.8)), (.62, .8 * horn(247, .3, .01, 1.8)), (.62, .4 * rec(FS + 'tambourine-1')))
@snd(-14)
def thief(): return room(mix((0, seq(harp, ('D3', 'A3', 'F3', 'A3'), .15, d=.35)), (.6, harp(hz('G#3'), .4)), (.75, harp(hz('A3'), .5)), (.62, .5 * shake(growl(2.4, 'roar-4'), 15))), .8, .28)
@snd(-13)
def steal(): return room(mix((0, .9 * swish(.35, (600, 3200, 1000))), (.06, .8 * rec(RP + 'cloth2')), (.14, .7 * rec(KK + 'card-shove-1')), *[(.3 + i * .11, .55 * shake(growl(2.3 + .15 * (i % 2), 'roar-4'), 15)[:int(.12 * SR)] * fade(int(.12 * SR), .5)) for i in range(4)]), .8, .28)
# ---------- 저장 ----------
def save(name, x, loud):
    x = np.atleast_2d(x).astype(float); x = np.stack([filt(c, lo=28) for c in x]) # 스피커에서 안 들리는 아주 낮은 소리는 뺀다
    # 노트북과 휴대폰 스피커는 150Hz 아래를 거의 못 낸다. 낮은 소리에서 배음을 만들어 작은 스피커에서도 북과 폭발이 들리게
    low = np.stack([filt(c, hi=140) for c in x]); top = np.abs(low).max()
    if top > .05 * np.abs(x).max(): x = x + .55 * np.stack([filt(filt(np.tanh(c / top * 5) * top, lo=170), hi=750) for c in low])
    n = x.shape[1]; k = int(.05 * SR); e = np.sqrt(np.convolve((x ** 2).mean(0), np.ones(k) / k, 'same')).max()
    x *= 10 ** (loud / 20) / e
    x = np.where(np.abs(x) > .6, np.sign(x) * (.6 + .3 * np.tanh((np.abs(x) - .6) / .3)), x) # 넘치지 않게 눌러 준다
    m = np.abs(x).max(0); end = np.flatnonzero(m > 10 ** (-52 / 20)); x = x[:, :end[-1] + 1]
    x *= np.minimum(1, np.arange(x.shape[1])[::-1] / (.02 * SR))
    f = os.path.join(OUT, name + '.mp3')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', str(len(x)), '-i', '-', '-c:a', 'libmp3lame', '-b:a', '64k' if len(x) == 1 else '80k', '-map_metadata', '-1', f], input=x.T.astype(np.float32).tobytes(), check=True)
    return x.shape[1] / SR, os.path.getsize(f)

os.makedirs(OUT, exist_ok=True)
only = sys.argv[2:]; total = 0
for name, (fn, loud) in S.items():
    if only and name not in only: continue
    d, size = save(name, fn(), loud); total += size
    print(f'{name:18s} {d:5.2f}s {size / 1024:6.1f}KB')
print(len(S), '개', round(total / 1024), 'KB')
print('쓴 녹음:', ' '.join(sorted(used)))
