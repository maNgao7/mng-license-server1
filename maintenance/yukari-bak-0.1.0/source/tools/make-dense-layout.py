"""Bake an organic million-balloon packing, preserving the contact-motion prefix.

Requires the already installed NumPy/SciPy; never downloads dependencies. The
binary is little-endian float32 (x,y,z,radius) in unit-radius space. Godot applies
RADIUS and the vertical ellipsoid stretch. --check is read-only, --reproduce also
rebuilds in memory to prove seed/parameters reproduce the delivered bytes.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import math
from pathlib import Path
import sys

import numpy as np
import scipy
from scipy.spatial import cKDTree


ROOT = Path(__file__).resolve().parents[1]
PREFIX = ROOT / "mod/art/bunch-layout.bin"
TARGET = ROOT / "mod/art/bunch-layout-1m.bin"
RECORD = ROOT / "DENSE-BALLOONS-SOURCE.json"
CAPACITY = 1_000_000
PREFIX_COUNT = 40_000
SEED = 8_214_609
SPACING = 3.25
JITTER = 1.10  # Break lattice rows; exact envelope rejection below keeps spacing safe.
SCALE_MIN = 0.80
SCALE_MAX = 1.10
NEW_CLEARANCE = 0.08
ORIGINAL_SHA256 = "fcbd22677ef771b5932990a5200316a6b57924cada55dd3f2e60457d1e6f9e59"


def sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def original() -> tuple[bytes, np.ndarray]:
    data = PREFIX.read_bytes()
    if len(data) != PREFIX_COUNT * 16 or sha256(data) != ORIGINAL_SHA256:
        raise ValueError("Original 40k contact-motion prefix changed; do not replace it")
    return data, np.frombuffer(data, dtype="<f4").reshape(-1, 4).copy()


def smoothstep(value: np.ndarray) -> np.ndarray:
    value = np.clip(value, 0.0, 1.0)
    return value * value * (3.0 - 2.0 * value)


def deform(points: np.ndarray, radii: np.ndarray) -> np.ndarray:
    # Broad angular lobes persist at intermediate counts because growth is sorted
    # in the undeformed radial coordinate, rather than trimming a perfect sphere
    # after deformation. Every lobe fills from its center, never a hollow shell.
    unit = points / np.maximum(radii[:, None], 1.0e-9)
    ux, uy, uz = unit.T
    lobes = (
        0.105 * np.sin(2.7 * ux + 1.9 * uy + 0.8) * np.cos(2.3 * uz - 0.6)
        + 0.070 * np.sin(3.8 * uz - 1.7 * uy + 0.3)
        + 0.045 * (ux * uy - 0.7 * uz)
    )
    fade = smoothstep((radii - 34.0) / 100.0)
    warped = points * (1.0 + fade * lobes)[:, None]
    x, y, z = points.T
    # Small smooth shears break planar rows without high-frequency ripples.
    warped[:, 0] += 2.0 * np.sin(y / 43.0 + z / 71.0) + 0.030 * y
    warped[:, 1] += 2.8 * np.sin(z / 53.0 + 0.5) + 1.2 * np.sin(x / 67.0)
    warped[:, 2] += 2.0 * np.sin(x / 49.0 - 0.7) - 0.018 * y
    # A slow differential twist bends lattice planes; an oblique whole-cluster
    # rotation removes alignment with front/side cameras without changing gaps.
    twist = 0.22 * np.sin(y / 51.0) + 0.12 * np.sin(x / 67.0)
    xx, zz = warped[:, 0].copy(), warped[:, 2].copy()
    warped[:, 0] = xx * np.cos(twist) - zz * np.sin(twist)
    warped[:, 2] = xx * np.sin(twist) + zz * np.cos(twist)
    axis = np.array([1.0, math.sqrt(2.0), math.pi])
    axis /= np.linalg.norm(axis)
    angle = 0.47
    rotated = (warped * math.cos(angle)
               + np.cross(axis, warped) * math.sin(angle)
               + (warped @ axis)[:, None] * axis * (1.0 - math.cos(angle)))
    # Keep the longest lobe toward the vertical axis, within the existing
    # +/-100m horizontal drawing envelope after RADIUS=0.56 is applied.
    roll = 1.0
    xx, yy = rotated[:, 0].copy(), rotated[:, 1].copy()
    rotated[:, 0] = xx * math.cos(roll) - yy * math.sin(roll)
    rotated[:, 1] = xx * math.sin(roll) + yy * math.cos(roll)
    return rotated


def candidate_points(radius: float) -> tuple[np.ndarray, np.ndarray]:
    # Integer FCC coordinates have even parity, nearest distance SPACING.
    unit = SPACING / math.sqrt(2.0)
    extent = math.ceil(radius / unit)
    axis = np.arange(-extent, extent + 1, dtype=np.int32)
    xx, zz = np.meshgrid(axis, axis, indexing="ij")
    rows: list[np.ndarray] = []
    for yy in axis:
        mask = (((xx + yy + zz) & 1) == 0) & (
            (xx.astype(np.float64) ** 2 + float(yy) ** 2 + zz.astype(np.float64) ** 2)
            * unit * unit <= radius * radius
        )
        rows.append(np.column_stack((xx[mask], np.full(mask.sum(), yy), zz[mask])))
    lattice = np.concatenate(rows).astype(np.float64) * unit
    radial = np.linalg.norm(lattice, axis=1)
    order = np.argsort(radial, kind="stable")
    lattice, radial = lattice[order], radial[order]
    rng = np.random.Generator(np.random.PCG64(SEED))
    # A uniformly sampled ball limits displacement length to JITTER, avoids
    # correlated axis stripes, and leaves no exactly repeated lattice planes.
    jitter = rng.normal(size=lattice.shape)
    jitter /= np.maximum(np.linalg.norm(jitter, axis=1)[:, None], 1.0e-12)
    jitter *= (JITTER * np.cbrt(rng.random(len(lattice))))[:, None]
    points = deform(lattice, radial) + jitter
    scales = rng.uniform(SCALE_MIN, SCALE_MAX, len(points))
    return np.column_stack((points, scales)).astype("<f4"), radial


def boundary_safe(candidates: np.ndarray, prefix: np.ndarray) -> np.ndarray:
    bound = float(prefix[:, 3].max()) + SCALE_MAX + NEW_CLEARANCE
    close = np.linalg.norm(candidates[:, :3], axis=1) <= (
        np.linalg.norm(prefix[:, :3], axis=1).max() + bound
    )
    selected = np.flatnonzero(close)
    keep = np.ones(len(candidates), dtype=bool)
    tree = cKDTree(prefix[:, :3])
    neighbours = tree.query_ball_point(candidates[selected, :3], bound, workers=1)
    for index, nearby in zip(selected, neighbours):
        if nearby:
            delta = prefix[nearby, :3].astype(np.float64) - candidates[index, :3]
            gap = np.linalg.norm(delta, axis=1) - prefix[nearby, 3] - float(candidates[index, 3])
            keep[index] = bool(np.all(gap >= NEW_CLEARANCE))
    return keep


def bake(prefix: np.ndarray) -> tuple[np.ndarray, dict]:
    # Enough spare candidates to filter compressed lobe contacts without ever
    # shrinking a balloon, moving the prefix, or relaxing separation.
    radius = 240.0
    candidates, growth_radii = candidate_points(radius)
    safe = boundary_safe(candidates, prefix)
    boundary_rejected = int((~safe).sum())
    candidates, growth_radii = candidates[safe], growth_radii[safe]
    pairs = cKDTree(candidates[:, :3]).query_pairs(
        2.0 * SCALE_MAX + NEW_CLEARANCE, output_type="ndarray"
    )
    delta = candidates[pairs[:, 0], :3].astype(np.float64) - candidates[pairs[:, 1], :3]
    gap = np.linalg.norm(delta, axis=1) - candidates[pairs[:, 0], 3] - candidates[pairs[:, 1], 3]
    overlaps = pairs[gap < NEW_CLEARANCE]
    safe = np.ones(len(candidates), dtype=bool)
    # Drop the later growth candidate in each conflict. Removing endpoints
    # cannot introduce new overlaps; this deterministic pass needs no relaxation.
    if len(overlaps):
        safe[np.maximum(overlaps[:, 0], overlaps[:, 1])] = False
    new = candidates[safe]
    growth_radii = growth_radii[safe]
    wanted = CAPACITY - PREFIX_COUNT
    if len(new) < wanted:
        raise ValueError(f"Insufficient separated candidates: {len(new)} < {wanted}")
    new = new[:wanted]
    growth_radii = growth_radii[:wanted]
    assert np.all(np.diff(growth_radii) >= 0.0)
    return np.concatenate((prefix, new)), {
        "candidateRadius": radius,
        "boundaryRejectedCandidates": boundary_rejected,
        "mutualRejectedCandidates": int((~safe).sum()),
        "acceptedCandidates": int(safe.sum()),
        "lastGrowthRadius": float(growth_radii[-1]),
        "growthRadiiMonotone": True,
        "growthOrder": "stable increasing undeformed radius, before smooth lobe warp and jitter",
    }


def minimum_clearance(points: np.ndarray) -> tuple[float, float]:
    """Exact minimum radius-aware surface gap, including non-nearest centers.

    A nearest-center query gives an upper bound on minimum surface gap. Any
    better pair must be within 2*max(radius)+upper, so query_pairs covers every
    possible minimizing pair, not just nearest Euclidean neighbors.
    """
    xyz = points[:, :3].astype(np.float64)
    radii = points[:, 3].astype(np.float64)
    tree = cKDTree(xyz)
    distances, indices = tree.query(xyz, k=2, workers=1)
    upper = float(np.min(distances[:, 1] - radii - radii[indices[:, 1]]))
    pairs = tree.query_pairs(2.0 * float(radii.max()) + max(0.0, upper) + 1.0e-10,
                            output_type="ndarray")
    if len(pairs):
        gap = np.linalg.norm(xyz[pairs[:, 0]] - xyz[pairs[:, 1]], axis=1)
        gap -= radii[pairs[:, 0]] + radii[pairs[:, 1]]
        upper = min(upper, float(gap.min()))
    return upper, float(distances[:, 1].min())


def boundary_clearance(new: np.ndarray, prefix: np.ndarray) -> float:
    tree = cKDTree(prefix[:, :3])
    prefix_radii = prefix[:, 3].astype(np.float64)
    distances, indices = tree.query(new[:, :3], workers=1)
    upper = float(np.min(distances - new[:, 3] - prefix_radii[indices]))
    bound = float(new[:, 3].max()) + float(prefix_radii.max()) + max(upper, 0.0) + 1.0e-10
    selected = np.flatnonzero(distances <= bound)
    neighbours = tree.query_ball_point(new[selected, :3], bound, workers=1)
    for index, nearby in zip(selected, neighbours):
        if nearby:
            gap = np.linalg.norm(prefix[nearby, :3].astype(np.float64) - new[index, :3], axis=1)
            gap -= prefix_radii[nearby] + float(new[index, 3])
            upper = min(upper, float(gap.min()))
    return upper


def silhouette(points: np.ndarray) -> dict:
    # 256 approximately equal solid-angle bins: extrema vary with the broad
    # organic lobes. A uniform-radius perfect oval would have little variation.
    index = np.arange(256, dtype=np.float64)
    yy = 1.0 - 2.0 * (index + 0.5) / len(index)
    angle = index * math.pi * (3.0 - math.sqrt(5.0))
    rr = np.sqrt(1.0 - yy * yy)
    directions = np.column_stack((np.cos(angle) * rr, yy, np.sin(angle) * rr))
    radii = np.linalg.norm(points[:, :3], axis=1)
    _, bins = cKDTree(directions).query(points[:, :3] / np.maximum(radii[:, None], 1.0e-9), workers=1)
    outer = np.zeros(len(directions))
    np.maximum.at(outer, bins, radii)
    # Fit a translated, rotated ellipsoid as well: axis ratio alone could call
    # a perfect oval "organic". Residual quantifies lobes beyond any such oval.
    x, y, z = (directions * outer[:, None]).T
    design = np.column_stack((x*x, y*y, z*z, 2*x*y, 2*x*z, 2*y*z, x, y, z))
    coefficients = np.linalg.lstsq(design, np.ones(len(directions)), rcond=None)[0]
    x, y, z = directions.T
    quadratic = np.column_stack((x*x, y*y, z*z, 2*x*y, 2*x*z, 2*y*z)) @ coefficients[:6]
    linear = directions @ coefficients[6:]
    fitted = (-linear + np.sqrt(linear*linear + 4.0*quadratic)) / (2.0*quadratic)
    residual = (outer - fitted) / fitted
    return {
        "angularBins": len(directions),
        "occupiedAngularBins": int(np.count_nonzero(outer)),
        "minimumDirectionalExtent": float(outer.min()),
        "maximumDirectionalExtent": float(outer.max()),
        "directionalExtentRatio": float(outer.max() / outer.min()),
        "directionalExtentCoefficientOfVariation": float(outer.std() / outer.mean()),
        "bestFitEllipsoidRelativeRmsResidual": float(np.sqrt(np.mean(residual**2))),
        "bestFitEllipsoidRelativeResidualRange": [float(residual.min()), float(residual.max())],
    }


def validate(data: bytes, prefix_data: bytes) -> dict:
    if len(data) != CAPACITY * 16 or data[:len(prefix_data)] != prefix_data:
        raise ValueError("Packing size or exact original prefix mismatch")
    points = np.frombuffer(data, dtype="<f4").reshape(-1, 4)
    if not np.isfinite(points).all():
        raise ValueError("Nonfinite balloon envelope")
    new = points[PREFIX_COUNT:]
    if new[:, 3].min() < np.float32(SCALE_MIN) or new[:, 3].max() > np.float32(SCALE_MAX):
        raise ValueError("New balloon scale outside 0.8..1.1")
    prefix_gap, prefix_nearest = minimum_clearance(points[:PREFIX_COUNT])
    new_gap, new_nearest = minimum_clearance(new)
    seam_gap = boundary_clearance(new, points[:PREFIX_COUNT])
    if min(prefix_gap, new_gap, seam_gap) < 0.0:
        raise ValueError(f"Interpenetration: prefix={prefix_gap}, new={new_gap}, seam={seam_gap}")
    if min(new_gap, seam_gap) < NEW_CLEARANCE - 1.0e-6:
        raise ValueError("New envelope safety clearance was lost after float32 serialization")
    shapes = {str(count): silhouette(points[:count]) for count in (100000, 500000, CAPACITY)}
    if shapes["500000"]["directionalExtentRatio"] < 1.15:
        raise ValueError("500k silhouette is still too close to a regular sphere")
    if shapes["500000"]["bestFitEllipsoidRelativeRmsResidual"] < 0.025:
        raise ValueError("500k silhouette is still too close to a perfect ellipsoid")
    return {
        "allFinite": True,
        "prefixByteIdentical": True,
        "prefixCount": PREFIX_COUNT,
        "newCount": len(new),
        "noInterpenetration": True,
        "clearanceUnits": "unit-radius coordinates before Godot RADIUS=0.56 and Y elongation",
        "minimumSurfaceClearance": min(prefix_gap, new_gap, seam_gap),
        "prefixMinimumSurfaceClearance": prefix_gap,
        "newMinimumSurfaceClearance": new_gap,
        "newToOriginalMinimumSurfaceClearance": seam_gap,
        "prefixNearestCenterDistance": prefix_nearest,
        "newNearestCenterDistance": new_nearest,
        "newScaleRange": [float(new[:, 3].min()), float(new[:, 3].max())],
        "newScaleQuantiles": np.quantile(new[:, 3], [0.05, 0.5, 0.95]).tolist(),
        "normalizedBounds": [points[:, :3].min(axis=0).tolist(), points[:, :3].max(axis=0).tolist()],
        "silhouetteByCount": shapes,
        "proof": "cKDTree nearest-center upper bound plus all radius-aware possible closer pairs; all new-new and original-new pairs covered",
    }


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="Validate delivered bytes and provenance without writing")
    parser.add_argument("--reproduce", action="store_true", help="With --check, regenerate in memory and compare every byte")
    args = parser.parse_args()
    if args.reproduce and not args.check:
        parser.error("--reproduce requires --check")
    prefix_data, prefix = original()
    if args.check:
        data = TARGET.read_bytes()
        record = json.loads(RECORD.read_text(encoding="utf-8"))
        if record["sha256"] != sha256(data) or record["generatorSha256"] != sha256(Path(__file__).read_bytes()):
            raise ValueError("Delivered binary/generator hash differs from source record")
        checks = validate(data, prefix_data)
        if checks != record["validation"]:
            raise ValueError("Quantitative validation differs from source record")
        if args.reproduce:
            rebuilt, growth = bake(prefix)
            if rebuilt.tobytes() != data or growth != record["growth"]:
                raise ValueError("Seeded regeneration did not reproduce delivered bytes")
        print(json.dumps({"passed": True, "readOnly": True, "reproduced": args.reproduce,
                          "sha256": sha256(data), "validation": checks}, indent=2))
        return 0
    points, growth = bake(prefix)
    data = points.astype("<f4", copy=False).tobytes()
    checks = validate(data, prefix_data)
    record = {
        "schemaVersion": 1,
        "algorithm": "seeded jittered FCC with smooth angular radial lobes, shears, differential twist, oblique rotation and exact envelope rejection",
        "asset": "mod/art/bunch-layout-1m.bin",
        "format": "1000000 little-endian float32 (x,y,z,scale) records, 16 bytes each; unit-radius coordinates",
        "capacity": CAPACITY,
        "byteLength": len(data),
        "sha256": sha256(data),
        "generator": "tools/make-dense-layout.py",
        "generatorSha256": sha256(Path(__file__).read_bytes()),
        "originalPrefix": {"asset": "mod/art/bunch-layout.bin", "count": PREFIX_COUNT, "sha256": sha256(prefix_data), "byteIdentical": True},
        "parameters": {"seed": SEED, "randomGenerator": "NumPy PCG64", "fccNearestSpacing": SPACING,
                       "jitterMaximumVectorLength": JITTER, "newScaleRange": [SCALE_MIN, SCALE_MAX],
                       "newMinimumClearance": NEW_CLEARANCE},
        "dependencies": {"python": sys.version.split()[0], "numpy": np.__version__, "scipy": scipy.__version__},
        "source": "Original local procedural coordinates; no downloaded models or recordings",
        "growth": growth,
        "validation": checks,
        "rebuildCommand": "python tools/make-dense-layout.py",
        "verificationCommand": "python tools/make-dense-layout.py --check --reproduce",
        "scope": "Offline packing only; cloud/shader integration and GPU visual validation belong to main",
    }
    TARGET.write_bytes(data)
    RECORD.write_text(json.dumps(record, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"passed": True, "sha256": record["sha256"], "growth": growth, "validation": checks}, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
