// SCORE — composition conditions and mathematical definitions.
// Shared by main.js (drawing) and processor.js (audio). No DOM, no Web Audio here.

// ---- Author's choices (primary parameters) ----
export const k = 4;                         // period span in octaves
export const TAU_US = 500000;              // τ = 0.5 s, in microseconds
export const n = 11;
export const m = 2;
export const START_MS = Date.UTC(2027, 0, 1, 0, 0, 0);

// ---- Derived ----
export const M = 2 ** (k + 1) - 1;
export const N = 2 ** n;                   // rotation frequency -> sound frequency
export const q = 2 ** -m;                  // sounding fraction of one rotation
export const START_US = BigInt(START_MS) * 1000n;

const gcd = (a, b) => (b ? gcd(b, a % b) : a);
export const L = (() => { let l = 1n; for (let b = 2n; b <= BigInt(M + 1); b++) l = l / gcd(l, b) * b; return l; })();
export const DURATION_US = L * BigInt(TAU_US);  // Tcommon = L × τ

// b = 2 … M+1
export const T = b => b * TAU_US / 1e6;         // T(b) = b τ   [s]
export const r = (b, R) => R * b / (M + 1);     // r(b) = R b / (M+1)
export const f = b => N / T(b);                 // f(b) = N / T(b)
export const D = b => q * T(b);                 // D(b) = q T(b)

// p(b,t) = (t mod T(b)) / T(b), exact integer remainder followed by floating-point division.
// U: logical time since START in µs (BigInt); o: sub-integer/relative offset in µs (Number).
// t < 0 or t ≥ Tcommon: all phases 0.
export function phase(b, U, o = 0) {
  if (U < 0n || U >= DURATION_US) return 0;
  const P = TAU_US * b;
  const x = (Number(U % BigInt(P)) + o) / P;
  return x - Math.floor(x);
}

// Visual: Vx = r sin θ, Vy = −r cos θ, θ = 2π p
export function V(b, p, R) {
  const th = 2 * Math.PI * p, rr = r(b, R);
  return [rr * Math.sin(th), -rr * Math.cos(th)];
}

// Audio: E(x) = sin²(πx);  S(b,t) = E(p/q) sin(2π N p) for 0 ≤ p < q, else 0
export const E = x => (0 <= x && x <= 1 ? Math.sin(Math.PI * x) ** 2 : 0);
export const S = p => (0 <= p && p < q ? E(p / q) * Math.sin(2 * Math.PI * N * p) : 0);
