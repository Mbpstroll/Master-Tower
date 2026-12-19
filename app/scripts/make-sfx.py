# Gera os efeitos sonoros PROVISÓRIOS em public/sfx/ (sintetizados, sem arquivo de fora).
# Pra trocar por um som de verdade, é só pôr o arquivo novo em public/sfx/ com o mesmo nome
# (ou mudar o `file` em src/features/sfx/catalog.ts). Rodar: python3 scripts/make-sfx.py
import os
import wave
import numpy as np

SR = 22050
OUT = os.path.join(os.path.dirname(__file__), '..', 'public', 'sfx')
rng = np.random.default_rng(7)


def t(sec):
    return np.arange(int(SR * sec)) / SR


def env(n, attack=0.002, decay=0.05):
    x = np.arange(n) / SR
    return np.minimum(1, x / attack) * np.exp(-x / decay)


def tone(freq, sec, decay=0.1, attack=0.002, kind='sine'):
    x = t(sec)
    f = np.broadcast_to(np.asarray(freq, float), x.shape)
    ph = 2 * np.pi * np.cumsum(f) / SR
    w = np.sin(ph) if kind == 'sine' else np.sign(np.sin(ph)) * 0.5 + np.sin(ph) * 0.5
    return w * env(len(x), attack, decay)


def noise(sec, decay=0.02, cut=0.3):
    n = rng.standard_normal(int(SR * sec))
    # passa-baixa simples: cut perto de 0 = mais grave
    out = np.empty_like(n)
    acc = 0.0
    for i, v in enumerate(n):
        acc += cut * (v - acc)
        out[i] = acc
    return out * env(len(n), 0.0005, decay)


def knock(freqs, sec=0.12, decay=0.03, nz=0.6):
    s = sum(tone(f, sec, decay * (1 - i * 0.2)) / (i + 1) for i, f in enumerate(freqs))
    return s + noise(sec, decay * 0.4, 0.5) * nz


def mix(sec, *parts):
    out = np.zeros(int(SR * sec))
    for at, sig in parts:
        i = int(at * SR)
        sig = sig[: len(out) - i]
        out[i:i + len(sig)] += sig
    return out


def save(name, sig, peak=0.85):
    sig = sig / (np.max(np.abs(sig)) or 1) * peak
    fade = min(len(sig), int(SR * 0.01))
    sig[-fade:] *= np.linspace(1, 0, fade)
    with wave.open(os.path.join(OUT, name + '.wav'), 'wb') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes((sig * 32767).astype('<i2').tobytes())


def clatter(sec, hits, last_boost=1.0):
    parts = []
    for k in range(hits):
        at = (k / hits) ** 1.6 * (sec - 0.12)
        f = rng.uniform(1800, 3600)
        amp = rng.uniform(0.4, 1.0) * (last_boost if k == hits - 1 else 1)
        parts.append((at, knock([f, f * 1.7, f * 2.6], 0.12, 0.02) * amp))
    return mix(sec, *parts)


os.makedirs(OUT, exist_ok=True)

# Interface
save('ui-click', knock([1800, 3100], 0.04, 0.008, 0.3), 0.6)
save('ui-tool', tone(np.linspace(900, 1250, int(SR * 0.07)), 0.07, 0.03), 0.6)
save('ui-open', mix(0.18, (0, tone(520, 0.1, 0.04)), (0.06, tone(780, 0.12, 0.05)), (0, noise(0.15, 0.05, 0.08) * 0.4)), 0.6)
save('ui-close', mix(0.18, (0, tone(780, 0.1, 0.04)), (0.06, tone(520, 0.12, 0.05)), (0, noise(0.15, 0.05, 0.08) * 0.4)), 0.6)
save('ui-error', mix(0.25, (0, tone(180, 0.09, 0.05, kind='square')), (0.12, tone(150, 0.12, 0.06, kind='square'))), 0.55)

# Dados: uma batida por impacto (3 versões sorteadas; o tom de cada tipo de dado vem do DICE_PITCH no catálogo)
for k, (f, d) in enumerate([(2300, 0.022), (2700, 0.018), (2000, 0.026)], 1):
    save(f'dice-hit-{k}', mix(0.14, (0, knock([f, f * 1.63, f * 2.41], 0.13, d, 0.5)), (0, tone(f * 0.28, 0.06, 0.012) * 0.6)), 0.8)
save('dice-result', knock([2600, 4200], 0.06, 0.012, 0.4), 0.6)

# Mesa
save('token-pick', mix(0.1, (0, tone(np.linspace(300, 520, int(SR * 0.08)), 0.08, 0.04)), (0, noise(0.06, 0.02, 0.1) * 0.5)), 0.5)
save('token-drop', mix(0.16, (0, tone(np.linspace(220, 140, int(SR * 0.15)), 0.15, 0.05)), (0, noise(0.08, 0.015, 0.25))))
creak_t = t(0.55)
creak_f = 260 + 70 * np.sin(2 * np.pi * 3 * creak_t) + rng.standard_normal(len(creak_t)).cumsum() * 0.4
creak = tone(creak_f, 0.55, 0.4, 0.05, 'square') * (0.6 + 0.4 * (np.sin(2 * np.pi * 37 * creak_t) > 0))
save('door-open', mix(0.6, (0, creak * 0.5), (0, noise(0.1, 0.03, 0.2) * 0.5)), 0.6)
save('door-close', mix(0.3, (0, tone(90, 0.28, 0.09)), (0, noise(0.12, 0.03, 0.15)), (0.005, knock([700, 1400], 0.08, 0.015) * 0.5)))
save('door-locked', mix(0.32, *[(k * 0.085, knock([1200, 2700, 4100], 0.12, 0.03, 0.4) * (1 - k * 0.15)) for k in range(3)]), 0.7)
save('ping', mix(0.65, (0, tone(1320, 0.6, 0.18)), (0, tone(1980, 0.6, 0.1) * 0.5), (0, tone(2640, 0.3, 0.05) * 0.2)), 0.6)

# Avisos
drum = lambda: mix(0.3, (0, tone(np.linspace(110, 55, int(SR * 0.3)), 0.3, 0.12)), (0, noise(0.1, 0.02, 0.1) * 0.4))
chord = sum(tone(f, 0.5, 0.25, 0.03, 'square') for f in (196, 247, 294)) * 0.4
save('combat-start', mix(0.9, (0, drum()), (0.18, drum()), (0.36, chord)), 0.75)
save('combat-turn', mix(0.45, (0, tone(660, 0.25, 0.1)), (0.12, tone(990, 0.33, 0.14))), 0.6)
save('combat-end', mix(0.7, (0, tone(990, 0.3, 0.1)), (0.13, tone(784, 0.3, 0.1)), (0.26, tone(660, 0.44, 0.18))), 0.6)
save('chat-msg', mix(0.12, (0, tone(np.linspace(900, 1150, int(SR * 0.1)), 0.1, 0.035))), 0.5)

print('ok:', sorted(os.listdir(OUT)))
