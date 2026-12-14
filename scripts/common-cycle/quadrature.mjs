// Independent midpoint quadrature of the original gated waveform in beat units.
// Over lcm(i,j) whole beats, the pair of integer beat residues visits precisely
// the pairs congruent modulo gcd(i,j), once each (Chinese remainder theorem).
const gcd = (a, b) => (b ? gcd(b, a % b) : a);
const rings = Array.from({ length: 31 }, (_, i) => i + 2);
const pairs = rings.flatMap((i) => rings.filter((j) => j > i).map((j) => ({ i, j, d: gcd(i, j) })));
for (const steps of [4096, 8192]) {
  let square = 0,
    cross = 0,
    positive = 0,
    negative = 0;
  const sums = new Float64Array(pairs.length);
  for (let k = 0; k < steps; k++) {
    const groups = [];
    for (const b of rings) {
      groups[b] = new Map();
      const values = new Float64Array(b);
      for (let a = 0; a < b; a++) {
        const x = (4 * (a + (k + 0.5) / steps)) / b;
        if (x < 1) values[a] = Math.sin(Math.PI * x) ** 2 * Math.sin(1024 * Math.PI * x);
        square += values[a] ** 2 / (steps * b);
      }
      for (let d = 1; d <= b; d++)
        if (b % d === 0) {
          const totals = new Float64Array(d);
          for (let a = 0; a < b; a++) totals[a % d] += values[a];
          groups[b].set(d, totals);
        }
    }
    pairs.forEach(({ i, j, d }, index) => {
      const left = groups[i].get(d),
        right = groups[j].get(d);
      let product = 0;
      for (let a = 0; a < d; a++) product += left[a] * right[a];
      sums[index] += (product * d) / (i * j * steps);
    });
  }
  for (const term of sums) {
    cross += term;
    if (term > 1e-17) positive++;
    if (term < -1e-17) negative++;
  }
  const rms = Math.sqrt((square + 2 * cross) / 31 ** 2);
  console.log({ samplesPerBeat: steps, pairs: sums.length, cross, rms, positive, negative });
  if (Math.abs(rms - 0.03888568760072815) > 1e-10) process.exitCode = 1;
}
