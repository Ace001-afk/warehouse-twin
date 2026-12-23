"""Original soundtrack for the demo film, made with numpy only, on the film's 100 BPM grid.
The music runs like the belt: it stops when the belt is stopped and comes back, loudest, when it restarts.
Run with Blender's Python: python tools/film/score.py out.wav"""
import sys, wave, numpy as np
SR, BEAT, BAR, BARS = 48000, .6, 2.4, 32; N = int(SR * BAR * BARS); rng = np.random.default_rng(7)
STOP, BACK = 23.5 * BAR, 25.5 * BAR
mix = np.zeros((N, 2)); wet = np.zeros((N, 2))
hz = lambda m: 440 * 2 ** ((m - 69) / 12)
def put(t, s, gain=1., pan=0., send=0.):
    i = int(round(t * SR)); s = s[:max(0, N - i)] * gain; p = np.array([np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)]) * 1.414
    mix[i:i + len(s)] += s[:, None] * p; wet[i:i + len(s)] += s[:, None] * p * send
def env(n, a, d): t = np.arange(n) / SR; return np.minimum(1, t / a) * np.exp(-t / d)
def lowpass(x, f, q=2): X = np.fft.rfft(x); w = np.fft.rfftfreq(len(x), 1 / SR); return np.fft.irfft(X / np.sqrt(1 + (w / f) ** (2 * q)), len(x))
def highpass(x, f): X = np.fft.rfft(x); w = np.fft.rfftfreq(len(x), 1 / SR); return np.fft.irfft(X * (w / f) ** 2 / (1 + (w / f) ** 2), len(x))
def tone(m, dur, partials, a=.004, d=.3): n = int(dur * SR); t = np.arange(n) / SR; return sum(g * np.sin(2 * np.pi * hz(m) * k * t) * np.exp(-t * k * .8) for k, g in partials) * env(n, a, d)
def pad(ms, dur, bright):
    n = int((dur + .5) * SR); t = np.arange(n) / SR; o = np.zeros(n)
    for m in ms:
        for det in (-.06, .05, .11): o += sum(np.sin(2 * np.pi * hz(m + det) * k * t + rng.random() * 6.3) / k ** 1.35 for k in range(1, 7))
    return lowpass(o, bright) * np.clip(t / .35, 0, 1) * np.clip((dur + .5 - t) / .5, 0, 1)
def kick(): n = int(.32 * SR); t = np.arange(n) / SR; return np.sin(2 * np.pi * (47 * t + 5.2 * (1 - np.exp(-t * 26)))) * np.exp(-t * 11) * np.minimum(1, t / .002)
def hat(d): n = int(.09 * SR); return highpass(rng.standard_normal(n), 7500) * env(n, .001, d)
def clap(): n = int(.22 * SR); x = highpass(lowpass(rng.standard_normal(n), 4200), 900); t = np.arange(n) / SR; return x * (np.exp(-t * 26) + .6 * np.exp(-((t - .012) / .004) ** 2))
def click(): n = int(.05 * SR); return highpass(rng.standard_normal(n), 2500) * env(n, .0005, .004) + .7 * np.sin(2 * np.pi * 1650 * np.arange(n) / SR) * env(n, .001, .009)
CH = [[57, 60, 64, 67], [53, 57, 60, 64], [60, 64, 67, 71], [55, 59, 62, 67]]  # Am7 Fmaj7 Cmaj7 G
K, C = kick(), clap(); run = lambda t: t < STOP - .01 or t >= BACK - .01
PLUCK, BASS = [(1, 1), (2, .35), (3, .16), (5, .06)], [(1, 1), (2, .5), (3, .22)]
for b in range(BARS):
    ch, t0 = CH[b % 4], b * BAR; full, late = b >= 25, b >= 29
    lead = 2 if 12 <= b < 23 or full else 1
    for h in range(2):  # pads in half bars, so the music can stop inside a bar
        t = t0 + h * BAR / 2
        if run(t): put(t, pad(ch, BAR / 2 if h == 0 or b == 23 else BAR / 2, 700 + 90 * min(b, 14) + 900 * full), .020 + .010 * full, 0, .5)
    for s in range(16):
        t = t0 + s * BEAT / 4
        if not run(t) or b == 31 and s > 0: continue
        beat, sub = divmod(s, 4)
        if b >= 2 and s % 2 == 0 or full and not late: m = ch[(s * 3 // 2 + b) % 4] + 12 + 12 * ((s // 2) % 4 == 3); put(t, tone(m, .6, PLUCK, d=.17), (.085 if s % 4 == 0 else .062) * (.8 if s % 2 else 1), .45 * (-1) ** (s // 2), .35)
        if b >= 4 and not late and sub == 0: put(t, K, .50 if b < 25 else .60)
        if b >= 4 and not late and s in (0, 3, 6, 10, 12): put(t, tone(ch[0] - 24 if ch[0] > 56 else ch[0] - 12, .34, BASS, d=.20), .20)
        if b >= 6 and not late and sub == 2: put(t, hat(.024), .085, .2)
        if lead == 2 and not late and sub in (1, 3): put(t, hat(.010), .040, -.25)
        if b >= 9 and not late and beat in (1, 3) and sub == 0: put(t, C, .20 if b < 25 else .26, 0, .25)
        if full and b < 29 and s in (0, 6, 12): put(t, tone(ch[{0: 2, 6: 3, 12: 1}[s]] + 24, .9, [(1, 1), (2, .2)], .01, .35), .070, -.1, .6)
n = int(.55 * SR); t = np.arange(n) / SR; put(STOP, np.sin(2 * np.pi * np.cumsum(hz(45) * np.exp(-t * 5)) / SR) * np.exp(-t * 5), .32)  # the belt runs down
for k in range(3): put(STOP + 1.2 + k * BEAT, tone(76 if k % 2 == 0 else 72, .3, [(1, 1), (2, .15)], d=.09), .030)  # small warning notes, then silence
n = int(1.6 * SR); t = np.arange(n) / SR; hit = np.sin(2 * np.pi * (43 * t + 4 * (1 - np.exp(-t * 18)))) * np.exp(-t * 3.2) * np.minimum(1, t / .003); put(BACK, hit, .62); put(BACK, highpass(rng.standard_normal(n), 3000) * np.exp(-t * 5) * np.minimum(1, t / .002), .12, 0, .5)
for m in CH[1] + [77]: put(BACK, tone(m + 12, 1.6, PLUCK, d=.6), .085, 0, .5)
for m in [45, 57, 64, 69, 72, 76]: put(31 * BAR, tone(m, 2.4, PLUCK, d=.85), .10, 0, .6)
for at in (6 * BAR + .9, 6 * BAR + 2.4, 9 * BAR + 1.2, 19 * BAR + 1.2, 19 * BAR + 2.7, 21 * BAR + 1.2, STOP, BACK): put(at, click(), .16)  # mouse clicks on screen
# room: short noise reverb, cut off where the music stops
n = int(1.5 * SR); ir = np.stack([lowpass(rng.standard_normal(n), 5000) * np.exp(-np.arange(n) / SR * 4.6) for _ in 'LR'], 1); L = N + n; W = np.fft.irfft(np.fft.rfft(wet, L, axis=0) * np.fft.rfft(ir, L, axis=0), L, axis=0)[:N]; W *= .035
g = np.ones(N); a, z = int((STOP + .02) * SR), int((BACK - .02) * SR); r = int(.22 * SR); g[a:a + r] = np.linspace(1, .0, r); g[a + r:z] = 0; mix += W * g[:, None]
g = np.ones(N); a = int((STOP + 1.0) * SR); mix[-int(.5 * SR):] *= np.linspace(1, 0, int(.5 * SR))[:, None]; mix[:1200] *= np.linspace(0, 1, 1200)[:, None]

def kweight(x):  # ITU-R BS.1770 weighting, applied as the exact frequency response
    w = np.exp(-2j * np.pi * np.fft.rfftfreq(len(x), 1 / SR) / SR); H = (1.53512485958697 - 2.69169618940638 * w + 1.19839281085285 * w ** 2) / (1 - 1.69065929318241 * w + .73248077421585 * w ** 2) * (1 - 2 * w + w ** 2) / (1 - 1.99004745483398 * w + .99007225036621 * w ** 2)
    return np.fft.irfft(np.fft.rfft(x, axis=0) * H[:, None], len(x), axis=0)
def lufs(x):
    y = kweight(x) ** 2; s, h = int(.4 * SR), int(.1 * SR); c = np.vstack([np.zeros(2), np.cumsum(y, 0)]); p = ((c[s::h] - c[:-s:h][:len(c[s::h])]) / s).sum(1); L = -.691 + 10 * np.log10(p + 1e-12); p = p[L > -70]; L = L[L > -70]; return -.691 + 10 * np.log10(p[L > -.691 + 10 * np.log10(p.mean()) - 10].mean())
def limit(x, top):  # look-ahead gain reduction, smoothed over 8 ms
    pk = np.abs(x).max(1); w = 384; g = np.minimum(1, top / np.maximum(pk, 1e-9)); m = np.lib.stride_tricks.sliding_window_view(np.pad(g, (w, w), mode='edge'), 2 * w + 1).min(1) if len(g) < 1 else np.min([np.roll(g, k) for k in range(-w, w + 1, 48)], 0)
    c = np.cumsum(np.pad(m, (w // 2 + 1, w // 2), mode='edge')); return np.clip(x * ((c[w:] - c[:-w]) / w)[:len(x), None], -top, top)
def report(x):
    e = np.sqrt((x[:len(x) // 4800 * 4800].reshape(-1, 4800, 2) ** 2).mean((1, 2))); d = 20 * np.log10(e + 1e-9); up = np.fft.irfft(np.pad(np.fft.rfft(x, axis=0), ((0, len(x) * 3 // 2), (0, 0))), len(x) * 4, axis=0) * 4
    q = d < min(-30, np.percentile(d, 90) - 15); runs, s = [], None
    for i, v in enumerate(list(q) + [False]):
        if v and s is None: s = i
        if not v and s is not None:
            if i - s >= 4: runs.append((round(s / 10, 1), round(i / 10, 1)))
            s = None
    print(f'loudness {lufs(x):.1f} LUFS, true peak {20 * np.log10(np.abs(up).max()):.1f} dB, loudest 0.1 s at {d.argmax() / 10:.1f} s, silences {runs}')
if __name__ == '__main__':
    x = mix
    for _ in range(4): x = limit(x * 10 ** ((-14.2 - lufs(x)) / 20), .72)
    report(x); w = wave.open(sys.argv[1], 'wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((np.clip(x, -1, 1) * 32767).astype('<i2').tobytes()); w.close()
