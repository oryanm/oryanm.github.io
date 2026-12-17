"""List Objaverse 1.0 models that match a word, with their licenses. It reads about 600 MB of metadata and no meshes.

    python3 -I find_mesh.py <regex> <out.json>

Download a hit from https://huggingface.co/datasets/allenai/objaverse/resolve/main/glbs/<shard>/<uid>.glb
"""
import gzip, json, re, sys, urllib.request
from collections import Counter
from concurrent.futures import ThreadPoolExecutor

want = re.compile(sys.argv[1], re.I)

def shard(i):
    url = f'https://huggingface.co/datasets/allenai/objaverse/resolve/main/metadata/000-{i:03d}.json.gz'
    with urllib.request.urlopen(url, timeout=120) as r:
        models = json.loads(gzip.decompress(r.read()))
    return [dict(uid=uid, shard=f'000-{i:03d}', name=m.get('name'), license=m.get('license'), faces=m.get('faceCount'),
                 url=m.get('viewerUrl'), user=(m.get('user') or {}).get('username'))
            for uid, m in models.items()
            if want.search(' '.join([m.get('name') or '', *(t.get('name', '') for t in m.get('tags', []))]))]

with ThreadPoolExecutor(8) as pool:
    hits = [h for found in pool.map(shard, range(160)) for h in found]
with open(sys.argv[2], 'w') as f:
    json.dump(hits, f, indent=1)
print(len(hits), 'hits', dict(Counter(h['license'] for h in hits)))
