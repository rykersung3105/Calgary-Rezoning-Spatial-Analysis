"""
Build public/data/calgary-snapshot.json.gz for Blanket-Rezoning-Spatial-Analysis
without hexagonal grids.

Reproducibility & Path Dependencies:
- Primary output: `public/data/calgary-snapshot.json.gz` (single canonical snapshot).
- Static seed: Reads `scripts/data/calgary_static_seed.json.gz` first for the 90
  non-residential municipal polygons, totalDevPermits, latestDevPermitDate, and
  quarterly development-permit wave; falls back to `git show HEAD:public/data/calgary-snapshot.json.gz`
  only if the local seed file is missing.
- Upstream experimental tables: Reads from `RETHINK_DATA` and `RETHINK_EXP`
  (override via env vars `CALGARY_RETHINK_DATA` / `CALGARY_RETHINK_EXP` if needed).

Methodology Alignment:
- Stage A & Stage B physical occupancy cohort: Uses all post-enactment occupied
  completions (2024-08-06 to 2026-12-02) normalized by `policy_parcels_2025`,
  eliminating pre-2023 greenfield denominator inflation and cross-stage cohort drift,
  while preserving the policy-window application lifecycle (`pwCompleted*`) for Panel B.
- CCF detrending: Residualizes quarterly rates on linear trend + quarter-of-year
  seasonal dummies (`Y ~ t + Q2 + Q3 + Q4`) across the 19 complete quarters and
  computes `ccfSeries` directly from Established (N = 176) `commLagR` vectors.
- Stage B econometrics: Computes OLS with HC3 robust p-values (`pMmHc3`), Spatial
  Error Models (`ML_Error`), and AICc-selected adaptive bisquare GWR across
  `established176`, `allClean212`, and `establishedRcg146`.
"""

import gzip
import json
import math
import os
import pathlib
import re
import subprocess
import warnings
import numpy as np
import pandas as pd
from scipy import stats
from sklearn.cluster import HDBSCAN
import libpysal
from esda.moran import Moran, Moran_Local_BV
from spreg import OLS, ML_Error

warnings.filterwarnings("ignore")

RETHINK_DATA = pathlib.Path(
    os.environ.get(
        "CALGARY_RETHINK_DATA",
        r"C:\Users\mingy\.gemini\antigravity\brain\521699e0-b894-4ae6-aaee-e47ad99bbeb7\scratch\rethink\data",
    )
)
RETHINK_EXP = pathlib.Path(
    os.environ.get(
        "CALGARY_RETHINK_EXP",
        r"C:\Users\mingy\.gemini\antigravity\brain\521699e0-b894-4ae6-aaee-e47ad99bbeb7\scratch\rethink\experiments",
    )
)
REPO_ROOT = pathlib.Path(__file__).resolve().parent.parent
SEED_PATH = REPO_ROOT / "scripts" / "data" / "calgary_static_seed.json.gz"
OUT_PUBLIC = REPO_ROOT / "public" / "data" / "calgary-snapshot.json.gz"

WGS84_A = 6378137.0
WGS84_F = 1.0 / 298.257223563
WGS84_E2 = 2.0 * WGS84_F - WGS84_F * WGS84_F
WGS84_EP2 = WGS84_E2 / (1.0 - WGS84_E2)
UTM_K0 = 0.9996
UTM11N_LON0_RAD = math.radians(-117.0)


def utm11n_to_wgs84(easting: float, northing: float) -> list[float]:
    x = easting - 500000.0
    y = northing
    m = y / UTM_K0
    e2 = WGS84_E2
    e4 = e2 * e2
    e6 = e4 * e2
    mu = m / (WGS84_A * (1.0 - e2 / 4.0 - (3.0 * e4) / 64.0 - (5.0 * e6) / 256.0))

    sqrt_1_e2 = math.sqrt(1.0 - e2)
    e1 = (1.0 - sqrt_1_e2) / (1.0 + sqrt_1_e2)
    e12 = e1 * e1
    e13 = e12 * e1
    e14 = e13 * e1

    phi1 = (
        mu
        + ((3.0 * e1) / 2.0 - (27.0 * e13) / 32.0) * math.sin(2.0 * mu)
        + ((21.0 * e12) / 16.0 - (55.0 * e14) / 32.0) * math.sin(4.0 * mu)
        + ((151.0 * e13) / 96.0) * math.sin(6.0 * mu)
        + ((1097.0 * e14) / 512.0) * math.sin(8.0 * mu)
    )
    sin_p = math.sin(phi1)
    cos_p = math.cos(phi1)
    tan_p = math.tan(phi1)
    c1 = WGS84_EP2 * cos_p * cos_p
    c12 = c1 * c1
    t1 = tan_p * tan_p
    t12 = t1 * t1
    denom = 1.0 - e2 * sin_p * sin_p
    n1 = WGS84_A / math.sqrt(denom)
    r1 = (WGS84_A * (1.0 - e2)) / (denom ** 1.5)
    d = x / (n1 * UTM_K0)
    d2 = d * d
    d3 = d2 * d
    d4 = d2 * d2
    d5 = d4 * d
    d6 = d4 * d2

    lat_rad = phi1 - ((n1 * tan_p) / r1) * (
        d2 / 2.0
        - ((5.0 + 3.0 * t1 + 10.0 * c1 - 4.0 * c12 - 9.0 * WGS84_EP2) * d4) / 24.0
        + ((61.0 + 90.0 * t1 + 298.0 * c1 + 45.0 * t12 - 252.0 * WGS84_EP2 - 3.0 * c12) * d6) / 720.0
    )
    lon_rad = (
        UTM11N_LON0_RAD
        + (
            d
            - ((1.0 + 2.0 * t1 + c1) * d3) / 6.0
            + ((5.0 - 2.0 * c1 + 28.0 * t1 - 3.0 * c12 + 8.0 * WGS84_EP2 + 24.0 * t12) * d5) / 120.0
        )
        / cos_p
    )
    return [round(math.degrees(lon_rad), 5), round(math.degrees(lat_rad), 5)]


def extract_nonres_and_dev_series(old_snap: dict):
    bins = old_snap.get("grid500m", [])
    e_arr = np.array([b["easting"] for b in bins], dtype=float)
    n_arr = np.array([b["northing"] for b in bins], dtype=float)
    x_arr = np.array([b["svgX"] for b in bins], dtype=float)
    y_arr = np.array([b["svgY"] for b in bins], dtype=float)
    de = e_arr - e_arr.mean()
    dn = n_arr - n_arr.mean()
    dx = x_arr - x_arr.mean()
    dy = y_arr - y_arr.mean()
    scale = float(np.sum(de * dx - dn * dy) / np.sum(de * de + dn * dn))
    ox = float(x_arr.mean() - e_arr.mean() * scale)
    oy = float(y_arr.mean() + n_arr.mean() * scale)

    mask_reasons = {}
    for b in bins:
        if not b.get("isResidential") and b.get("commCode"):
            mask_reasons.setdefault(b["commCode"], b.get("maskReason") or "Non-Residential / Park / Industrial")

    nonres_polys = []
    coord_re = re.compile(r"(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)")
    for comm in old_snap.get("communityOutlinesSvg", []):
        if comm.get("isResidential"):
            continue
        polys = []
        for pstr in comm.get("paths", []):
            pts = coord_re.findall(pstr)
            if len(pts) < 3:
                continue
            ring = []
            for sx_s, sy_s in pts[::2] if len(pts) > 60 else pts:
                sx, sy = float(sx_s), float(sy_s)
                east = (sx - ox) / scale
                north = (oy - sy) / scale
                ring.append(utm11n_to_wgs84(east, north))
            if len(ring) >= 3:
                if ring[0] != ring[-1]:
                    ring.append(list(ring[0]))
                if len(ring) >= 4:
                    polys.append([ring])
        if not polys:
            continue
        geom = (
            {"type": "Polygon", "coordinates": polys[0]}
            if len(polys) == 1
            else {"type": "MultiPolygon", "coordinates": polys}
        )
        code = str(comm["commCode"])
        nonres_polys.append({
            "commCode": code,
            "name": str(comm["name"]).title(),
            "maskReason": mask_reasons.get(code, "Non-Residential / Park / Industrial"),
            "geometry": geom,
        })

    # Citywide residential development permits quarterly rate (parcel-weighted)
    res_bins = [b for b in bins if b.get("isResidential")]
    n_q = len(old_snap["meta"]["quarters"])
    dev_q_rates = []
    tot_parcels = sum(max(1, b["parcelCount"]) for b in res_bins)
    for qi in range(n_q):
        num = sum(float(b["quarterlyPermits"][qi]) * max(1, b["parcelCount"]) for b in res_bins)
        dev_q_rates.append(round(num / max(1, tot_parcels), 2))

    return {
        "totalDevPermits": int(old_snap["meta"]["totalDevPermits"]),
        "devPermitsPer1k": dev_q_rates,
        "nonResidentialPolygons": nonres_polys,
    }


def round_coords(coords, precision=5):
    if isinstance(coords, list):
        if len(coords) > 0 and isinstance(coords[0], (int, float)):
            return [round(coords[0], precision), round(coords[1], precision)]
        return [round_coords(c, precision) for c in coords]
    return coords


def build_w_connected(adj_dict: dict, df_sub: pd.DataFrame) -> libpysal.weights.W:
    codes = df_sub["comm_code"].tolist()
    code_set = set(codes)
    neighbors = {c: [n for n in adj_dict.get(c, []) if n in code_set] for c in codes}
    # Ensure no islands by connecting any isolated unit to its nearest UTM centroid neighbor
    pts = df_sub.set_index("comm_code")[["cent_E", "cent_N"]].to_dict("index")
    for c in codes:
        if len(neighbors[c]) == 0:
            ce, cn = pts[c]["cent_E"], pts[c]["cent_N"]
            best_n = min(
                (o for o in codes if o != c),
                key=lambda o: math.hypot(pts[o]["cent_E"] - ce, pts[o]["cent_N"] - cn),
            )
            neighbors[c].append(best_n)
            neighbors[best_n].append(c)
    w = libpysal.weights.W(neighbors, id_order=codes)
    w.transform = "r"
    return w


def build_knn_w(df_sub: pd.DataFrame, k: int = 6) -> libpysal.weights.W:
    pts = df_sub[["cent_E", "cent_N"]].values
    codes = df_sub["comm_code"].tolist()
    n = len(codes)
    k_eff = min(k, max(1, n - 1))
    neighbors = {}
    for i in range(n):
        dists = np.hypot(pts[:, 0] - pts[i, 0], pts[:, 1] - pts[i, 1])
        order = np.argsort(dists)
        neighbors[codes[i]] = [codes[j] for j in order if j != i][:k_eff]
    w = libpysal.weights.W(neighbors, id_order=codes)
    w.transform = "r"
    return w


def partial_spearman(x, y, covs):
    rx = stats.rankdata(x)
    ry = stats.rankdata(y)
    rc = np.column_stack([np.ones(len(x))] + [stats.rankdata(c) for c in covs])
    bx, *_ = np.linalg.lstsq(rc, rx, rcond=None)
    by, *_ = np.linalg.lstsq(rc, ry, rcond=None)
    ex = rx - rc @ bx
    ey = ry - rc @ by
    if np.std(ex) < 1e-12 or np.std(ey) < 1e-12:
        return 0.0, 1.0
    r, _ = stats.pearsonr(ex, ey)
    df_p = max(1, len(x) - len(covs) - 2)
    t_val = r * np.sqrt(df_p / max(1e-12, 1.0 - r * r))
    p_val = float(2.0 * stats.t.sf(abs(t_val), df_p))
    return round(float(r), 4), round(p_val, 4)


def residualize_seasonal_linear(arr: np.ndarray, t: np.ndarray, q_num: np.ndarray) -> np.ndarray:
    """Remove linear time trend and quarter-of-year seasonal fixed effects (Y ~ t + Q2 + Q3 + Q4)."""
    n = len(arr)
    if n < 6:
        return arr - np.mean(arr)
    D = np.column_stack([
        np.ones(n, dtype=float),
        t.astype(float),
        (q_num == 2).astype(float),
        (q_num == 3).astype(float),
        (q_num == 4).astype(float),
    ])
    beta, *_ = np.linalg.lstsq(D, arr.astype(float), rcond=None)
    return arr.astype(float) - D @ beta


def lagged_pearson(x: np.ndarray, y: np.ndarray, lag: int) -> float:
    """Correlation between x[t] and y[t + lag]."""
    n = len(x)
    if lag >= 0:
        xs, ys = x[: n - lag], y[lag:]
    else:
        xs, ys = x[-lag:], y[: n + lag]
    if len(xs) < 4 or np.std(xs) < 1e-12 or np.std(ys) < 1e-12:
        return 0.0
    r = float(np.corrcoef(xs, ys)[0, 1])
    return 0.0 if np.isnan(r) else r


def _eval_gwr_aicc(X: np.ndarray, y: np.ndarray, dists: np.ndarray, k_eff: int) -> float:
    n, k = X.shape
    residuals = np.zeros(n)
    trace_s = 0.0
    for i in range(n):
        sorted_d = np.sort(dists[i])
        bw = max(500.0, float(sorted_d[min(n - 1, k_eff)]) * 1.02)
        ratio = np.minimum(1.0, dists[i] / bw)
        weights = np.where(dists[i] < bw, (1.0 - ratio * ratio) ** 2, 0.0)
        w_sqrt = np.sqrt(weights)
        Xw = X * w_sqrt[:, None]
        yw = y * w_sqrt
        inv = np.linalg.inv(Xw.T @ Xw + np.eye(k) * 1e-6)
        beta_i = inv @ (Xw.T @ yw)
        residuals[i] = float(y[i] - X[i] @ beta_i)
        hii = float((X[i] @ inv @ X[i]) * weights[i])
        trace_s += min(1.0, max(0.0, hii))
    rss = float(np.sum(residuals ** 2))
    edf = max(float(k + 1), trace_s)
    sigma2 = max(1e-12, rss / n)
    return n * math.log(sigma2) + n * math.log(2.0 * math.pi) + n * ((n + edf) / max(1.0, n - 2.0 - edf))


def select_optimal_gwr_bw(X_no_const: np.ndarray, y: np.ndarray, coords: np.ndarray, k_min: int = 40, k_max: int = 130) -> int:
    """Select adaptive bisquare neighbor count minimizing AICc across [k_min, min(k_max, n - 6)]."""
    n = len(y)
    X = np.column_stack([np.ones(n), X_no_const])
    dists = np.hypot(coords[:, 0:1] - coords[:, 0:1].T, coords[:, 1:2] - coords[:, 1:2].T)
    lo = max(k_min, X.shape[1] + 8)
    hi = min(k_max, n - 6)
    if lo >= hi:
        return max(lo, hi)

    coarse = list(range(lo, hi + 1, 2))
    if hi not in coarse:
        coarse.append(hi)
    best_k = min(coarse, key=lambda k_cand: _eval_gwr_aicc(X, y, dists, k_cand))

    fine = [k_cand for k_cand in (best_k - 1, best_k, best_k + 1) if lo <= k_cand <= hi]
    return min(fine, key=lambda k_cand: _eval_gwr_aicc(X, y, dists, k_cand))


def fit_adaptive_gwr_py(X_no_const: np.ndarray, y: np.ndarray, coords: np.ndarray, w_sub: libpysal.weights.W, k_neighbors: int | None = None):
    n = len(y)
    X = np.column_stack([np.ones(n), X_no_const])
    k = X.shape[1]
    if k_neighbors is None:
        k_eff = select_optimal_gwr_bw(X_no_const, y, coords, k_min=40, k_max=130)
    else:
        k_eff = min(k_neighbors, n - 4)
    dists = np.hypot(coords[:, 0:1] - coords[:, 0:1].T, coords[:, 1:2] - coords[:, 1:2].T)

    local_betas = np.zeros((n, k))
    local_r2 = np.zeros(n)
    residuals = np.zeros(n)
    trace_s = 0.0

    for i in range(n):
        sorted_d = np.sort(dists[i])
        bw = max(500.0, float(sorted_d[min(n - 1, k_eff)]) * 1.02)
        ratio = np.minimum(1.0, dists[i] / bw)
        weights = np.where(dists[i] < bw, (1.0 - ratio * ratio) ** 2, 0.0)

        w_sqrt = np.sqrt(weights)
        Xw = X * w_sqrt[:, None]
        yw = y * w_sqrt
        XtWX = Xw.T @ Xw + np.eye(k) * 1e-6
        XtWy = Xw.T @ yw
        inv = np.linalg.inv(XtWX)
        beta_i = inv @ XtWy
        local_betas[i] = beta_i
        yhat_i = float(X[i] @ beta_i)
        residuals[i] = float(y[i] - yhat_i)

        hii = float((X[i] @ inv @ X[i]) * weights[i])
        trace_s += min(1.0, max(0.0, hii))

        w_sum = float(np.sum(weights))
        if w_sum > 0:
            local_mean_y = float(np.sum(weights * y) / w_sum)
            w_tss = float(np.sum(weights * (y - local_mean_y) ** 2))
            w_rss = float(np.sum(weights * (y - X @ beta_i) ** 2))
            local_r2[i] = max(0.0, min(0.98, 1.0 - w_rss / w_tss)) if w_tss > 0 else 0.0

    rss = float(np.sum(residuals ** 2))
    tss = float(np.sum((y - np.mean(y)) ** 2))
    r2 = max(0.0, 1.0 - rss / tss) if tss > 0 else 0.0
    edf = max(float(k + 1), trace_s)
    adj_r2 = 1.0 - ((1.0 - r2) * (n - 1)) / max(1.0, n - edf)
    sigma2 = max(1e-12, rss / n)
    aicc = n * math.log(sigma2) + n * math.log(2.0 * math.pi) + n * ((n + edf) / max(1.0, n - 2.0 - edf))
    moran = Moran(residuals, w_sub, permutations=0)

    return {
        "summary": {
            "bandwidth": int(k_eff),
            "betaMmMean": round(float(np.mean(local_betas[:, 1])), 3),
            "betaMmMin": round(float(np.min(local_betas[:, 1])), 3),
            "betaMmMax": round(float(np.max(local_betas[:, 1])), 3),
            "betaPre311Mean": round(float(np.mean(local_betas[:, 4])), 3),
            "betaDensityMean": round(float(np.mean(local_betas[:, 6])), 3),
            "localR2Mean": round(float(np.mean(local_r2)), 3),
            "adjR2": round(float(adj_r2), 3),
            "aicc": round(float(aicc), 1),
            "residMoranI": round(float(moran.I), 3),
            "residMoranP": round(float(moran.p_norm), 3),
        },
        "localBetas": local_betas,
        "localR2": local_r2,
        "residuals": residuals,
    }


def run_ancova_bundle(df_sub: pd.DataFrame, w_sub: libpysal.weights.W, cat_key: str, compute_gwr: bool):
    df_sub = df_sub.reset_index(drop=True)
    x_mm = np.log1p(df_sub["post24_mm_pol1k"].values.astype(float))
    x_impr = np.log1p(df_sub["post24_impr_pol1k"].values.astype(float))
    x_apt = np.log1p(df_sub["post24_apt_pol1k"].values.astype(float))
    x_pre = np.log1p(df_sub[f"rate311_pre31m_{cat_key}"].values.astype(float))
    x_age = df_sub["median_building_age_2026"].values.astype(float)
    x_dens = np.log1p(df_sub["dwelling_density_per_ha"].values.astype(float))
    y_raw = np.log1p(df_sub[f"rate311_post28m_{cat_key}"].values.astype(float))

    def z(arr):
        sd = np.std(arr)
        return (arr - np.mean(arr)) / (sd if sd > 1e-9 else 1.0)

    y_z = z(y_raw)
    x_mm_z = z(x_mm)
    x_impr_z = z(x_impr)
    x_apt_z = z(x_apt)
    x_pre_z = z(x_pre)
    x_age_z = z(x_age)
    x_dens_z = z(x_dens)

    # 1. Bivariate OLS
    biv = OLS(y_z.reshape(-1, 1), x_mm_z.reshape(-1, 1), name_x=["MM_Units"])

    # 2. Urban-form controls without Pre-Policy baseline
    X_ctrl = np.column_stack([x_mm_z, x_impr_z, x_apt_z, x_age_z, x_dens_z])
    ctrl_ols = OLS(y_z.reshape(-1, 1), X_ctrl, name_x=["MM_Units", "Impr", "Apt", "Age", "Density"])

    # 3. Full ANCOVA OLS & SEM
    X_full = np.column_stack([x_mm_z, x_impr_z, x_apt_z, x_pre_z, x_age_z, x_dens_z])
    x_names = ["MM_Units", "Impr_Suites", "Apartments", "Pre311", "BuildingAge", "Density"]
    ols = OLS(y_z.reshape(-1, 1), X_full, w=w_sub, spat_diag=True, moran=True, name_x=x_names)

    # Koenker studentized BP test
    e2 = ols.u.flatten() ** 2
    X_bp = np.column_stack([np.ones(len(y_z)), X_full])
    bp_beta, *_ = np.linalg.lstsq(X_bp, e2, rcond=None)
    pred_e2 = X_bp @ bp_beta
    tss_e2 = float(np.sum((e2 - np.mean(e2)) ** 2))
    rss_e2 = float(np.sum((e2 - pred_e2) ** 2))
    r2_e2 = max(0.0, 1.0 - rss_e2 / tss_e2) if tss_e2 > 0 else 0.0
    koenker_stat = len(y_z) * r2_e2
    koenker_p = float(stats.chi2.sf(koenker_stat, X_full.shape[1]))

    # Exact VIFs
    vifs = []
    for j in range(X_full.shape[1]):
        other = np.delete(X_full, j, axis=1)
        other_const = np.column_stack([np.ones(len(X_full)), other])
        b_j, *_ = np.linalg.lstsq(other_const, X_full[:, j], rcond=None)
        pred_j = other_const @ b_j
        tss_j = float(np.sum((X_full[:, j] - np.mean(X_full[:, j])) ** 2))
        rss_j = float(np.sum((X_full[:, j] - pred_j) ** 2))
        r2_j = min(0.999, max(0.0, 1.0 - rss_j / max(1e-12, tss_j)))
        vifs.append(1.0 / (1.0 - r2_j))

    # 4. Spatial Error Model (SEM)
    sem = ML_Error(y_z.reshape(-1, 1), X_full, w=w_sub, name_x=x_names)
    sem_m = Moran(sem.e_filtered.flatten(), w_sub, permutations=0)
    lr_stat = max(0.0, 2.0 * (float(sem.logll) - float(ols.logll)))
    lr_p = float(stats.chi2.sf(lr_stat, 1))
    yhat_sem = (sem.x @ sem.betas[:-1]).flatten()
    r2_sem = float(np.corrcoef(y_z, yhat_sem)[0, 1] ** 2)
    n_obs = len(y_z)
    k_cols = X_full.shape[1] + 1
    adj_r2_sem = 1.0 - ((1.0 - r2_sem) * (n_obs - 1)) / max(1, n_obs - k_cols)

    # Standardized OLS & SEM residuals + HC3 heteroskedasticity-robust SEs/p-values
    ols_res = ols.u.flatten()
    ols_std_res = ols_res / max(1e-9, float(np.std(ols_res)))

    X_ols_design = np.column_stack([np.ones(n_obs), X_full])
    XtX_inv = np.linalg.inv(X_ols_design.T @ X_ols_design)
    hat_diag = np.sum((X_ols_design @ XtX_inv) * X_ols_design, axis=1)
    u_hc3 = ols_res / np.maximum(1e-6, 1.0 - hat_diag)
    V_hc3 = XtX_inv @ (X_ols_design.T @ ((u_hc3 ** 2)[:, None] * X_ols_design)) @ XtX_inv
    se_hc3 = np.sqrt(np.diag(V_hc3))
    t_hc3 = ols.betas.flatten() / se_hc3
    p_hc3 = 2.0 * stats.t.sf(np.abs(t_hc3), df=max(1, n_obs - X_ols_design.shape[1]))

    gwr_res_obj = fit_adaptive_gwr_py(X_full, y_z, df_sub[["cent_E", "cent_N"]].values, w_sub, None) if compute_gwr else None

    entry = {
        "n": int(n_obs),
        "bivariate": {
            "betaMm": round(float(biv.betas[1, 0]), 3),
            "seMm": round(float(biv.std_err[1]), 3),
            "pMm": round(float(biv.t_stat[1][1]), 4),
            "adjR2": round(float(biv.ar2), 3),
        },
        "controlsOnly": {
            "betaMm": round(float(ctrl_ols.betas[1, 0]), 3),
            "pMm": round(float(ctrl_ols.t_stat[1][1]), 4),
            "betaAge": round(float(ctrl_ols.betas[4, 0]), 3),
            "pAge": round(float(ctrl_ols.t_stat[4][1]), 4),
            "adjR2": round(float(ctrl_ols.ar2), 3),
        },
        "ols": {
            "betaMm": round(float(ols.betas[1, 0]), 3),
            "seMm": round(float(ols.std_err[1]), 3),
            "pMm": round(float(ols.t_stat[1][1]), 4),
            "seMmHc3": round(float(se_hc3[1]), 3),
            "pMmHc3": round(float(p_hc3[1]), 4),
            "betaImpr": round(float(ols.betas[2, 0]), 3),
            "seImpr": round(float(ols.std_err[2]), 3),
            "pImpr": round(float(ols.t_stat[2][1]), 4),
            "betaApt": round(float(ols.betas[3, 0]), 3),
            "seApt": round(float(ols.std_err[3]), 3),
            "pApt": round(float(ols.t_stat[3][1]), 4),
            "betaPre311": round(float(ols.betas[4, 0]), 3),
            "pPre311": round(float(ols.t_stat[4][1]), 4),
            "betaAge": round(float(ols.betas[5, 0]), 3),
            "pAge": round(float(ols.t_stat[5][1]), 4),
            "betaDensity": round(float(ols.betas[6, 0]), 3),
            "pDensity": round(float(ols.t_stat[6][1]), 4),
            "adjR2": round(float(ols.ar2), 3),
            "aic": round(float(ols.aic), 1),
            "maxVif": round(float(max(vifs)), 2),
            "residMoranI": round(float(ols.moran_res[0]), 3),
            "residMoranP": round(float(ols.moran_res[2]), 4),
            "koenkerBpP": round(koenker_p, 4),
        },
        "sem": {
            "betaMm": round(float(sem.betas[1, 0]), 3),
            "seMm": round(float(sem.std_err[1]), 3),
            "pMm": round(float(sem.z_stat[1][1]), 4),
            "betaImpr": round(float(sem.betas[2, 0]), 3),
            "seImpr": round(float(sem.std_err[2]), 3),
            "pImpr": round(float(sem.z_stat[2][1]), 4),
            "betaApt": round(float(sem.betas[3, 0]), 3),
            "seApt": round(float(sem.std_err[3]), 3),
            "pApt": round(float(sem.z_stat[3][1]), 4),
            "betaPre311": round(float(sem.betas[4, 0]), 3),
            "pPre311": round(float(sem.z_stat[4][1]), 4),
            "betaAge": round(float(sem.betas[5, 0]), 3),
            "pAge": round(float(sem.z_stat[5][1]), 4),
            "betaDensity": round(float(sem.betas[6, 0]), 3),
            "pDensity": round(float(sem.z_stat[6][1]), 4),
            "lambda": round(float(sem.betas[-1, 0]), 3),
            "lambdaP": round(float(sem.z_stat[-1][1]), 4),
            "lrP": round(lr_p, 4),
            "adjR2": round(float(adj_r2_sem), 3),
            "aic": round(float(sem.aic), 1),
            "residMoranI": round(float(sem_m.I), 3),
            "residMoranP": round(float(sem_m.p_norm), 4),
        },
    }
    if gwr_res_obj is not None:
        entry["gwr"] = gwr_res_obj["summary"]

    gwr_std_res = (
        gwr_res_obj["residuals"] / max(1e-9, float(np.std(gwr_res_obj["residuals"])))
        if gwr_res_obj is not None
        else np.zeros(n_obs)
    )

    per_comm_gwr = {}
    if gwr_res_obj is not None:
        for idx, code in enumerate(df_sub["comm_code"].tolist()):
            per_comm_gwr[code] = {
                "localBetaMm": round(float(gwr_res_obj["localBetas"][idx, 1]), 3),
                "localBetaPre311": round(float(gwr_res_obj["localBetas"][idx, 4]), 3),
                "localBetaDensity": round(float(gwr_res_obj["localBetas"][idx, 6]), 3),
                "localR2": round(float(gwr_res_obj["localR2"][idx]), 3),
                "olsStdResid": round(float(ols_std_res[idx]), 2),
                "gwrStdResid": round(float(gwr_std_res[idx]), 2),
            }

    scatter_pts = []
    for idx, row in df_sub.iterrows():
        scatter_pts.append({
            "commCode": str(row["comm_code"]),
            "name": str(row["name"]).title(),
            "stratum": str(row["stratum"]),
            "isEstablished": bool(int(row["is_established"]) == 1),
            "zInfill": round(float(x_mm_z[idx]), 3),
            "zOutcome": round(float(y_z[idx]), 3),
        })

    return entry, per_comm_gwr, scatter_pts


def main():
    if SEED_PATH.exists():
        legacy_extract = json.loads(gzip.decompress(SEED_PATH.read_bytes()).decode("utf-8"))
    else:
        old_gz = subprocess.check_output(
            ["git", "-C", str(REPO_ROOT), "show", "HEAD:public/data/calgary-snapshot.json.gz"]
        )
        old_snap = json.loads(gzip.decompress(old_gz).decode("utf-8"))
        legacy_extract = extract_nonres_and_dev_series(old_snap)
        legacy_extract["latestDevPermitDate"] = old_snap["meta"]["latestDevPermitDate"]

    master = pd.read_csv(RETHINK_DATA / "communities_master.csv").sort_values("comm_code").reset_index(drop=True)
    panel = pd.read_csv(RETHINK_DATA / "community_quarter_panel.csv").sort_values(["comm_code", "t_idx"]).reset_index(drop=True)
    m311 = pd.read_csv(RETHINK_DATA / "community_monthly_311.csv")
    pts = pd.read_csv(RETHINK_DATA / "completed_permits_points.csv")
    audit = json.loads((RETHINK_DATA / "audit_summary.json").read_text(encoding="utf-8"))
    adj = json.loads((RETHINK_DATA / "adjacency_weights.json").read_text(encoding="utf-8"))
    geo = json.loads((RETHINK_DATA / "communities_218.geojson").read_text(encoding="utf-8"))
    exp01 = json.loads((RETHINK_EXP / "exp01_cluster_results.json").read_text(encoding="utf-8"))

    # Normalize all post-enactment housing completion rates by policy_parcels_2025 (matching postRates)
    denom_pol = master["policy_parcels_2025"].clip(lower=1).astype(float)
    pol_cols = {
        "post24_mm_pol1k": master["post24_comp_mm_ground"].astype(float) / denom_pol * 1000.0,
        "post24_impr_pol1k": master["post24_comp_suite_impr"].astype(float) / denom_pol * 1000.0,
        "post24_apt_pol1k": master["post24_comp_apt"].astype(float) / denom_pol * 1000.0,
        "post24_row_pol1k": master["post24_comp_rowhouse_th"].astype(float) / denom_pol * 1000.0,
        "post24_two_pol1k": master["post24_comp_two_family"].astype(float) / denom_pol * 1000.0,
        "pw_mm_pol1k": master["pw_comp_all_mm_ground"].astype(float) / denom_pol * 1000.0,
    }
    master = pd.concat([master, pd.DataFrame(pol_cols, index=master.index)], axis=1)

    # 1. Supply Lifecycle (5 typologies, policy-window application cohort applied Aug 6, 2024 - Aug 4, 2026)
    pw_pre_mm = int(master["pw_comp_prerepeal_mm_ground"].sum())
    pw_post_mm = int(master["pw_comp_postrepeal_mm_ground"].sum())
    pw_pre_row = int(master["pw_comp_prerepeal_rowhouse_th"].sum())
    pw_post_row = int(master["pw_comp_postrepeal_rowhouse_th"].sum())
    pw_pre_two = int(master["pw_comp_prerepeal_two_family"].sum())
    pw_post_two = int(master["pw_comp_postrepeal_two_family"].sum())
    pw_pre_other_mm = pw_pre_mm - pw_pre_row - pw_pre_two
    pw_post_other_mm = pw_post_mm - pw_post_row - pw_post_two
    pw_pre_impr = int(master["pw_comp_prerepeal_suite_impr"].sum())
    pw_post_impr = int(master["pw_comp_postrepeal_suite_impr"].sum())
    pw_pre_apt = int(master["pw_comp_prerepeal_apt"].sum())
    pw_post_apt = int(master["pw_comp_postrepeal_apt"].sum())

    pipe_mm = int(master["pipe_now_mm_ground"].sum())
    pipe_row = int(master["pipe_now_rowhouse_th"].sum())
    pipe_two = int(master["pipe_now_two_family"].sum())
    pipe_other_mm = pipe_mm - pipe_row - pipe_two
    pipe_impr = int(master["pipe_now_suite_impr"].sum())
    pipe_apt = int(master["pipe_now_apt"].sum())

    curves = audit["ipcw_historical_curves"]
    lifecycle = [
        {
            "key": "rowhouse_th",
            "label": "Rowhouse & Townhouse",
            "group": "Density Units (Primary)",
            "preRepealUnits": pw_pre_row,
            "postRepealUnits": pw_post_row,
            "completedTotal": pw_pre_row + pw_post_row,
            "postRepealPct": round(100.0 * pw_post_row / max(1, pw_pre_row + pw_post_row), 1),
            "activePipelineUnits": pipe_row,
            "medianBuildDays": int(round(0.5 * (curves["rowhouse"]["median_days"] + curves["townhouse"]["median_days"]))),
        },
        {
            "key": "two_family",
            "label": "Two-Family Semi-Detached",
            "group": "Density Units (Primary)",
            "preRepealUnits": pw_pre_two,
            "postRepealUnits": pw_post_two,
            "completedTotal": pw_pre_two + pw_post_two,
            "postRepealPct": round(100.0 * pw_post_two / max(1, pw_pre_two + pw_post_two), 1),
            "activePipelineUnits": pipe_two,
            "medianBuildDays": int(curves["two_family"]["median_days"]),
        },
        {
            "key": "other_mm",
            "label": "Triplex/Fourplex, New & Backyard Suites",
            "group": "Density Units (Primary)",
            "preRepealUnits": pw_pre_other_mm,
            "postRepealUnits": pw_post_other_mm,
            "completedTotal": pw_pre_other_mm + pw_post_other_mm,
            "postRepealPct": round(100.0 * pw_post_other_mm / max(1, pw_pre_other_mm + pw_post_other_mm), 1),
            "activePipelineUnits": pipe_other_mm,
            "medianBuildDays": int(curves["secondary_suite_new"]["median_days"]),
        },
        {
            "key": "suite_impr",
            "label": "Improvement Basement Suites",
            "group": "Interior Retrofit Control",
            "preRepealUnits": pw_pre_impr,
            "postRepealUnits": pw_post_impr,
            "completedTotal": pw_pre_impr + pw_post_impr,
            "postRepealPct": round(100.0 * pw_post_impr / max(1, pw_pre_impr + pw_post_impr), 1),
            "activePipelineUnits": pipe_impr,
            "medianBuildDays": int(curves["secondary_suite_impr"]["median_days"]),
        },
        {
            "key": "apartment",
            "label": "Multi-Storey Apartments (Control)",
            "group": "Apartment Control",
            "preRepealUnits": pw_pre_apt,
            "postRepealUnits": pw_post_apt,
            "completedTotal": pw_pre_apt + pw_post_apt,
            "postRepealPct": round(100.0 * pw_post_apt / max(1, pw_pre_apt + pw_post_apt), 1),
            "activePipelineUnits": pipe_apt,
            "medianBuildDays": int(curves["apartment"]["median_days"]),
        },
    ]

    pw_non_sfd_comp = pw_pre_mm + pw_post_mm + pw_pre_impr + pw_post_impr + pw_pre_apt + pw_post_apt
    pw_non_sfd_post = pw_post_mm + pw_post_impr + pw_post_apt
    pipe_non_sfd = pipe_mm + pipe_impr + pipe_apt

    # 2. Physical 311 Breakdown (exact 981,493 total across 218 residential communities;
    #    Pre-policy = 2022-01..2024-07; Post-enactment = 2024-08..2026-12-03 incl. partial Dec 1-3 so Pre + Post == Total)
    tot_22p = audit["counts"]["c311_2022_plus_by_cat_res218"]
    grand_22p = int(tot_22p["total"])
    m311_post = m311[m311["ym"] >= "2024-08"]
    post_full_sums = m311_post[["total", "wats", "wats_core", "roads", "wrs", "wrs_ex_new_carts", "wrs_new_carts", "trees"]].sum()
    cats_meta = [
        ("roads", "Streets, Potholes & Sidewalks", "Roads - *", False),
        ("wrs_ex_new_carts", "Waste & Recycling: Operational Complaints", "WRS - * (ex-New Carts)", False),
        ("wrs_new_carts", "Waste & Recycling: New Service Carts*", "WRS - New Service - Carts (Move-In Control)", True),
        ("wats_core", "Water & Sewer: Physical Pipe Core", "WATS - Water Main / Sewer / Drainage", False),
        ("wats_other", "Water & Sewer: Routine / Hydrant / Billing", "WATS - Non-Failure Service Calls", False),
        ("trees", "Street & Boulevard Trees", "Parks - Tree *", False),
    ]
    pre_sum = lambda col: int(master[col].sum())
    cat_counts_map = {
        "roads": (pre_sum("c311_pre31m_roads"), int(post_full_sums["roads"]), int(tot_22p["roads"])),
        "wrs_ex_new_carts": (pre_sum("c311_pre31m_wrs_ex_new_carts"), int(post_full_sums["wrs_ex_new_carts"]), int(tot_22p["wrs_ex_new_carts"])),
        "wrs_new_carts": (pre_sum("c311_pre31m_wrs_new_carts"), int(post_full_sums["wrs_new_carts"]), int(tot_22p["wrs_new_carts"])),
        "wats_core": (pre_sum("c311_pre31m_wats_core"), int(post_full_sums["wats_core"]), int(tot_22p["wats_core"])),
        "wats_other": (
            pre_sum("c311_pre31m_wats") - pre_sum("c311_pre31m_wats_core"),
            int(post_full_sums["wats"] - post_full_sums["wats_core"]),
            int(tot_22p["wats"] - tot_22p["wats_core"]),
        ),
        "trees": (pre_sum("c311_pre31m_trees"), int(post_full_sums["trees"]), int(tot_22p["trees"])),
    }
    c311_breakdown = []
    for key, label, hint, is_ctrl in cats_meta:
        pre_c, post_c, tot_c = cat_counts_map[key]
        assert pre_c + post_c == tot_c, f"311 breakdown mismatch on {key}: {pre_c}+{post_c}!={tot_c}"
        c311_breakdown.append({
            "key": key,
            "label": label,
            "prefixHint": hint,
            "prePolicyCount": pre_c,
            "postEnactmentCount": post_c,
            "totalCount": tot_c,
            "pctShare": round(100.0 * tot_c / max(1, grand_22p), 1),
            "isPositiveControl": is_ctrl,
        })

    # 3. Strata DataFrames
    est_df = master[master["is_established"] == 1].sort_values("comm_code").reset_index(drop=True)
    all_clean_df = master[master["low_pre23_denom"] == 0].sort_values("comm_code").reset_index(drop=True)
    est_rcg_df = master[master["stratum"] == "established_rcg"].sort_values("comm_code").reset_index(drop=True)
    gf_all_df = master[master["is_greenfield"] == 1].sort_values("comm_code").reset_index(drop=True)
    gf_clean_df = master[(master["is_greenfield"] == 1) & (master["low_pre23_denom"] == 0)].sort_values("comm_code").reset_index(drop=True)

    # 4. HDBSCAN Point Clustering (slimmed payload keeping exact fields used by HdbscanClusterVisual.tsx)
    est_set = set(est_df["comm_code"].tolist())
    pts_est = pts[(pts["comm_code"].isin(est_set)) & (pts["is_mm_ground"] == 1) & (pts["comp_period"] != "pre_policy")].copy().reset_index(drop=True)
    pts_all = pts[(pts["in_res218"] == 1) & (pts["is_mm_ground"] == 1) & (pts["comp_period"] != "pre_policy")].copy().reset_index(drop=True)

    hdb_est_labels = HDBSCAN(min_cluster_size=5, min_samples=3, metric="euclidean").fit_predict(pts_est[["utm_E", "utm_N"]].values)
    hdb_all_labels = HDBSCAN(min_cluster_size=5, min_samples=3, metric="euclidean").fit_predict(pts_all[["utm_E", "utm_N"]].values)
    pts_all["hdb_city"] = hdb_all_labels
    est_label_map = dict(zip(pts_est["permitnum"], hdb_est_labels))

    hdbscan_points = []
    for _, row in pts_all.iterrows():
        pnum = str(row["permitnum"])
        in_est = str(row["comm_code"]) in est_set
        cid = int(est_label_map[pnum]) if in_est else int(row["hdb_city"])
        city_cid = int(row["hdb_city"])
        hdbscan_points.append({
            "id": pnum,
            "lng": round(float(row["lon"]), 5),
            "lat": round(float(row["lat"]), 5),
            "commCode": str(row["comm_code"]),
            "stratumGroup": "established" if in_est else "greenfield",
            "isClustered": cid >= 0,
            "isCityClustered": city_cid >= 0,
            "units": int(row["housingunits"]),
        })

    # 5. Bivariate LISA on Established N=176 using ln(1 + post24_mm_pol1k) consistently with Stage B
    w_est = build_w_connected(adj["established176"]["queen_strict"], est_df)
    w_all_clean = build_w_connected(adj["res218"]["queen_connected"], all_clean_df)
    w_rcg = build_w_connected(adj["established_rcg"]["queen_strict"], est_rcg_df)
    w_gf = build_knn_w(gf_clean_df, k=6)

    outcome_cats = ["total", "wats_core", "roads", "wrs_ex_new_carts", "wrs_new_carts", "trees"]
    lisa_by_comm = {c: {} for c in est_df["comm_code"].tolist()}
    lisa_summary = {}
    lisa_top_names = {}
    x_log_mm = np.log1p(est_df["post24_mm_pol1k"].values.astype(float))
    q_code_map = {1: "HH", 2: "LH", 3: "LL", 4: "HL"}

    for cat in outcome_cats:
        delta_y = (
            np.log1p(est_df[f"rate311_post28m_{cat}"].values.astype(float))
            - np.log1p(est_df[f"rate311_pre31m_{cat}"].values.astype(float))
        )
        wy = libpysal.weights.lag_spatial(w_est, delta_y)
        np.random.seed(42)
        bv = Moran_Local_BV(x_log_mm, delta_y, w_est, permutations=999)
        p_sim = bv.p_sim
        n_lisa = len(p_sim)
        order = np.argsort(p_sim)
        ranks = np.empty_like(order)
        ranks[order] = np.arange(1, n_lisa + 1)
        p_fdr_raw = np.minimum(1.0, p_sim * n_lisa / ranks)
        p_fdr_sorted = np.minimum.accumulate(p_fdr_raw[order][::-1])[::-1]
        p_fdr_adj = np.empty_like(p_fdr_raw)
        p_fdr_adj[order] = p_fdr_sorted

        counts = {"HH": 0, "HL": 0, "LH": 0, "LL": 0, "NS": 0}
        hh_list, hl_list = [], []
        for i, code in enumerate(est_df["comm_code"].tolist()):
            sig = bool(p_sim[i] < 0.05)
            quad = q_code_map.get(int(bv.q[i]), "NS") if sig else "NS"
            counts[quad] += 1
            if quad == "HH":
                hh_list.append((float(x_log_mm[i]), str(est_df.loc[i, "name"]).title()))
            elif quad == "HL":
                hl_list.append((float(x_log_mm[i]), str(est_df.loc[i, "name"]).title()))
            lisa_by_comm[code][cat] = {
                "q": quad,
                "p": round(float(p_sim[i]), 3),
                "pFdr": round(float(p_fdr_adj[i]), 3),
                "lagDelta": round(float(wy[i]), 3),
                "delta": round(float(delta_y[i]), 3),
            }
        lisa_summary[cat] = counts
        lisa_top_names[cat] = {
            "HH": [nm for _, nm in sorted(hh_list, reverse=True)],
            "HL": [nm for _, nm in sorted(hl_list, reverse=True)],
        }

    # 6. Per-Community Seasonal + Linear Trend Residualized CCF (19 complete quarters: t_idx 0..18, lags -4..+4)
    ccf_cats = ["wrs_new_carts", "wats_core", "roads", "wrs_ex_new_carts", "trees"]
    lag_range = list(range(-4, 5))
    panel_19 = panel[panel["t_idx"] < 19].copy()
    comm_lag_r = {c: {} for c in master["comm_code"].tolist()}
    comm_lag_r_raw = {c: {} for c in master["comm_code"].tolist()}
    for code, grp in panel_19.groupby("comm_code"):
        grp = grp.sort_values("t_idx")
        t_vec = grp["t_idx"].values.astype(float)
        q_vec = grp["q_num"].values.astype(int)
        comp_rate = (grp["comp_mm_ground"].values.astype(float) / np.maximum(1.0, grp["parcels_yr"].values.astype(float))) * 1000.0
        dx = residualize_seasonal_linear(comp_rate, t_vec, q_vec)
        for cat in ccf_cats:
            dy = residualize_seasonal_linear(grp[f"rate311_{cat}"].values.astype(float), t_vec, q_vec)
            raw_rs = [lagged_pearson(dx, dy, k) for k in lag_range]
            comm_lag_r_raw[str(code)][cat] = raw_rs
            comm_lag_r[str(code)][cat] = [round(r, 3) for r in raw_rs]

    # 7. Quarterly Series (20 quarters: 2022 Q1..2026 Q4) for Visual 2
    quarters = sorted(panel[["t_idx", "quarter"]].drop_duplicates().sort_values("t_idx")["quarter"].tolist())
    comp_est_q = []
    comp_gf_q = []
    comp_all_q = []
    phys311_q = []
    carts_est_q = []
    carts_gf_q = []
    carts_all_q = []
    for t_i in range(len(quarters)):
        sub_all = panel[panel["t_idx"] == t_i]
        sub_est = sub_all[sub_all["is_established"] == 1]
        sub_gf = sub_all[sub_all["is_greenfield"] == 1]
        # Quarterly completions per 1k parcels (pro-rated by quarter exposure)
        comp_est_q.append(round(float(sub_est["comp_mm_ground"].sum() / max(1.0, sub_est["exposure_parcel_quarters"].sum()) * 1000.0), 2))
        comp_gf_q.append(round(float(sub_gf["comp_mm_ground"].sum() / max(1.0, sub_gf["exposure_parcel_quarters"].sum()) * 1000.0), 2))
        comp_all_q.append(round(float(sub_all["comp_mm_ground"].sum() / max(1.0, sub_all["exposure_parcel_quarters"].sum()) * 1000.0), 2))
        # Annualized 311 per 1k parcels
        days_311 = float(sub_all["days_observed_311"].iloc[0])
        ann_scale = 365.25 / max(1.0, days_311)
        phys311_q.append(round(float(sub_all["c311_total"].sum() / max(1.0, sub_all["parcels_yr"].sum()) * 1000.0 * ann_scale), 1))
        carts_est_q.append(round(float(sub_est["c311_wrs_new_carts"].sum() / max(1.0, sub_est["parcels_yr"].sum()) * 1000.0 * ann_scale), 2))
        carts_gf_q.append(round(float(sub_gf["c311_wrs_new_carts"].sum() / max(1.0, sub_gf["parcels_yr"].sum()) * 1000.0 * ann_scale), 2))
        carts_all_q.append(round(float(sub_all["c311_wrs_new_carts"].sum() / max(1.0, sub_all["parcels_yr"].sum()) * 1000.0 * ann_scale), 2))

    # 8. Regressions + AICc-selected GWR + Scatter across strata (including GWR on establishedRcg146!)
    regressions_out = {"established176": {}, "allClean212": {}, "establishedRcg146": {}, "greenfield36": {}}
    scatter_out = {"established176": {}, "allClean212": {}}
    gwr_comm = {
        "established176": {c: {} for c in est_df["comm_code"].tolist()},
        "establishedRcg146": {c: {} for c in est_rcg_df["comm_code"].tolist()},
        "allClean212": {c: {} for c in all_clean_df["comm_code"].tolist()},
    }

    for cat in outcome_cats:
        e176, g176, s176 = run_ancova_bundle(est_df, w_est, cat, compute_gwr=True)
        regressions_out["established176"][cat] = e176
        scatter_out["established176"][cat] = s176
        for code, gvals in g176.items():
            gwr_comm["established176"][code][cat] = gvals

        e212, g212, s212 = run_ancova_bundle(all_clean_df, w_all_clean, cat, compute_gwr=True)
        regressions_out["allClean212"][cat] = e212
        scatter_out["allClean212"][cat] = s212
        for code, gvals in g212.items():
            gwr_comm["allClean212"][code][cat] = gvals

        e146, g146, _ = run_ancova_bundle(est_rcg_df, w_rcg, cat, compute_gwr=True)
        regressions_out["establishedRcg146"][cat] = e146
        for code, gvals in g146.items():
            gwr_comm["establishedRcg146"][code][cat] = gvals

        e36, _, _ = run_ancova_bundle(gf_clean_df, w_gf, cat, compute_gwr=False)
        regressions_out["greenfield36"][cat] = e36

    # 9. Community Polygons + Metrics (N=218, unified post-enactment completions / policy_parcels_2025)
    try:
        from shapely.geometry import shape
        has_shapely = True
    except ImportError:
        has_shapely = False

    geo_by_code = {}
    for feat in geo["features"]:
        code = feat["properties"]["comm_code"]
        geom = feat["geometry"]
        if has_shapely:
            shp = shape(geom).simplify(0.00012, preserve_topology=True)
            geom = json.loads(json.dumps(shp.__geo_interface__))
        geom["coordinates"] = round_coords(geom["coordinates"], 5)
        geo_by_code[code] = geom

    communities_out = []
    for _, row in master.iterrows():
        code = str(row["comm_code"])
        geom = geo_by_code[code]
        pre_rates = {cat: round(float(row[f"rate311_pre31m_{cat}"]), 1) for cat in outcome_cats}
        post_rates = {cat: round(float(row[f"rate311_post28m_{cat}"]), 1) for cat in outcome_cats}
        communities_out.append({
            "commCode": code,
            "name": str(row["name"]).title(),
            "sector": str(row["sector"]).title(),
            "stratum": str(row["stratum"]),
            "isEstablished": bool(int(row["is_established"]) == 1),
            "isRcgBlanket": bool(int(row["is_rcg_blanket"]) == 1),
            "isClean": bool(int(row["low_pre23_denom"]) == 0),
            "policyParcels": int(row["policy_parcels_2025"]),
            "preParcels": int(row["pre_parcels_2023"]),
            "medianBuildAge": int(row["median_building_age_2026"]),
            "grossDensityPerHa": round(float(row["dwelling_density_per_ha"]), 2),
            "pctRcg2026": round(float(row["pct_rcg_2026"]), 1),
            "pctRg2026": round(float(row["pct_rg_2026"]), 1),
            "pwMmUnits": int(round(float(row["post24_comp_mm_ground"]))),
            "pwMmPer1k": round(float(row["post24_mm_pol1k"]), 2),
            "pwImprUnits": int(round(float(row["post24_comp_suite_impr"]))),
            "pwImprPer1k": round(float(row["post24_impr_pol1k"]), 2),
            "pwAptUnits": int(round(float(row["post24_comp_apt"]))),
            "pwAptPer1k": round(float(row["post24_apt_pol1k"]), 2),
            "pwCohortMmUnits": int(round(float(row["pw_comp_all_mm_ground"]))),
            "pwCohortMmPer1k": round(float(row["pw_mm_pol1k"]), 2),
            "preRates": pre_rates,
            "postRates": post_rates,
            "lisa": lisa_by_comm.get(code, {}),
            "commLagR": comm_lag_r.get(code, {}),
            "gwrEst": gwr_comm["established176"].get(code, {}),
            "gwrRcg": gwr_comm["establishedRcg146"].get(code, {}),
            "gwrAll": gwr_comm["allClean212"].get(code, {}),
            "geometry": geom,
        })

    # 10. Partial Spearman Matrix (Est N=176, post-enactment completions / policy_parcels_2025)
    spearman_rows = [
        ("mm_ground", "Density Units (Primary)", "post24_mm_pol1k"),
        ("rowhouse_th", "Rowhouse & Townhouse", "post24_row_pol1k"),
        ("two_family", "Two-Family Semi-Detached", "post24_two_pol1k"),
        ("suite_impr", "Improvement Basement Suites", "post24_impr_pol1k"),
        ("apartment", "Apartments (Control)", "post24_apt_pol1k"),
    ]
    age_est = est_df["median_building_age_2026"].values.astype(float)
    dens_est = est_df["dwelling_density_per_ha"].values.astype(float)
    partial_spearman_out = []
    for rkey, rlabel, xcol in spearman_rows:
        x_vals = est_df[xcol].values.astype(float)
        cells = {}
        for cat in outcome_cats:
            pre_r = np.log1p(est_df[f"rate311_pre31m_{cat}"].values.astype(float))
            post_r = np.log1p(est_df[f"rate311_post28m_{cat}"].values.astype(float))
            rho, pval = partial_spearman(x_vals, post_r - pre_r, [age_est, dens_est, pre_r])
            cells[cat] = {"rho": rho, "p": pval}
        partial_spearman_out.append({"key": rkey, "label": rlabel, "cells": cells})

    # 11. Aggregate CCF Series (-4Q..+4Q) computed directly from Established N=176 commLagR vectors
    est_codes = est_df["comm_code"].tolist()
    ccf_out = {}
    for cat in ccf_cats:
        series = []
        for k_idx, k in enumerate(lag_range):
            r_vals = np.array([comm_lag_r_raw[c][cat][k_idx] for c in est_codes], dtype=float)
            r_mean = float(np.mean(r_vals))
            z_vals = np.arctanh(np.clip(r_vals, -0.995, 0.995))
            z_mean = float(np.arctanh(np.clip(r_mean, -0.995, 0.995)))
            z_se = float(np.std(z_vals, ddof=1) / math.sqrt(len(r_vals)))
            ci_lo = math.tanh(z_mean - 1.96 * z_se)
            ci_hi = math.tanh(z_mean + 1.96 * z_se)
            _, p_val = stats.ttest_1samp(r_vals, 0.0)
            series.append({
                "lag": k,
                "r": round(r_mean, 4),
                "ciLo": round(float(ci_lo), 4),
                "ciHi": round(float(ci_hi), 4),
                "p": round(float(p_val), 4),
            })
        ccf_out[cat] = series

    # 12. Residential Masking Mean Metrics (Community-level, policy_parcels_2025 denom, excluding 6 nascent subdivisions)
    masked_mean_mm = round(float(all_clean_df["post24_mm_pol1k"].mean()), 2)
    n_nonres = len(legacy_extract["nonResidentialPolygons"])
    unmasked_mean_mm = round(float(all_clean_df["post24_mm_pol1k"].sum() / (len(all_clean_df) + n_nonres)), 2)

    hdb_est_stats = exp01["pillar1A_point_clustering"]["established_mm_post24_hdbscan"]
    hdb_all_stats = exp01["pillar1A_point_clustering"]["citywide_res218_mm_post24_hdbscan"]

    post24_est_mm = int(round(float(est_df["post24_comp_mm_ground"].sum())))
    post24_gf_mm = int(round(float(gf_all_df["post24_comp_mm_ground"].sum())))
    post24_city_mm = int(round(float(master["post24_comp_mm_ground"].sum())))

    bundle = {
        "meta": {
            "syncedAt": "2026-12-04T00:00:00Z",
            "latestDevPermitDate": legacy_extract["latestDevPermitDate"],
            "latestBldgDate": audit["cutoffs"]["bp_max_date"],
            "latest311Date": audit["cutoffs"]["311_max_date"],
            "enactmentDate": audit["cutoffs"]["enactment_date"],
            "repealDate": audit["cutoffs"]["repeal_date"],
            "totalDevPermits": legacy_extract["totalDevPermits"],
            "completedPermitsTotal": int(audit["counts"]["completed_permits_res218"]),
            "completedUnitsTotal": int(audit["counts"]["completed_units_res218"]),
            "pwCompletedNonSfdUnits": pw_non_sfd_comp,
            "pwCompletedMmUnits": pw_pre_mm + pw_post_mm,
            "pwCompletedImprSuiteUnits": pw_pre_impr + pw_post_impr,
            "pwCompletedAptUnits": pw_pre_apt + pw_post_apt,
            "pwPostRepealNonSfdUnits": pw_non_sfd_post,
            "pwPostRepealPct": round(100.0 * pw_non_sfd_post / max(1, pw_non_sfd_comp), 1),
            "activePipelineNonSfdUnits": pipe_non_sfd,
            "estPwMmUnits": int(round(float(est_df["pw_comp_all_mm_ground"].sum()))),
            "gfPwMmUnits": int(round(float(gf_all_df["pw_comp_all_mm_ground"].sum()))),
            "stageACohortDefinition": "post24_all_occupied_completions_policy_parcels_2025",
            "post24CompletedMmUnits": post24_city_mm,
            "estPost24MmUnits": post24_est_mm,
            "gfPost24MmUnits": post24_gf_mm,
            "post24CompletedImprSuiteUnits": int(round(float(master["post24_comp_suite_impr"].sum()))),
            "post24CompletedAptUnits": int(round(float(master["post24_comp_apt"].sum()))),
            "total311Requests": grand_22p,
            "excludedNonRes311": int(audit["counts"]["c311_2022_plus_excluded_non_res218"]),
            "prePolicyParcelTotal": int(master["pre_parcels_2023"].sum()),
            "totalResidentialParcels": int(master["re_parcels_2026"].sum()),
            "totalMunicipalAreas": len(master) + n_nonres,
            "residentialCommunitiesCount": len(master),
            "maskedOutCommunitiesCount": n_nonres,
            "establishedCount": int(len(est_df)),
            "establishedRcgCount": int(len(est_rcg_df)),
            "greenfieldCount": int(len(gf_all_df)),
            "greenfieldCleanCount": int(len(gf_clean_df)),
            "allCleanCount": int(len(all_clean_df)),
            "unmaskedMeanMmPer1k": unmasked_mean_mm,
            "maskedMeanMmPer1k": masked_mean_mm,
            "hdbscanEstClusters": int(hdb_est_stats["n_clusters"]),
            "hdbscanEstPermits": int(hdb_est_stats["total_permits"]),
            "hdbscanEstUnits": int(hdb_est_stats["total_units"]),
            "hdbscanEstClusteredUnitPct": round(100.0 * float(hdb_est_stats["clustered_unit_share"]), 1),
            "hdbscanCityClusters": int(hdb_all_stats["n_clusters"]),
            "hdbscanCityPermits": int(hdb_all_stats["total_permits"]),
            "hdbscanCityUnits": int(hdb_all_stats["total_units"]),
            "hdbscanCityClusteredUnitPct": round(100.0 * float(hdb_all_stats["clustered_unit_share"]), 1),
            "quarters": quarters,
            "enactmentQuarterIdx": 10,
            "repealQuarterIdx": 18,
            "bounds": [[-114.316, 50.842], [-113.860, 51.215]],
        },
        "category311Breakdown": c311_breakdown,
        "lifecycle": lifecycle,
        "quarterlySeries": {
            "devPermitsPer1k": legacy_extract["devPermitsPer1k"],
            "completedMmEstPer1k": comp_est_q,
            "completedMmGfPer1k": comp_gf_q,
            "completedMmAllPer1k": comp_all_q,
            "phys311Per1k": phys311_q,
            "carts311EstPer1k": carts_est_q,
            "carts311GfPer1k": carts_gf_q,
            "carts311AllPer1k": carts_all_q,
        },
        "nonResidentialPolygons": legacy_extract["nonResidentialPolygons"],
        "communities": communities_out,
        "hdbscanPoints": hdbscan_points,
        "lisaSummary": lisa_summary,
        "partialSpearman": partial_spearman_out,
        "ccfSeries": ccf_out,
        "regressions": regressions_out,
        "scatterPoints": scatter_out,
    }

    raw_json = json.dumps(bundle, separators=(",", ":"))
    gz_bytes = gzip.compress(raw_json.encode("utf-8"), compresslevel=9)
    OUT_PUBLIC.write_bytes(gz_bytes)

    print(f"WROTE {OUT_PUBLIC} ({len(gz_bytes)/1024:.1f} KB gzipped; {len(raw_json)/1024:.1f} KB raw)")
    print("META:", json.dumps(bundle["meta"], indent=2))
    print("CATEGORY_311_BREAKDOWN:", json.dumps(c311_breakdown, indent=2))
    print("LISA_SUMMARY:", json.dumps(lisa_summary))
    print("LISA_TOP_NAMES:", json.dumps(lisa_top_names, indent=2))
    print("CCF_SERIES:", json.dumps(ccf_out))
    print("PARTIAL_SPEARMAN:", json.dumps(partial_spearman_out))
    for strat in ["established176", "establishedRcg146", "allClean212", "greenfield36"]:
        print(f"=== REGRESSIONS ({strat}) ===")
        for cat in outcome_cats:
            r = regressions_out[strat][cat]
            g = r.get("gwr", {})
            g_str = (
                f" | GWR(k={g['bandwidth']}) mean={g['betaMmMean']:+.3f} [{g['betaMmMin']:+.3f}..{g['betaMmMax']:+.3f}] R2={g['adjR2']:.3f} AICc={g['aicc']:.1f} MI={g['residMoranI']:+.3f}(p={g['residMoranP']:.3f})"
                if g
                else ""
            )
            print(
                f"  {cat:18s} | Biv={r['bivariate']['betaMm']:+.3f}(p={r['bivariate']['pMm']:.4f}) | "
                f"Ctrl={r['controlsOnly']['betaMm']:+.3f}(p={r['controlsOnly']['pMm']:.4f},R2={r['controlsOnly']['adjR2']:.3f},Age={r['controlsOnly']['betaAge']:+.3f}) | "
                f"OLS={r['ols']['betaMm']:+.3f}(p={r['ols']['pMm']:.4f},hc3P={r['ols']['pMmHc3']:.4f},R2={r['ols']['adjR2']:.3f},AIC={r['ols']['aic']:.1f},VIF={r['ols']['maxVif']},MI={r['ols']['residMoranI']:+.3f}[p={r['ols']['residMoranP']:.4f}],BP_p={r['ols']['koenkerBpP']:.4f}) | "
                f"SEM={r['sem']['betaMm']:+.3f}(p={r['sem']['pMm']:.4f},lam={r['sem']['lambda']:.3f}[lrP={r['sem']['lrP']:.4f}],R2={r['sem']['adjR2']:.3f},AIC={r['sem']['aic']:.1f},MI={r['sem']['residMoranI']:+.3f}[p={r['sem']['residMoranP']:.4f}])"
                + g_str
            )


if __name__ == "__main__":
    main()
