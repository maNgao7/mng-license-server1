"""Precompute narrow neighbours for the bounded balloon spring/contact solver."""
from pathlib import Path
import json
import numpy as np
from scipy.spatial import cKDTree

art = Path(__file__).resolve().parents[1] / 'mod/art'
layout = np.frombuffer((art / 'bunch-layout.bin').read_bytes(), dtype='<f4').reshape(-1, 4)
points, radii = layout[:, :3] * .56, layout[:, 3] * .56
pairs = cKDTree(points).query_pairs(float(radii.max() * 2 + .16), output_type='ndarray')
distances = np.linalg.norm(points[pairs[:, 0]] - points[pairs[:, 1]], axis=1)
pairs = pairs[distances <= radii[pairs[:, 0]] + radii[pairs[:, 1]] + .16]
pairs.astype('<i4').tofile(art / 'bunch-contacts.bin')
print(json.dumps({'balloons': len(layout), 'contactCandidates': len(pairs), 'bytes': pairs.size * 4}))
