"""Bake a growing cluster of mutually tangent balloon envelopes in unit-radius space."""
import heapq
import math
import random
import struct
import argparse
from pathlib import Path


def bake(count):
    rng = random.Random(746193)
    cells = {}
    packed = []
    front = []
    cell_size = 2.5  # Larger than the largest possible pair of radii.

    def cell(x, y, z):
        return tuple(math.floor(v / cell_size) for v in (x, y, z))

    def fits(x, y, z, radius):
        i, j, k = cell(x, y, z)
        for a in range(i - 1, i + 2):
            for b in range(j - 1, j + 2):
                for c in range(k - 1, k + 2):
                    for px, py, pz, pr in cells.get((a, b, c), ()):
                        if (px-x)**2 + (py-y)**2 + (pz-z)**2 < (pr+radius+0.001)**2:
                            return False
        return True

    balloon = (0.0, 0.0, 0.0, 1.0)
    while len(packed) < count:
        x, y, z, radius = balloon
        packed.append(balloon)
        cells.setdefault(cell(x, y, z), []).append(balloon)
        if len(packed) == count:
            break
        # Propose neighbors on this balloon's surface. Inner front candidates
        # fill crevices first, while the seeded radii break up the rows.
        for _ in range(42):
            angle = rng.uniform(0, math.tau)
            ny = rng.uniform(-1, 1)
            plane = math.sqrt(1 - ny*ny)
            nr = rng.uniform(0.87, 1.13)
            span = radius + nr + 0.003
            nx = x + math.cos(angle)*plane*span
            nz = z + math.sin(angle)*plane*span
            py = y + ny*span
            length = math.sqrt(nx*nx + py*py + nz*nz)
            taper = 1 + 0.24 * py / max(length, 0.01)
            score = ((nx-0.075*py)/(1.09*taper))**2 + (nz/taper)**2 + (py/1.08)**2
            if fits(nx, py, nz, nr):
                heapq.heappush(front, (score, (nx, py, nz, nr)))
        while front:
            _, balloon = heapq.heappop(front)
            if fits(*balloon):
                break
        else:
            raise ValueError("Exhausted balloon packing front")
    return packed


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument('--count', type=int, default=40000)
    args = parser.parse_args()
    target = Path(__file__).resolve().parents[1] / "mod/art/bunch-layout.bin"
    target.write_bytes(b"".join(struct.pack("<4f", *p) for p in bake(args.count)))
    print(f'Baked {args.count} contact-packed balloon positions')
