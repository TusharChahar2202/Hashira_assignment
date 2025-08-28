// Usage: node solve.js <input.json>
// Language: Node.js (no extra libs). Works with big integers exactly.

const fs = require('fs');

// ---------- Helpers ----------
const ZERO = 0n;

function charToVal(ch) {
  const c = ch.toLowerCase();
  if (c >= '0' && c <= '9') return c.charCodeAt(0) - '0'.charCodeAt(0);
  if (c >= 'a' && c <= 'z') return 10 + (c.charCodeAt(0) - 'a'.charCodeAt(0));
  throw new Error(`Invalid digit '${ch}'`);
}
function parseBigIntInBase(str, base) {
  if (typeof str !== 'string') str = String(str);
  if (base < 2 || base > 36) throw new Error(`Unsupported base ${base}`);
  let sign = 1n;
  if (str[0] === '-') { sign = -1n; str = str.slice(1); }
  else if (str[0] === '+') { str = str.slice(1); }

  let acc = 0n;
  for (const ch of str) {
    if (ch === '_' || ch === ' ') continue; // allow separators
    const v = BigInt(charToVal(ch));
    if (v >= BigInt(base)) throw new Error(`Digit '${ch}' out of range for base ${base}`);
    acc = acc * BigInt(base) + v;
  }
  return acc * sign;
}
function absBig(n){ return n < 0n ? -n : n; }
function gcd(a,b){
  a = absBig(a); b = absBig(b);
  while (b !== 0n) { const t = a % b; a = b; b = t; }
  return a;
}

// Add two rational numbers a/b + c/d as reduced BigInts
function addFrac(aNum, aDen, bNum, bDen) {
  let num = aNum * bDen + bNum * aDen;
  let den = aDen * bDen;
  let g = gcd(num, den);
  num /= g; den /= g;
  if (den < 0n) { den = -den; num = -num; }
  return [num, den];
}

// ---------- Main ----------
if (process.argv.length < 3) {
  console.error('Usage: node solve.js <input.json>');
  process.exit(1);
}

const raw = fs.readFileSync(process.argv[2], 'utf8');
const data = JSON.parse(raw);

// 1) Extract k and the (x, y) points.
// JSON shape matches the prompt: top-level keys are "keys" and "1","2","3",...
if (!data.keys || typeof data.keys.k === 'undefined') {
  console.error('Missing keys.k in JSON.');
  process.exit(1);
}
const k = Number(data.keys.k);
if (!Number.isInteger(k) || k < 1) {
  console.error('keys.k must be a positive integer');
  process.exit(1);
}

// Collect points as {x: BigInt, y: BigInt}
const pts = [];
for (const key of Object.keys(data)) {
  if (key === 'keys') continue;
  if (!/^[+-]?\d+$/.test(key)) continue; // ignore non-number keys safely
  const x = BigInt(key);
  const obj = data[key];
  if (!obj || typeof obj.base === 'undefined' || typeof obj.value === 'undefined') {
    console.error(`Entry '${key}' must have base and value`);
    process.exit(1);
  }
  const base = Number(obj.base);
  const y = parseBigIntInBase(String(obj.value), base);
  pts.push({ x, y });
}
if (pts.length < k) {
  console.error(`Not enough points: have ${pts.length}, need k=${k}`);
  process.exit(1);
}

// Use EXACTLY k points (degree m = k-1). Pick the k smallest x to be deterministic.
pts.sort((a,b) => (a.x < b.x ? -1 : a.x > b.x ? 1 : 0));
const use = pts.slice(0, k);

// 2) Lagrange interpolation at x = 0 to get constant term c = f(0).
// f(0) = Σ_i y_i * Π_{j≠i} (0 - x_j) / (x_i - x_j)
// Do exact rational arithmetic with BigInt and reduce via gcd.
let totalNum = 0n; // numerator
let totalDen = 1n; // denominator (positive)

for (let i = 0; i < use.length; i++) {
  const xi = use[i].x;
  const yi = use[i].y;

  let termNum = yi;  // starts as yi
  let termDen = 1n;

  for (let j = 0; j < use.length; j++) {
    if (j === i) continue;
    const xj = use[j].x;

    // multiply by (0 - xj) / (xi - xj)
    let nF = -xj;
    let dF = xi - xj;
    if (dF === 0n) { console.error('Duplicate x detected'); process.exit(1); }

    // reduce factor
    let g1 = gcd(nF, dF);
    nF /= g1; dF /= g1;

    // reduce with current term
    let g2 = gcd(termNum, dF);
    let g3 = gcd(termDen, nF);

    termNum = (termNum / g2) * (nF / g3);
    termDen = (termDen / g3) * (dF / g2);
  }

  // total += termNum/termDen
  [totalNum, totalDen] = addFrac(totalNum, totalDen, termNum, termDen);
}

// Expect integer c; print integer division if it somehow isn’t.
const isInt = (totalNum % totalDen === 0n);
const c = isInt ? (totalNum / totalDen) : (totalNum / totalDen);
console.log(c.toString());
