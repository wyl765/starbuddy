"""Render the original StarBuddy sound bank with Python's standard library."""
import math
import random
import struct
import wave
from pathlib import Path

out = Path(__file__).resolve().parents[1] / "assets" / "sounds"
out.mkdir(parents=True, exist_ok=True)
rate = 32000
rng = random.Random(42)
mix = []
soft = [(1, 1), (2, .24), (3, .09)]
wood = [(1, 1), (2, .16), (4.01, .26), (6.2, .07)]
glass = [(1, 1), (1.006, .38), (2.71, .18), (4.1, .09)]
brass = [(1, 1), (2, .48), (3, .3), (4, .15), (5, .07)]


def note(at, duration, hz, end, gain, partials=soft, decay=3, attack=.008):
    start, size = round(rate * at), round(rate * duration)
    mix.extend([0.] * (start + size - len(mix)))
    phase = noise = 0
    for i in range(size):
        t, x = i / rate, i / size
        phase += math.tau / rate * (end + (hz - end) * (1 - x)**3)
        env = min(1, t / attack) * min(1, (size - i - 1) / (rate * .035))
        if partials:
            sample = sum(a * math.sin(k * phase) * math.exp(-x * decay * math.sqrt(k))
                         for k, a in partials)
        else:
            noise = .78 * noise + .22 * rng.uniform(-1, 1)
            sample = noise * math.exp(-x * decay)
        mix[start + i] += gain * env * sample


def save(name):
    # Short room reflections; leave headroom for overlapping cues.
    for delay, level in [(911, .09), (1583, .055)]:
        for i in range(delay, len(mix)):
            mix[i] += level * mix[i - delay]
    peak = .24 if name == "timerTick" else .42 if name in ("tab", "tap") else .60
    gain = peak / math.tanh(max(map(abs, mix)))
    pcm = [round(32767 * gain * math.tanh(v) * min(1, i / 300))
           for i, v in enumerate(reversed(mix))]
    with wave.open(str(out / f"{name}.wav"), "wb") as f:
        f.setparams((1, 2, rate, 0, "NONE", ""))
        f.writeframes(struct.pack(f"<{len(pcm)}h", *reversed(pcm)))
    mix.clear()


scale = [262, 294, 330, 392, 440, 523, 587, 659, 784, 880]
for i, root in enumerate(scale[:-2]):
    note(0, .31, root * 1.04, root, .77, wood, 5, .003)
    note(.092, .39, scale[i+2], scale[i+2], .54, wood, 5, .004)
    save(f"combo{i+1}")

for name, bubbles in {
    "tap": [(0, .105, 290, 550)],
    "tab": [(0, .10, 260, 410), (.065, .13, 390, 660)],
    "undo": [(0, .18, 430, 145)],
    "chirp": [(0, .13, 430, 830), (.125, .24, 760, 530)],
    "purr": [(i*.078, .14, 180+i*20, 350-i*22) for i in range(5)],
    "cheer": [(0, .15, 330, 523), (.11, .14, 500, 660), (.22, .26, 510, 784)],
}.items():
    for event in bubbles:
        note(*event, .42 if name in ("tap", "tab") else .54, decay=1.8)
    save(name)

note(0, .11, 340, 110, .81, wood, 4, .002)
note(.038, .075, 0, 0, 1.6, [], 4, .001)
note(.048, .09, 860, 630, .38, wood, 5, .002)
save("stamp")
note(0, .57, 310, 988, .33, decay=1.4, attack=.075)
for i, hz in enumerate([784, 988, 1175]):
    note(.24+i*.15, .39, hz, hz, .23, glass, 5)
save("flight")
note(0, .42, 1047, 1047, .41, glass, 5, .002)
note(.075, .54, 784, 784, .36, glass, 5, .003)
note(.145, .18, 520, 392, .31)
save("jar")
for at in [0, .09]:
    note(at, .15, 245, 88, .65, decay=4, attack=.003)
    note(at, .17, 0, 0, 1.2, [], 4, .002)
for at, hz, length in [(.13, 392, .14), (.25, 523, .13), (.37, 659, .14),
                       (.55, 784, .36), (.55, 523, .35)]:
    note(at, length, hz*.96, hz, .35, brass, .95, .018)
    note(at, length, hz/2, hz/2, .18, wood)
save("victory")

for name, tones in {
    "timerStart": [523, 659, 784],
    "timerSoft": [494, 392],
    "timerTick": [660],
    "timerEnd": [523, 659, 784, 1047, 988, 1047],
}.items():
    for i, hz in enumerate(tones):
        note(i * .115, .1 if name == "timerTick" else .34, hz, hz,
             .22 if name == "timerTick" else .56, glass, 5, .005)
    save(name)
