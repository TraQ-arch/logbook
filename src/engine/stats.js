// Small statistics helpers, matching the reference simulations (numpy "linear" quantiles).

export const median = xs => {
  if (!xs.length) return null;
  const a = [...xs].sort((p, q) => p - q), m = a.length >> 1;
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
};

export const quantile = (xs, q) => {
  if (!xs.length) return null;
  const a = [...xs].sort((p, r) => p - r), h = (a.length - 1) * q, lo = Math.floor(h);
  return lo + 1 < a.length ? a[lo] + (h - lo) * (a[lo + 1] - a[lo]) : a[lo];
};

export const mean = xs => (xs.length ? xs.reduce((p, q) => p + q, 0) / xs.length : null);
export const clamp = (x, lo = 0, hi = 10) => Math.max(lo, Math.min(hi, x));
export const round1 = x => Math.round(x * 10) / 10;

// Ordinary least squares for y ~ X (X rows include the intercept column). Returns coefficients or null.
export function leastSquares(X, y) {
  const n = X[0]?.length; if (!n || X.length < n) return null;
  const A = Array.from({ length: n }, () => Array(n + 1).fill(0));
  X.forEach((row, i) => { for (let r = 0; r < n; r++) { for (let c = 0; c < n; c++) A[r][c] += row[r] * row[c]; A[r][n] += row[r] * y[i]; } });
  for (let c = 0; c < n; c++) {
    let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    if (Math.abs(A[p][c]) < 1e-12) return null;
    [A[c], A[p]] = [A[p], A[c]];
    for (let r = 0; r < n; r++) if (r !== c) { const f = A[r][c] / A[c][c]; for (let k = c; k <= n; k++) A[r][k] -= f * A[c][k]; }
  }
  return A.map((row, i) => row[n] / row[i]);
}
