"""The small sounds of both maps, cut out of public-domain (CC0) recordings: python3 tools/audio/foley.py SOURCES [name ...]

SOURCES holds the recordings as wave files, named as in CUTS (THIRD_PARTY.md says where each comes from). Each sound is
one or more pieces laid over one another: (recording, from, to, gain in dB, starts at, pitch). A loop's end is folded
into its beginning, and the file carries LEAD more of it on both sides, so the padding an mp3 adds is never heard:
sound.js loops LEAD in, over the length FOLEY gives. Needs ffmpeg; writes assets/04_audio/foley/*.mp3."""
import array, math, os, subprocess, sys, tempfile, wave

RATE, LEAD = 44100, 0.25
# name: (pieces, high-pass Hz, low-pass Hz, loop?)
CUTS = {
    # the air: each a loop
    'birds': ([('field-bird-canopy.0', 0.3, 16.3, 0, 0, 1)], 900, 9000, True),
    'crickets': ([('field-night-crickets.0', 0.2, 19.2, 0, 0, 1)], 1500, 9000, True),
    'brook': ([('field-brook-bed.0', 0.2, 20.8, 0, 0, 1)], 260, 9000, True),
    'spout': ([('bsb-0913', 3, 27, 0, 0, 1)], 300, 11000, True),
    'hearth': ([('isolated-wood-flame.0', 0, 9.9, -2, 0, 1), ('isolated-hearth-wood.0', 0, 3.9, 14, 0.5, 1), ('isolated-hearth-wood.2', 0, 3.9, 14, 5.2, 1)], 110, 11000, True),
    'rain': ([('isolated-garden-shower.0', 0, 11.9, 0, 0, 1)], 250, 11000, True),
    'hum': ([('bsb-2119', 1, 7, 0, 0, 1)], 80, 2200, True),
    'ticks': ([('bsb-0082', 0.4, 5.9, 0, 0, 1)], 500, 9000, True),
    # far voices
    'gull0': ([('bsb-2573', 0.80, 1.40, 0, 0, 1)], 650, 7000, False),
    'gull1': ([('bsb-2573', 15.38, 16.05, 0, 0, 1)], 650, 7000, False),
    'gull2': ([('bsb-2573', 38.95, 39.65, 0, 0, 1)], 650, 7000, False),
    'chime0': ([('bsb-2687', 9.40, 12.00, 0, 0, 1)], 500, 12000, False),
    'chime1': ([('bsb-2687', 27.40, 29.40, 0, 0, 1)], 500, 12000, False),
    'chime2': ([('bsb-2687', 56.60, 58.25, 0, 0, 1)], 500, 12000, False),
    'wings': ([('field-wings.0', 0.05, 0.72, 0, 0, 0.8)], 250, 9000, False),
    'boom0': ([('bsb-1050', 7.18, 9.6, 0, 0, 1)], 40, 6000, False),
    'boom1': ([('bsb-1050', 14.66, 16.6, 0, 0, 1)], 40, 6000, False),
    'rocket': ([('bsb-0831', 12.24, 13.05, 0, 0, 1)], 1200, 9000, False),
    # touching things
    'bump0': ([('bsb-1045', 0.17, 0.42, 0, 0, 1)], 90, 4200, False),
    'bump1': ([('bsb-1045', 3.10, 3.40, 0, 0, 1)], 90, 4200, False),
    'land': ([('bsb-1825', 0.05, 0.40, 0, 0, 0.9)], 70, 3000, False),
    'glass': ([('fs-625655', 0.2, 7.0, 0, 0, 1)], 250, 12000, False),
    'dial': ([('isolated-physical-light-switch.0', 0, 0.034, 0, 0, 1), ('bsb-0312', 0.75, 1.25, -14, 0.03, 1)], 300, 7000, False),
    'switch': ([('physical-light-switch.0', 0, 0.09, 0, 0, 0.9)], 150, 9000, False),
    'lidOpen': ([('energy-cell-seating.0', 0, 0.24, 0, 0, 0.72), ('wooden-chest-open.0', 0.42, 0.80, -8, 0.10, 1.1)], 90, 6000, False),
    'lidShut': ([('energy-cell-seating.1', 0, 0.24, 0, 0, 0.66), ('wooden-chest-shut.0', 0, 0.21, -3, 0.01, 1.05)], 70, 6000, False),
    'sit': ([('jacket-movement-rustle.1', 0, 0.35, 0, 0, 0.85), ('slatted-crate-settle.0', 0, 0.34, -11, 0.16, 0.85)], 80, 6500, False),
    'stand': ([('slatted-crate-settle.1', 0, 0.33, -12, 0, 0.95), ('jacket-movement-rustle.0', 0, 0.33, 0, 0.06, 0.95)], 80, 6500, False),
    'cloth': ([('jacket-movement-rustle.2', 0, 0.28, 0, 0, 1)], 200, 9000, False),
    'bookOpen': ([('book-cover-shut.1', 0, 0.29, -5, 0, 1.15), ('book-page-turn.0', 0, 0.41, 0, 0.14, 1)], 120, 10000, False),
    'bookShut': ([('book-cover-shut.0', 0, 0.31, 0, 0, 1)], 70, 8000, False),
    'page': ([('book-page-turn.0', 0, 0.41, 0, 0, 1.06)], 250, 11000, False),
    'pencil': ([('bsb-3236', 0.55, 2.0, 0, 0, 1)], 300, 11000, False),
    'stamp': ([('book-cover-shut.0', 0, 0.31, 0, 0, 0.78), ('isolated-paperboard-seat.0', 0, 0.10, -6, 0, 0.8)], 50, 5000, False),
    'key0': ([('bsb-2842', 0.17, 0.42, 0, 0, 1)], 150, 9000, False),
    'squeal': ([('fs-807417', 0.17, 0.50, 0, 0, 0.8), ('irrigation-valve-open.0', 0.02, 0.98, -9, 0.22, 1)], 200, 9000, False),
    'crank': ([('action-lever-cycle.0', 0, 0.40, 0, 0, 0.92), ('fs-807417', 1.68, 1.90, -10, 0.12, 0.7)], 120, 9000, False),
    'puff0': ([('fs-378359', 5.20, 5.76, 0, 0, 1)], 250, 9000, False),
    'puff1': ([('fs-378359', 7.40, 7.95, 0, 0, 1)], 250, 9000, False),
    'deflate': ([('fs-326756', 0.20, 2.12, 0, 0, 1)], 120, 9000, False),
    'boing': ([('bsb-1045', 5.93, 6.15, 0, 0, 1.25), ('bsb-1045', 5.93, 6.15, -7, 0.16, 1.4)], 120, 5000, False),
    'soap0': ([('bsb-1074', 1.50, 1.58, 0, 0, 1)], 300, 9000, False),
    'soap1': ([('bsb-1074', 15.52, 15.60, 0, 0, 1)], 300, 9000, False),
    'soap2': ([('bsb-1074', 28.87, 28.95, 0, 0, 1)], 300, 9000, False),
    'bubbles': ([('bsb-0150', 10.92, 13.65, 0, 0, 1)], 150, 9000, False),
    'ice': ([('bsb-2123', 0.02, 0.36, 0, 0, 1)], 500, 12000, False),
    'fruit': ([('watering-can-dip.1', 0, 0.36, 0, 0, 1)], 80, 7000, False),
    'blend': ([('fs-232915', 1.20, 2.30, 0, 0, 1), ('fs-232915', 3.95, 5.35, 0, 1.06, 1)], 90, 8000, False),
    'clink': ([('field-jar-contact.0', 0.09, 0.42, 0, 0, 1)], 400, 11000, False),
    'cork': ([('field-glass-lid.0', 0, 0.30, -4, 0, 1), ('field-jar-pop.0', 0.05, 0.2, 0, 0.12, 1)], 200, 9000, False),
    'pour': ([('field-milk-pour.0', 0.03, 1.2, 0, 0, 1)], 200, 9000, False),
    'fizz': ([('bsb-0230', 0.75, 3.6, 0, 0, 1)], 1200, 12000, False),
    'hiss': ([('bsb-0202', 13.0, 15.3, 0, 0, 1)], 900, 12000, False),
    'ding': ([('bsb-2531', 0.17, 2.0, 0, 0, 1)], 400, 11000, False),
    'bell': ([('bsb-0292', 0.04, 1.9, 0, 0, 1)], 400, 11000, False),
    'bowl': ([('bsb-2553', 0.04, 6.5, 0, 0, 1)], 120, 6000, False),
    'string0': ([('fs-833157', 88.68, 91.9, 0, 0, 1)], 60, 7000, False),    # D3, 146.8 Hz
    'string1': ([('fs-833157', 177.19, 179.9, 0, 0, 1)], 90, 9000, False),  # D4, 293.7 Hz
    'burp': ([('fs-398284', 0.01, 0.17, 0, 0, 0.7)], 90, 2600, False),
    'oar': ([('bsb-1514', 5.50, 6.85, 0, 0, 1), ('milestone-oar.0', 0.55, 1.35, -8, 0.05, 1)], 120, 8000, False),
    'creak': ([('barn-timber-creak.0', 0.05, 1.25, 0, 0, 1.1)], 150, 7000, False),
    'boat': ([('milestone-oar.1', 0.80, 1.60, 0, 0, 0.9), ('watering-can-dip.0', 0.1, 1.5, -3, 0.2, 1)], 70, 7000, False),
    'drip0': ([('water-drops-from-spout.0', 0, 0.24, 0, 0, 1)], 200, 9000, False),
    'drip1': ([('water-drops-from-spout.1', 0.05, 0.30, 0, 0, 1.12)], 200, 9000, False),
    'fish': ([('milestone-snapwater.0', 0.05, 1.0, 0, 0, 1.15)], 250, 9000, False),
    'cast': ([('bsb-1435', 0.15, 0.95, 0, 0, 1)], 500, 12000, False),
    'reel': ([('bsb-1437', 2.0, 3.0, 0, 0, 1)], 400, 11000, False),
    'camera': ([('demo-camera.0', 0, 0.40, 0, 0, 1)], 300, 11000, False),
}

def read(src, name):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', f'{src}/{name}.wav', '-ac', '1', '-ar', str(RATE), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    return array.array('f', raw)

def piece(x, a, b, pitch):
    x = x[int(a * RATE):int(b * RATE)]; n = int(len(x) / pitch)
    y = [0.0] * n
    for i in range(n):
        u = i * pitch; k = int(u); y[i] = x[k] + (x[min(k + 1, len(x) - 1)] - x[k]) * (u - k) if k < len(x) else 0.0
    return y

def build(src, name, out):
    pieces, hp, lp, loop = CUTS[name]
    laid = []
    for rec, a, b, db, at, pitch in pieces:
        y, g = piece(read(src, rec), a, b, pitch), 10 ** (db / 20)
        fin, fout = (0.35, 0.35) if loop and len(pieces) > 1 else (0.004, min(0.12, 0.3 * len(y) / RATE)) if not loop else (0, 0)
        ni, no = int(fin * RATE), int(fout * RATE)
        for i in range(ni): y[i] *= math.sin(math.pi / 2 * i / ni)
        for i in range(no): y[-1 - i] *= math.sin(math.pi / 2 * i / no)
        laid.append((int(at * RATE), [v * g for v in y]))
    mix = [0.0] * max(at + len(y) for at, y in laid)
    for at, y in laid:
        for i, v in enumerate(y): mix[at + i] += v
    if loop:
        f = int(min(1.2, len(mix) / RATE / 5) * RATE)   # the end folded into the beginning, at one power
        n = len(mix) - f
        for i in range(f): mix[i] = mix[i] * math.sin(math.pi / 2 * i / f) + mix[n + i] * math.cos(math.pi / 2 * i / f)
        mix = mix[:n]; p = int(LEAD * RATE); warm = int(0.5 * RATE)
        mix = [mix[(i - p - warm) % n] for i in range(n + 2 * p + warm)]   # LEAD either side, and half a second for the filters to settle
    else: warm = 0
    with tempfile.NamedTemporaryFile(suffix='.f32') as t:
        array.array('f', mix).tofile(t); t.flush()
        cut = f',atrim=start_sample={warm},asetpts=N/SR/TB' if warm else ''
        f = f'highpass=f={hp}:p=2,lowpass=f={lp}:p=2{cut}'
        chain = ['ffmpeg', '-v', 'info', '-f', 'f32le', '-ar', str(RATE), '-ac', '1', '-i', t.name, '-af']
        peak = float(subprocess.run(chain + [f + ',volumedetect', '-f', 'null', '-'], capture_output=True, text=True).stderr.split('max_volume: ')[1].split(' dB')[0])
        subprocess.run(chain[:2] + ['error', '-y'] + chain[3:] + [f + f',volume={-1.5 - peak}dB', '-c:a', 'libmp3lame', '-q:a', '5' if loop else '4', '-map_metadata', '-1', f'{out}/{name}.mp3'], check=True)
    return (len(mix) - warm) / RATE - (2 * LEAD if loop else 0)

if __name__ == '__main__':
    from concurrent.futures import ProcessPoolExecutor
    src, names = sys.argv[1], sys.argv[2:] or list(CUTS)
    out = os.path.join(os.path.dirname(__file__), '../../assets/04_audio/foley'); os.makedirs(out, exist_ok=True)
    with ProcessPoolExecutor(8) as ex:
        for n, L in zip(names, ex.map(build, [src] * len(names), names, [out] * len(names))): print(f"{n}: {L:.4f}{' loop' if CUTS[n][3] else ''}")
