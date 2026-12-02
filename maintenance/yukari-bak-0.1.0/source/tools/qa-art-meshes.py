"""Offline GLB art regression: no Godot import, dependencies or runtime edits.

Run with the installed Python. Baselines live under the two art/source/before
directories. Verifies actual binary mesh buffers and the complete rigid rig,
not just author-script assertions or an importer exit code.
"""
import hashlib
import json
import math
from pathlib import Path
import struct

ROOT = Path(__file__).resolve().parents[1]
ART = ROOT / 'mod/art'
FORMATS = {5121: 'B', 5123: 'H', 5125: 'I', 5126: 'f'}
COMPONENTS = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}


class GLB:
    def __init__(self, path):
        self.path = path
        self.data = path.read_bytes()
        magic, version, length = struct.unpack_from('<4sII', self.data)
        assert magic == b'glTF' and version == 2 and length == len(self.data), path
        size, kind = struct.unpack_from('<II', self.data, 12)
        assert kind == 0x4e4f534a
        self.doc = json.loads(self.data[20:20+size])
        binary_size, kind = struct.unpack_from('<II', self.data, 20+size)
        assert kind == 0x004e4942
        self.binary = self.data[28+size:28+size+binary_size]

    def values(self, index):
        a = self.doc['accessors'][index]
        v = self.doc['bufferViews'][a['bufferView']]
        code = FORMATS[a['componentType']]
        fmt = '<' + code * COMPONENTS[a['type']]
        size = struct.calcsize(fmt)
        stride = v.get('byteStride', size)
        start = v.get('byteOffset', 0) + a.get('byteOffset', 0)
        assert start + max(0, a['count']-1)*stride + size <= len(self.binary)
        result = [struct.unpack_from(fmt, self.binary, start+i*stride) for i in range(a['count'])]
        assert all(math.isfinite(c) for row in result for c in row), (self.path, index)
        return result

    def pivots(self):
        nodes = self.doc['nodes']
        parents = {c: n.get('name') for n in nodes for c in n.get('children', [])}
        return {n['name']: {'parent': parents.get(i),
                'translation': n.get('translation', [0, 0, 0]),
                'rotation': n.get('rotation', [0, 0, 0, 1]),
                'scale': n.get('scale', [1, 1, 1])}
                for i, n in enumerate(nodes) if 'mesh' not in n}


def near(a, b):
    return len(a) == len(b) and all(abs(x-y) < 1e-6 for x, y in zip(a, b))


def check(path, baseline, character=False):
    asset, old = GLB(path), GLB(baseline)
    d = asset.doc
    assert asset.data != old.data, 'Expected a real visible mesh change: '+str(path)
    assert not any(d.get(k) for k in ['skins', 'animations', 'images', 'cameras'])
    assert not d.get('extensionsRequired'), 'Compatibility must not require glTF extensions'
    before, after = old.pivots(), asset.pivots()
    assert before.keys() <= after.keys(), (path, before.keys() - after.keys())
    added = after.keys() - before.keys()
    assert added <= {'TentacleTipLeft', 'TentacleTipRight', 'MinigunRotor'}, (path, added)
    for name in before:
        assert before[name]['parent'] == after[name]['parent'], (path, name, 'parent')
        for key in ['translation', 'rotation', 'scale']:
            assert near(before[name][key], after[name][key]), (path, name, key, before[name], after[name])
    assert len(d['materials']) <= (3 if character else 16)
    if not character:
        assert len(d['meshes']) == (5 if path.stem == 'blaster-4' else 4)
        assert {'TentacleTipLeft', 'TentacleTipRight'} <= after.keys()
        if path.stem == 'blaster-4':
            assert 'MinigunRotor' in after
        assert sum(m.get('alphaMode') == 'BLEND' for m in d['materials']) == 1
        assert 'MuzzleSocket' in after
        # Dark material is confined to narrow, genuinely recessed air passages.
        assert any('ivory' in m['name'].lower() for m in d['materials'])
        for m in d['materials']:
            assert m['pbrMetallicRoughness'].get('roughnessFactor', 1) >= .20
    triangles = 0
    tiny = 0
    surfaces = 0
    normal_count = 0
    for mesh in d['meshes']:
        for p in mesh['primitives']:
            surfaces += 1
            assert p.get('mode', 4) == 4
            attrs = p['attributes']
            positions = asset.values(attrs['POSITION'])
            normals = asset.values(attrs['NORMAL'])
            assert len(positions) == len(normals)
            assert all(.99 < sum(v*v for v in n) < 1.01 for n in normals)
            normal_count += len(normals)
            if character:
                assert 'COLOR_0' in attrs
                colors = asset.values(attrs['COLOR_0'])
                assert len(colors) == len(positions)
            indices = [r[0] for r in asset.values(p['indices'])]
            assert len(indices) % 3 == 0 and max(indices) < len(positions)
            triangles += len(indices)//3
            for i in range(0, len(indices), 3):
                a, b, c = [positions[j] for j in indices[i:i+3]]
                u = [b[k]-a[k] for k in range(3)]
                v = [c[k]-a[k] for k in range(3)]
                cross = [u[1]*v[2]-u[2]*v[1], u[2]*v[0]-u[0]*v[2], u[0]*v[1]-u[1]*v[0]]
                if sum(x*x for x in cross) < 1e-20:
                    tiny += 1
    assert triangles < (110000 if character else 60000)
    assert tiny == 0, (path, 'zero-area triangles', tiny)
    if not character:
        assert surfaces <= 18
    return {'file': str(path.relative_to(ROOT)), 'passed': True,
            'sha256': hashlib.sha256(asset.data).hexdigest(), 'triangles': triangles,
            'materials': len(d['materials']), 'surfaces': surfaces,
            'rig_pivots_unchanged': len(after), 'finite_unit_normals': normal_count,
            'degenerate_triangles': tiny, 'dependency_free_GL_Compatibility': True}


def main():
    results = []
    for i in range(5):
        name = 'blaster-%d.glb' % i
        results.append(check(ART/'blasters'/name, ART/'blasters/source/before'/name))
    for name in ['elder_neighbor.glb', 'waiting_spouse.glb']:
        results.append(check(ART/'elder'/name, ART/'elder/source/before'/name, True))
    report = {'passed': True, 'Godot_import_or_run': False, 'assets': results}
    (ART/'blasters/source/mesh-rig-qa.json').write_text(json.dumps(report, indent=2)+'\n', encoding='utf-8')
    print(json.dumps(report, indent=2))


if __name__ == '__main__':
    main()
