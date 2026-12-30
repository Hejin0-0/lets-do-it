"""Builds the resort's models (kit.py and the files beside it) and keeps each in a folder of its own arrays:
  Blender -b --factory-startup -P tools/resort/build.py -- OUT [names or @file...]
pack.py then puts them together into public/props/resort.bin and src/pool/resort-shapes.js (npm run assets:resort)."""
import sys, os, time, importlib
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit
A = sys.argv[sys.argv.index('--') + 1:]; out, names = A[0], A[1:]; os.makedirs(out, exist_ok=True)
MODELS = {}
for f in ('plants', 'stones', 'furniture', 'buildings', 'toys', 'water', 'coast', 'mural', 'finds', 'house', 'hats'):
    if os.path.exists(os.path.join(os.path.dirname(os.path.abspath(__file__)), f + '.py')): MODELS.update({k: (f, v) for k, v in importlib.import_module(f).MODELS.items()})
for k, (f, make) in MODELS.items():
    if names and k not in names and '@' + f not in names: continue
    t = time.time(); m = make(); o = {}
    if isinstance(m, tuple): m, o = m
    d = kit.finish(m, **{'buried': f != 'plants', **o}); kit.save(os.path.join(out, k + '.npz'), d); lo, hi = d['P'].min(0), d['P'].max(0)
    print(f"MODEL {k}: {len(d['P'])} vertices, {len(d['I'])} triangles, {lo.round(3)}..{hi.round(3)}, {time.time() - t:.1f}s", flush=True)
