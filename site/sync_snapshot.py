#!/usr/bin/env python3
"""Copy the claude.ai dashboard's page files and datasets into data/dash/ for the public GitHub Pages copy.

Inputs are what a Claude session saves from the dashboard artifact:
  --datasets DIR  ArtifactData list of collection "datasets" (DIR/<id>.json)
  --files DIR     ArtifactData list of collection "files" (DIR/index.html.json, DIR/lee40.js.json, DIR/vol.js.json ...)
  --blobs DIR     each dataset's source asset saved as DIR/<asset id>.csv
Datasets whose asset is missing keep the CSV already in data/dash/.
Pass --files only with a folder saved in this same run: without it the page files already in data/dash/
are kept as they are (an old saved copy would put an old page back).
"""
import argparse, json, os, shutil, datetime, glob

ap = argparse.ArgumentParser()
ap.add_argument('--datasets', required=True)
ap.add_argument('--files', help='folder saved in this run; omit to keep data/dash page files')
ap.add_argument('--blobs', required=True)
ap.add_argument('--out', default=os.path.join(os.path.dirname(__file__), '..', 'data', 'dash'))
a = ap.parse_args()
os.makedirs(a.out, exist_ok=True)

def doc(p):
    d = json.load(open(p, encoding='utf-8'))
    return d.get('data', d) if isinstance(d.get('data'), dict) else d

man_p = os.path.join(a.out, 'manifest.json')
old = json.load(open(man_p, encoding='utf-8')) if os.path.exists(man_p) else {'datasets': {}}
man = {'built': datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"), 'files': [], 'datasets': {}}
changed = []
for p in sorted(glob.glob(os.path.join(a.datasets, '*.json'))):
    did = os.path.splitext(os.path.basename(p))[0]
    d = doc(p)
    src = (d.get('source') or {}).get('url', '')
    blob = src.rsplit('/', 1)[-1]
    fn = did + '.csv'
    cand = glob.glob(os.path.join(a.blobs, blob + '.*'))
    if cand:
        dst = os.path.join(a.out, fn)
        new = open(cand[0], 'rb').read()
        if not os.path.exists(dst) or open(dst, 'rb').read() != new:
            open(dst, 'wb').write(new); changed.append(fn)
    elif not os.path.exists(os.path.join(a.out, fn)):
        print('missing asset for', did, blob); continue
    man['datasets'][did] = {'file': fn, 'title': d.get('title'), 'description': d.get('description'), 'updated': (d.get('updated') or {}).get('at'), 'link': d.get('link'), 'asset': blob}
# every page file the dashboard stores (index.html, lee40.js, vol.js, ...); names are flat
if not a.files:
    man['files'] = list(old.get('files') or [])
for p in sorted(glob.glob(os.path.join(a.files, '*.json'))) if a.files else []:
    name = os.path.basename(p)[:-5]
    if not (name == 'index.html' or name.endswith('.js')) or '/' in name or name.startswith('.'):
        continue
    txt = doc(p)['text']
    dst = os.path.join(a.out, name)
    if not os.path.exists(dst) or open(dst, encoding='utf-8').read() != txt:
        open(dst, 'w', encoding='utf-8').write(txt); changed.append(name)
    man['files'].append(name)
if not changed and {k: v.get('asset') for k, v in old.get('datasets', {}).items()} == {k: v['asset'] for k, v in man['datasets'].items()}:
    print('no change'); raise SystemExit(0)
json.dump(man, open(man_p, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print('changed:', ', '.join(changed) or 'manifest only')
