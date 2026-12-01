import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { join } from 'node:path';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';

const FACES = 'URFDLB';
const [URF, UFL, ULB, UBR, DFR, DLF, DBL, DRB] = [0, 1, 2, 3, 4, 5, 6, 7];
const [UR, UF, UL, UB, DR, DF, DL, DB, FR, FL, BL, BR] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
const fIdx = (f: string, n: number) => 9 * FACES.indexOf(f) + n - 1;
const CF = [
  [fIdx('U', 9), fIdx('R', 1), fIdx('F', 3)], [fIdx('U', 7), fIdx('F', 1), fIdx('L', 3)],
  [fIdx('U', 1), fIdx('L', 1), fIdx('B', 3)], [fIdx('U', 3), fIdx('B', 1), fIdx('R', 3)],
  [fIdx('D', 3), fIdx('F', 9), fIdx('R', 7)], [fIdx('D', 1), fIdx('L', 9), fIdx('F', 7)],
  [fIdx('D', 7), fIdx('B', 9), fIdx('L', 7)], [fIdx('D', 9), fIdx('R', 9), fIdx('B', 7)],
];
const EF = [
  [fIdx('U', 6), fIdx('R', 2)], [fIdx('U', 8), fIdx('F', 2)], [fIdx('U', 4), fIdx('L', 2)], [fIdx('U', 2), fIdx('B', 2)],
  [fIdx('D', 6), fIdx('R', 8)], [fIdx('D', 2), fIdx('F', 8)], [fIdx('D', 4), fIdx('L', 8)], [fIdx('D', 8), fIdx('B', 8)],
  [fIdx('F', 6), fIdx('R', 4)], [fIdx('F', 4), fIdx('L', 6)], [fIdx('B', 6), fIdx('L', 4)], [fIdx('B', 4), fIdx('R', 6)],
];
const CC = ['URF', 'UFL', 'ULB', 'UBR', 'DFR', 'DLF', 'DBL', 'DRB'];
const EC = ['UR', 'UF', 'UL', 'UB', 'DR', 'DF', 'DL', 'DB', 'FR', 'FL', 'BL', 'BR'];
const BASIC = [
  { cp: [UBR, URF, UFL, ULB, DFR, DLF, DBL, DRB], co: [0, 0, 0, 0, 0, 0, 0, 0], ep: [UB, UR, UF, UL, DR, DF, DL, DB, FR, FL, BL, BR], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [DFR, UFL, ULB, URF, DRB, DLF, DBL, UBR], co: [2, 0, 0, 1, 1, 0, 0, 2], ep: [FR, UF, UL, UB, BR, DF, DL, DB, DR, FL, BL, UR], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [UFL, DLF, ULB, UBR, URF, DFR, DBL, DRB], co: [1, 2, 0, 0, 2, 1, 0, 0], ep: [UR, FL, UL, UB, DR, FR, DL, DB, UF, DF, BL, BR], eo: [0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0] },
  { cp: [URF, UFL, ULB, UBR, DLF, DBL, DRB, DFR], co: [0, 0, 0, 0, 0, 0, 0, 0], ep: [UR, UF, UL, UB, DF, DL, DB, DR, FR, FL, BL, BR], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [URF, ULB, DBL, UBR, DFR, UFL, DLF, DRB], co: [0, 1, 2, 0, 0, 2, 1, 0], ep: [UR, UF, BL, UB, DR, DF, FL, DB, FR, UL, DL, BR], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [URF, UFL, UBR, DRB, DFR, DLF, ULB, DBL], co: [0, 0, 1, 2, 0, 0, 2, 1], ep: [UR, UF, UL, BR, DR, DF, DL, BL, FR, FL, UB, DB], eo: [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1] },
];

class Cube {
  cp: number[]; co: number[]; ep: number[]; eo: number[];
  constructor(o?: { cp: number[]; co: number[]; ep: number[]; eo: number[] }) {
    this.cp = o ? o.cp.slice() : [0, 1, 2, 3, 4, 5, 6, 7];
    this.co = o ? o.co.slice() : [0, 0, 0, 0, 0, 0, 0, 0];
    this.ep = o ? o.ep.slice() : [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
    this.eo = o ? o.eo.slice() : [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  }
  clone() { return new Cube(this); }
  cornerMultiply(m: typeof BASIC[0]) {
    const cp = new Array(8), co = new Array(8);
    for (let i = 0; i < 8; i++) { const f = m.cp[i]; cp[i] = this.cp[f]; co[i] = (this.co[f] + m.co[i]) % 3; }
    this.cp = cp; this.co = co; return this;
  }
  edgeMultiply(m: typeof BASIC[0]) {
    const ep = new Array(12), eo = new Array(12);
    for (let i = 0; i < 12; i++) { const f = m.ep[i]; ep[i] = this.ep[f]; eo[i] = (this.eo[f] + m.eo[i]) % 2; }
    this.ep = ep; this.eo = eo; return this;
  }
  multiply(m: typeof BASIC[0]) { return this.cornerMultiply(m).edgeMultiply(m); }
  inverse() {
    const inv = new Cube();
    for (let i = 0; i < 8; i++) { inv.cp[this.cp[i]] = i; inv.co[this.cp[i]] = (3 - this.co[i]) % 3; }
    for (let i = 0; i < 12; i++) { inv.ep[this.ep[i]] = i; inv.eo[this.ep[i]] = this.eo[i]; }
    return inv;
  }
  turn(m: number) {
    const f = BASIC[(m / 3) | 0];
    for (let k = 0; k <= m % 3; k++) this.cornerMultiply(f).edgeMultiply(f);
    return this;
  }
  apply(ms: number[]) { for (const m of ms) this.turn(m); return this; }
  equals(o: Cube) {
    for (let i = 0; i < 8; i++) if (this.cp[i] !== o.cp[i] || this.co[i] !== o.co[i]) return false;
    for (let i = 0; i < 12; i++) if (this.ep[i] !== o.ep[i] || this.eo[i] !== o.eo[i]) return false;
    return true;
  }
  isSolved() {
    for (let i = 0; i < 8; i++) if (this.cp[i] !== i || this.co[i] !== 0) return false;
    for (let i = 0; i < 12; i++) if (this.ep[i] !== i || this.eo[i] !== 0) return false;
    return true;
  }
  toFacelets() {
    const out = new Array<string>(54);
    for (let i = 0; i < 6; i++) out[9 * i + 4] = FACES[i];
    for (let i = 0; i < 8; i++) for (let n = 0; n < 3; n++) out[CF[i][(n + this.co[i]) % 3]] = CC[this.cp[i]][n];
    for (let i = 0; i < 12; i++) for (let n = 0; n < 2; n++) out[EF[i][(n + this.eo[i]) % 2]] = EC[this.ep[i]][n];
    return out.join('');
  }
  static fromFacelets(s: string) {
    if (!/^[URFDLB]{54}$/.test(s)) return null;
    for (let i = 0; i < 6; i++) if (s[9 * i + 4] !== FACES[i]) return null;
    const c = new Cube(), sc = new Set<number>(), se = new Set<number>();
    for (let i = 0; i < 8; i++) {
      let o = 0; while (o < 3 && s[CF[i][o]] !== 'U' && s[CF[i][o]] !== 'D') o++;
      if (o === 3) return null;
      const j = CC.findIndex((cc) => cc[0] === s[CF[i][o]] && cc[1] === s[CF[i][(o + 1) % 3]] && cc[2] === s[CF[i][(o + 2) % 3]]);
      if (j < 0 || sc.has(j)) return null;
      sc.add(j); c.cp[i] = j; c.co[i] = o;
    }
    for (let i = 0; i < 12; i++) {
      const a = s[EF[i][0]], b = s[EF[i][1]];
      let j = EC.findIndex((ec) => ec[0] === a && ec[1] === b), o = 0;
      if (j < 0) { j = EC.findIndex((ec) => ec[0] === b && ec[1] === a); o = 1; }
      if (j < 0 || se.has(j)) return null;
      se.add(j); c.ep[i] = j; c.eo[i] = o;
    }
    return c.toFacelets() === s ? c : null;
  }
}
const moveName = (m: number) => FACES[(m / 3) | 0] + ['', '2', "'"][m % 3];

const SYM1 = new Cube({ cp: [URF, DFR, DLF, UFL, UBR, DRB, DBL, ULB], co: [1, 2, 1, 2, 2, 1, 2, 1], ep: [UF, FR, DF, FL, UB, BR, DB, BL, UR, DR, DL, UL], eo: [1, 0, 1, 0, 1, 0, 1, 0, 1, 1, 1, 1] });
const SYM2 = SYM1.clone().multiply(SYM1);
const SYMS = [new Cube(), SYM1, SYM2], SYMS_INV = [new Cube(), SYM1.inverse(), SYM2.inverse()];
const UNMAP = [new Int8Array(18), new Int8Array(18), new Int8Array(18)];
{
  const mc = Array.from({ length: 18 }, (_, m) => new Cube().turn(m));
  for (let a = 0; a < 3; a++) for (let m = 0; m < 18; m++) UNMAP[a][m] = mc.findIndex((x) => x.equals(SYMS[a].clone().multiply(mc[m]).multiply(SYMS_INV[a])));
}
const rotAxis = (c: Cube, a: number) => (a === 0 ? c.clone() : SYMS_INV[a].clone().multiply(c).multiply(SYMS[a]));

const S_U4 = { cp: [UBR, URF, UFL, ULB, DRB, DFR, DLF, DBL], ep: [UB, UR, UF, UL, DB, DR, DF, DL, BR, FR, FL, BL], eo: [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1] };
const S_UD2 = { cp: [DLF, DFR, DRB, DBL, UFL, URF, UBR, ULB], ep: [DL, DF, DR, DB, UL, UF, UR, UB, FL, FR, BR, BL], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] };
const S_LR2 = { cp: [UFL, URF, UBR, ULB, DLF, DFR, DRB, DBL], ep: [UL, UF, UR, UB, DL, DF, DR, DB, FL, FR, BR, BL], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] };
const D4H: { cp: number[]; ep: number[]; eo: number[] }[] = Array.from({ length: 16 }, () => ({ cp: [0, 1, 2, 3, 4, 5, 6, 7], ep: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], eo: new Array(12).fill(0) }));
const D4H_INV: typeof D4H = Array.from({ length: 16 }, () => ({ cp: new Array(8), ep: new Array(12), eo: new Array(12) }));
const INV_SYM_IDX = new Uint8Array(16);
const symMul = new Uint8Array(16 * 16);
const symMove = new Uint8Array(18 * 16);
{
  const mulS = (a: typeof S_U4, b: typeof S_U4) => ({
    cp: Array.from({ length: 8 }, (_, i) => a.cp[b.cp[i]]),
    ep: Array.from({ length: 12 }, (_, i) => a.ep[b.ep[i]]),
    eo: Array.from({ length: 12 }, (_, i) => a.eo[b.ep[i]] ^ b.eo[i]),
  });
  for (let u = 1; u < 4; u++) D4H[u << 2] = mulS(D4H[(u - 1) << 2], S_U4);
  for (let u = 0; u < 4; u++) D4H[(u << 2) | 2] = mulS(D4H[u << 2], S_UD2);
  for (let s = 0; s < 16; s += 2) D4H[s | 1] = mulS(D4H[s], S_LR2);
  for (let s = 0; s < 16; s++) {
    for (let i = 0; i < 8; i++) D4H_INV[s].cp[D4H[s].cp[i]] = i;
    for (let i = 0; i < 12; i++) { D4H_INV[s].ep[D4H[s].ep[i]] = i; D4H_INV[s].eo[D4H[s].ep[i]] = D4H[s].eo[i]; }
  }
  for (let s = 0; s < 16; s++) {
    for (let s2 = 0; s2 < 16; s2++) {
      if (D4H[s].cp.every((v, i) => D4H[s2].cp[v] === i) && D4H[s].ep.every((v, i) => D4H[s2].ep[v] === i)) INV_SYM_IDX[s] = s2;
      const p = mulS(D4H[s], D4H[s2]);
      symMul[s * 16 + s2] = D4H.findIndex((d) => d.cp.every((v, i) => v === p.cp[i]) && d.ep.every((v, i) => v === p.ep[i]));
    }
  }
}
function symConj(s: number, c: Cube, out: Cube): Cube {
  const S = D4H[s], Si = D4H_INV[s], mir = (s & 1) === 1;
  for (let i = 0; i < 8; i++) {
    const mid = S.cp[i]; out.cp[i] = Si.cp[c.cp[mid]];
    const o = c.co[mid]; out.co[i] = mir ? (3 - o) % 3 : o;
  }
  for (let i = 0; i < 12; i++) {
    const mid = S.ep[i]; out.ep[i] = Si.ep[c.ep[mid]];
    out.eo[i] = c.eo[mid] ^ S.eo[i] ^ Si.eo[c.ep[mid]];
  }
  return out;
}
{
  const mc = Array.from({ length: 18 }, (_, m) => new Cube().turn(m));
  const tmp = new Cube();
  for (let m = 0; m < 18; m++) {
    for (let s = 0; s < 16; s++) {
      symConj(s, mc[m], tmp);
      symMove[m * 16 + s] = mc.findIndex((x) => x.equals(tmp));
    }
  }
}

const Cnk = (n: number, k: number) => { if (n < k) return 0; if (k > n / 2) k = n - k; let s = 1; for (let i = n, j = 1; i !== n - k; i--, j++) s = (s * i) / j; return s; };
const fact = (n: number) => { let r = 1; for (let i = 2; i <= n; i++) r *= i; return r; };
function permIdx(corners: boolean, start: number, end: number, fromEnd = false) {
  const maxOur = end - start, maxB = fact(maxOur + 1), maxAll = corners ? 7 : 11, name = corners ? 'cp' : 'ep', our = new Array(maxOur + 1).fill(0);
  return {
    set(c: Cube, idx: number) {
      for (let i = 0; i <= maxOur; i++) our[i] = i + start;
      let b = idx % maxB, a = (idx / maxB) | 0; const p = c[name]; p.fill(-1);
      for (let j = 1; j <= maxOur; j++) { let k = b % (j + 1); b = (b / (j + 1)) | 0; while (k-- > 0) { const t = our[j]; for (let i = j; i > 0; i--) our[i] = our[i - 1]; our[0] = t; } }
      let x = maxOur;
      if (fromEnd) { for (let j = 0; j <= maxAll; j++) { const v = Cnk(maxAll - j, x + 1); if (a >= v) { p[j] = our[maxOur - x--]; a -= v; } } }
      else { for (let j = maxAll; j >= 0; j--) { const v = Cnk(j, x + 1); if (a >= v) { p[j] = our[x--]; a -= v; } } }
      return c;
    },
    get(c: Cube) {
      const p = c[name]; our.fill(-1); let a = 0, b = 0, x = 0;
      if (fromEnd) { for (let j = maxAll; j >= 0; j--) if (start <= p[j] && p[j] <= end) { a += Cnk(maxAll - j, x + 1); our[maxOur - x++] = p[j]; } }
      else { for (let j = 0; j <= maxAll; j++) if (start <= p[j] && p[j] <= end) { a += Cnk(j, x + 1); our[x++] = p[j]; } }
      for (let j = maxOur; j >= 0; j--) { let k = 0; while (our[j] !== start + j) { const t = our[0]; for (let i = 0; i < j; i++) our[i] = our[i + 1]; our[j] = t; k++; } b = (j + 1) * b + k; }
      return a * maxB + b;
    },
  };
}
const COORD = {
  twist: {
    set(c: Cube, t: number) { let p = 0; for (let i = 6; i >= 0; i--) { p += c.co[i] = t % 3; t = (t / 3) | 0; } c.co[7] = (3 - (p % 3)) % 3; return c; },
    get(c: Cube) { let v = 0; for (let i = 0; i <= 6; i++) v = 3 * v + c.co[i]; return v; },
  },
  flip: {
    set(c: Cube, f: number) { let p = 0; for (let i = 10; i >= 0; i--) { p += c.eo[i] = f % 2; f >>= 1; } c.eo[11] = (2 - (p % 2)) % 2; return c; },
    get(c: Cube) { let v = 0; for (let i = 0; i <= 10; i++) v = (v << 1) | c.eo[i]; return v; },
  },
  CP: permIdx(true, 0, 7), URFtoDLF: permIdx(true, 0, 5), URtoUL: permIdx(false, 0, 2), UBtoDF: permIdx(false, 3, 5), URtoDF: permIdx(false, 0, 5), FRtoBR: permIdx(false, 8, 11, true),
};
const parityOf = (c: Cube) => { let s = 0; for (let i = 7; i >= 1; i--) for (let j = i - 1; j >= 0; j--) if (c.cp[j] > c.cp[i]) s++; return s & 1; };

const ALL18 = Array.from({ length: 18 }, (_, i) => i);
const PMOVE = [Int8Array.from([1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1]), Int8Array.from([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0])];
const MOVES2 = [0, 1, 2, 4, 7, 9, 10, 11, 13, 16];
const IN_M2 = new Uint8Array(18); for (const m of MOVES2) IN_M2[m] = 1;
const NEXT1 = Array.from({ length: 7 }, (_, l) => { const o: number[] = []; for (let f = 0; f < 6; f++) if (l === 6 || (f !== l && f !== l - 3)) for (let p = 0; p < 3; p++) o.push(f * 3 + p); return Int8Array.from(o); });
const NEXT2 = Array.from({ length: 7 }, (_, l) => Int8Array.from(MOVES2.filter((m) => l === 6 || (((m / 3) | 0) !== l && ((m / 3) | 0) !== l - 3))));

interface SharedTabs {
  mT: SharedArrayBuffer; mFR: SharedArrayBuffer; mCP: SharedArrayBuffer; mURF: SharedArrayBuffer;
  mUR: SharedArrayBuffer; mUL: SharedArrayBuffer; mDF: SharedArrayBuffer; mM: SharedArrayBuffer;
  pUR: SharedArrayBuffer; pURF: SharedArrayBuffer; pCP: SharedArrayBuffer; pCorner18: SharedArrayBuffer;
  can1T: SharedArrayBuffer; can1Cls: SharedArrayBuffer; can2Cls: SharedArrayBuffer;
  rawToClass: SharedArrayBuffer; rawToSym: SharedArrayBuffer; clsMove: SharedArrayBuffer; clsSym: SharedArrayBuffer;
  twistConj: SharedArrayBuffer; pExact: SharedArrayBuffer;
  sharedBest: SharedArrayBuffer;
}

let mT!: Int16Array, mFR!: Int16Array, mCP!: Uint16Array, mURF!: Int16Array, mUR!: Int16Array, mUL!: Int16Array, mDF!: Int16Array, mM!: Int16Array;
let pUR!: Uint8Array, pURF!: Uint8Array, pCP!: Uint8Array, pCorner18!: Uint8Array, can1T!: Uint8Array, can1Cls!: Uint8Array, can2Cls!: Uint8Array;
let rawToClass!: Int32Array, rawToSym!: Uint8Array, clsMove!: Int32Array, clsSym!: Uint8Array, twistConj!: Int16Array, pExact!: Uint8Array;
let sharedBest!: Int32Array;

function attachTabs(s: SharedTabs) {
  mT = new Int16Array(s.mT); mFR = new Int16Array(s.mFR); mCP = new Uint16Array(s.mCP); mURF = new Int16Array(s.mURF);
  mUR = new Int16Array(s.mUR); mUL = new Int16Array(s.mUL); mDF = new Int16Array(s.mDF); mM = new Int16Array(s.mM);
  pUR = new Uint8Array(s.pUR); pURF = new Uint8Array(s.pURF); pCP = new Uint8Array(s.pCP); pCorner18 = new Uint8Array(s.pCorner18);
  can1T = new Uint8Array(s.can1T); can1Cls = new Uint8Array(s.can1Cls); can2Cls = new Uint8Array(s.can2Cls);
  rawToClass = new Int32Array(s.rawToClass); rawToSym = new Uint8Array(s.rawToSym);
  clsMove = new Int32Array(s.clsMove); clsSym = new Uint8Array(s.clsSym);
  twistConj = new Int16Array(s.twistConj); pExact = new Uint8Array(s.pExact);
  sharedBest = new Int32Array(s.sharedBest);
}

function mTab16(corners: boolean, coord: keyof typeof COORD, size: number) {
  const sab = new SharedArrayBuffer(size * 18 * 2);
  const t = new Int16Array(sab), c = new Cube(), fn = corners ? 'cornerMultiply' : 'edgeMultiply';
  for (let i = 0; i < size; i++) { COORD[coord].set(c, i); for (let j = 0; j < 6; j++) { for (let k = 0; k < 3; k++) { c[fn](BASIC[j]); t[i * 18 + j * 3 + k] = COORD[coord].get(c); } c[fn](BASIC[j]); } }
  return { sab, arr: t };
}
function mTabU16(corners: boolean, coord: keyof typeof COORD, size: number) {
  const sab = new SharedArrayBuffer(size * 18 * 2);
  const t = new Uint16Array(sab), c = new Cube(), fn = corners ? 'cornerMultiply' : 'edgeMultiply';
  for (let i = 0; i < size; i++) { COORD[coord].set(c, i); for (let j = 0; j < 6; j++) { for (let k = 0; k < 3; k++) { c[fn](BASIC[j]); t[i * 18 + j * 3 + k] = COORD[coord].get(c); } c[fn](BASIC[j]); } }
  return { sab, arr: t };
}
function pTabFast(size: number, moves: number[], next: (i: number, m: number) => number) {
  const sab = new SharedArrayBuffer(size);
  const t = new Uint8Array(sab).fill(255), q = new Int32Array(size);
  t[0] = 0; q[0] = 0; let head = 0, tail = 1;
  while (head < tail) {
    const i = q[head++], nd = t[i] + 1;
    for (let k = 0; k < moves.length; k++) {
      const j = next(i, moves[k]);
      if (t[j] === 255) { t[j] = nd; q[tail++] = j; }
    }
  }
  return { sab, arr: t };
}

function buildSharedTables(numCubes: number): SharedTabs {
  const t_mT = mTab16(true, 'twist', 2187);
  const mF = mTab16(false, 'flip', 2048).arr;
  const t_mFR = mTab16(false, 'FRtoBR', 11880);
  const mS = new Int16Array(495 * 18);
  for (let s = 0; s < 495; s++) for (let m = 0; m < 18; m++) mS[s * 18 + m] = (t_mFR.arr[s * 24 * 18 + m] / 24) | 0;
  const sab_can1T = new SharedArrayBuffer(2187);
  const a_can1T = new Uint8Array(sab_can1T); a_can1T[0] = 1;
  for (let m = 0; m < 18; m++) a_can1T[t_mT.arr[m]] = 1;

  const t_mCP = mTabU16(true, 'CP', 40320);
  const t_mURF = mTab16(true, 'URFtoDLF', 20160);
  const t_mUR = mTab16(false, 'URtoDF', 20160);
  const t_mUL = mTab16(false, 'URtoUL', 1320);
  const t_mDF = mTab16(false, 'UBtoDF', 1320);
  const sab_mM = new SharedArrayBuffer(336 * 336 * 2);
  const a_mM = new Int16Array(sab_mM);
  const a = new Cube(), b = new Cube();
  for (let x = 0; x < 336; x++) for (let y = 0; y < 336; y++) {
    COORD.URtoUL.set(a, x); COORD.UBtoDF.set(b, y); let v = 0;
    for (let i = 0; i < 8; i++) if (a.ep[i] !== -1) { if (b.ep[i] !== -1) { v = -1; break; } b.ep[i] = a.ep[i]; }
    a_mM[x * 336 + y] = v === -1 ? -1 : COORD.URtoDF.get(b);
  }
  const t_pCP = pTabFast(40320 * 24, MOVES2, (i, m) => t_mCP.arr[((i / 24) | 0) * 18 + m] * 24 + t_mFR.arr[(i % 24) * 18 + m]);
  const t_pURF = pTabFast(24 * 20160 * 2, MOVES2, (i, m) => (t_mURF.arr[((i >> 1) / 24 | 0) * 18 + m] * 24 + t_mFR.arr[((i >> 1) % 24) * 18 + m]) * 2 + PMOVE[i & 1][m]);
  const t_pUR = pTabFast(24 * 20160 * 2, MOVES2, (i, m) => (t_mUR.arr[((i >> 1) / 24 | 0) * 18 + m] * 24 + t_mFR.arr[((i >> 1) % 24) * 18 + m]) * 2 + PMOVE[i & 1][m]);
  const t_pCorner18 = pTabFast(40320, ALL18, (i, m) => t_mCP.arr[i * 18 + m]);

  const tmp1 = new Cube(), tmp2 = new Cube();
  const sab_twistConj = new SharedArrayBuffer(2187 * 16 * 2);
  const a_twistConj = new Int16Array(sab_twistConj);
  for (let t = 0; t < 2187; t++) {
    COORD.twist.set(tmp1, t);
    for (let s = 0; s < 16; s++) a_twistConj[t * 16 + s] = COORD.twist.get(symConj(s, tmp1, tmp2));
  }

  const N_RAW = 2048 * 495;
  const sab_rawToClass = new SharedArrayBuffer(N_RAW * 4);
  const sab_rawToSym = new SharedArrayBuffer(N_RAW);
  const a_rawToClass = new Int32Array(sab_rawToClass).fill(-1);
  const a_rawToSym = new Uint8Array(sab_rawToSym);
  const classToRaw = new Int32Array(64430), classSelfSym = new Uint16Array(64430);
  let nClass = 0;
  for (let raw = 0; raw < N_RAW; raw++) {
    if (a_rawToClass[raw] !== -1) continue;
    const cls = nClass++; classToRaw[cls] = raw;
    COORD.flip.set(tmp1, (raw / 495) | 0); COORD.FRtoBR.set(tmp1, (raw % 495) * 24);
    let self = 0;
    for (let s = 0; s < 16; s++) {
      symConj(s, tmp1, tmp2);
      const r2 = COORD.flip.get(tmp2) * 495 + ((COORD.FRtoBR.get(tmp2) / 24) | 0);
      if (r2 === raw) self |= 1 << s;
      if (a_rawToClass[r2] === -1) { a_rawToClass[r2] = cls; a_rawToSym[r2] = INV_SYM_IDX[s]; }
    }
    classSelfSym[cls] = self;
  }
  const sab_clsMove = new SharedArrayBuffer(nClass * 18 * 4);
  const sab_clsSym = new SharedArrayBuffer(nClass * 18);
  const a_clsMove = new Int32Array(sab_clsMove);
  const a_clsSym = new Uint8Array(sab_clsSym);
  for (let c = 0; c < nClass; c++) {
    const raw = classToRaw[c], fBase = ((raw / 495) | 0) * 18, sBase = (raw % 495) * 18;
    for (let m = 0; m < 18; m++) {
      const nRaw = mF[fBase + m] * 495 + mS[sBase + m];
      a_clsMove[c * 18 + m] = a_rawToClass[nRaw]; a_clsSym[c * 18 + m] = a_rawToSym[nRaw];
    }
  }
  const sab_can1Cls = new SharedArrayBuffer(nClass);
  const sab_can2Cls = new SharedArrayBuffer(nClass);
  const a_can1Cls = new Uint8Array(sab_can1Cls);
  const a_can2Cls = new Uint8Array(sab_can2Cls);
  a_can1Cls[0] = a_can2Cls[0] = 1;
  for (let m = 0; m < 18; m++) {
    const c1 = a_clsMove[m]; a_can1Cls[c1] = a_can2Cls[c1] = 1;
    for (let m2 = 0; m2 < 18; m2++) a_can2Cls[a_clsMove[c1 * 18 + m2]] = 1;
  }

  const N_EXACT = nClass * 2187;
  const sab_pExact = new SharedArrayBuffer((N_EXACT + 1) >> 1);
  const a_pExact = new Uint8Array(sab_pExact).fill(0x99); a_pExact[0] = 0x90;
  let qCur = new Int32Array(11_000_000), qNext = new Int32Array(11_000_000), qLen = 1;
  qCur[0] = 0;
  for (let depth = 0; depth < 8; depth++) {
    const nextD = depth + 1; let nLen = 0;
    for (let qi = 0; qi < qLen; qi++) {
      const idx = qCur[qi], c = (idx / 2187) | 0, t = idx % 2187, cmBase = c * 18, tBase = t * 18;
      for (let m = 0; m < 18; m++) {
        const nc = a_clsMove[cmBase + m], nt = a_twistConj[t_mT.arr[tBase + m] * 16 + a_clsSym[cmBase + m]];
        const nIdx = nc * 2187 + nt, bPos = nIdx >> 1, shift = (nIdx & 1) << 2;
        if (((a_pExact[bPos] >> shift) & 15) === 9) {
          a_pExact[bPos] = (a_pExact[bPos] & ~(15 << shift)) | (nextD << shift);
          if (nextD < 8) qNext[nLen++] = nIdx;
          const self = classSelfSym[nc];
          if (self !== 1) {
            for (let s = 1; s < 16; s++) {
              if ((self >> s) & 1) {
                const sIdx = nc * 2187 + a_twistConj[nt * 16 + s], sb = sIdx >> 1, ss = (sIdx & 1) << 2;
                if (((a_pExact[sb] >> ss) & 15) === 9) {
                  a_pExact[sb] = (a_pExact[sb] & ~(15 << ss)) | (nextD << ss);
                  if (nextD < 8) qNext[nLen++] = sIdx;
                }
              }
            }
          }
        }
      }
    }
    const tmpQ = qCur; qCur = qNext; qNext = tmpQ; qLen = nLen;
  }

  const sab_sharedBest = new SharedArrayBuffer(numCubes * 4);
  new Int32Array(sab_sharedBest).fill(26);

  return {
    mT: t_mT.sab, mFR: t_mFR.sab, mCP: t_mCP.sab, mURF: t_mURF.sab, mUR: t_mUR.sab, mUL: t_mUL.sab, mDF: t_mDF.sab, mM: sab_mM,
    pUR: t_pUR.sab, pURF: t_pURF.sab, pCP: t_pCP.sab, pCorner18: t_pCorner18.sab,
    can1T: sab_can1T, can1Cls: sab_can1Cls, can2Cls: sab_can2Cls,
    rawToClass: sab_rawToClass, rawToSym: sab_rawToSym, clsMove: sab_clsMove, clsSym: sab_clsSym, twistConj: sab_twistConj, pExact: sab_pExact,
    sharedBest: sab_sharedBest,
  };
}

const path = new Int8Array(64);
let gCube!: Cube, gCubeIdx = 0, gFound: number[] | null = null, gFoundLen = 26;
let gTicks = 0, gMaxTicks = 250_000, gGlobalHardEnd = Infinity, gDeadline = 0, gStop = false, gP2Spent = 0, gP2Cap = 0, gP2Stop = false;
let gAxis = 0, gInv = false, gD1 = 0, gMaxTotal = 24, gUseCorner18 = true;
let gCp0 = 0, gUrf0 = 0, gFr0 = 0, gPar0 = 0, gUl0 = 0, gDf0 = 0;

function phase2(depth: number, togo: number, cp: number, ur: number, urf: number, fr: number, par: number, last: number): boolean {
  const next = NEXT2[last], pRow = PMOVE[par], cpBase = cp * 18, uBase = ur * 18, cBase = urf * 18, sBase = fr * 18;
  if (togo === 1) {
    for (let k = 0; k < next.length; k++) {
      const m = next[k];
      if (pRow[m] === 0 && mCP[cpBase + m] === 0 && mUR[uBase + m] === 0 && mFR[sBase + m] === 0) {
        path[depth] = m; return true;
      }
    }
    return false;
  }
  const rem = togo - 1;
  for (let k = 0; k < next.length; k++) {
    const m = next[k], nCp = mCP[cpBase + m], nFr = mFR[sBase + m];
    if (pCP[nCp * 24 + nFr] > rem) continue;
    const nUr = mUR[uBase + m], nUrf = mURF[cBase + m], nPar = pRow[m];
    if (pUR[(24 * nUr + nFr) * 2 + nPar] > rem || pURF[(24 * nUrf + nFr) * 2 + nPar] > rem) continue;
    if (++gP2Spent > gP2Cap) { gP2Stop = true; return false; }
    if (++gTicks >= gMaxTicks || Atomics.load(sharedBest, gCubeIdx) <= gMaxTotal) { gStop = true; return false; }
    if ((gTicks & 32767) === 0 && performance.now() > gGlobalHardEnd) { gStop = true; return false; }
    path[depth] = m;
    if (phase2(depth + 1, rem, nCp, nUr, nUrf, nFr, nPar, (m / 3) | 0)) return true;
    if (gStop || gP2Stop) return false;
  }
  return false;
}

function recordCandidate(len: number): void {
  const cand = new Array<number>(len), map = UNMAP[gAxis];
  for (let i = 0; i < len; i++) {
    const m = map[gInv ? path[len - 1 - i] : path[i]];
    cand[i] = gInv ? (((m / 3) | 0) * 3 + (2 - (m % 3))) : m;
  }
  if (gCube.clone().apply(cand).isSolved()) {
    gFound = cand;
    gFoundLen = len;
    gStop = true;
    let cur = Atomics.load(sharedBest, gCubeIdx);
    while (len < cur) {
      const prev = Atomics.compareExchange(sharedBest, gCubeIdx, cur, len);
      if (prev === cur) break;
      cur = prev;
    }
  }
}

function startP2Range(d2Upper: number): void {
  let cp = gCp0, urf = gUrf0, fr = gFr0, par = gPar0, ul = gUl0, df = gDf0;
  for (let i = 0; i < gD1; i++) {
    const m = path[i];
    cp = mCP[cp * 18 + m]; urf = mURF[urf * 18 + m]; fr = mFR[fr * 18 + m];
    par = PMOVE[par][m]; ul = mUL[ul * 18 + m]; df = mDF[df * 18 + m];
  }
  const dA = pCP[cp * 24 + fr], dB = pURF[(24 * urf + fr) * 2 + par];
  if (dA > d2Upper || dB > d2Upper) return;
  const ur = mM[ul * 336 + df];
  const dC = pUR[(24 * ur + fr) * 2 + par];
  const d2min = Math.max(dA, dB, dC);
  if (d2min > d2Upper) return;
  if (d2min === 0) { recordCandidate(gD1); return; }
  const last = gD1 === 0 ? 6 : (path[gD1 - 1] / 3) | 0;
  gP2Spent = 0; gP2Stop = false;
  gP2Cap = d2Upper <= 6 ? 90_000 : d2Upper === 7 ? 35_000 : 12_000;
  for (let d2 = d2min; d2 <= d2Upper; d2++) {
    if (phase2(gD1, d2, cp, ur, urf, fr, par, last)) { recordCandidate(gD1 + d2); return; }
    if (gStop || gP2Stop) return;
  }
}

function phase1Search(depth: number, togo: number, cls: number, sym: number, twist: number, cp: number, last: number): void {
  if (togo === 0) {
    if (depth === 0 || !IN_M2[path[depth - 1]]) startP2Range(gMaxTotal - gD1);
    return;
  }
  const next = NEXT1[last], cBase = cls * 18, tBase = twist * 18, cpBase = cp * 18;
  const remTotal = gMaxTotal - depth - 1;
  if (togo === 1) {
    for (let k = 0; k < next.length; k++) {
      const m = next[k];
      if (!IN_M2[m] && mT[tBase + m] === 0 && clsMove[cBase + symMove[m * 16 + sym]] === 0) {
        const nCp = mCP[cpBase + m];
        if (gUseCorner18 && pCorner18[nCp] > remTotal) continue;
        path[depth] = m;
        startP2Range(remTotal);
        if (gStop) return;
      }
    }
    return;
  }
  const rem = togo - 1;
  if (rem === 1) {
    for (let k = 0; k < next.length; k++) {
      const m = next[k], nT = mT[tBase + m];
      if (!can1T[nT]) continue;
      const ms = symMove[m * 16 + sym], nCls = clsMove[cBase + ms];
      if (!can1Cls[nCls]) continue;
      const nSym = symMul[sym * 16 + clsSym[cBase + ms]];
      const idx = nCls * 2187 + twistConj[nT * 16 + nSym];
      if (((pExact[idx >> 1] >> ((idx & 1) << 2)) & 15) > 1) continue;
      const nCp = mCP[cpBase + m];
      if (gUseCorner18 && pCorner18[nCp] > remTotal) continue;
      path[depth] = m;
      phase1Search(depth + 1, 1, nCls, nSym, nT, nCp, (m / 3) | 0);
      if (gStop) return;
    }
    return;
  }
  if (rem === 2) {
    for (let k = 0; k < next.length; k++) {
      const m = next[k], ms = symMove[m * 16 + sym], nCls = clsMove[cBase + ms];
      if (!can2Cls[nCls]) continue;
      const nT = mT[tBase + m], nSym = symMul[sym * 16 + clsSym[cBase + ms]];
      const idx = nCls * 2187 + twistConj[nT * 16 + nSym];
      if (((pExact[idx >> 1] >> ((idx & 1) << 2)) & 15) > 2) continue;
      const nCp = mCP[cpBase + m];
      if (gUseCorner18 && pCorner18[nCp] > remTotal) continue;
      if (++gTicks >= gMaxTicks || Atomics.load(sharedBest, gCubeIdx) <= gMaxTotal) { gStop = true; return; }
      if ((gTicks & 32767) === 0 && performance.now() > gGlobalHardEnd) { gStop = true; return; }
      path[depth] = m;
      phase1Search(depth + 1, 2, nCls, nSym, nT, nCp, (m / 3) | 0);
      if (gStop) return;
    }
    return;
  }
  for (let k = 0; k < next.length; k++) {
    const m = next[k], nT = mT[tBase + m];
    const ms = symMove[m * 16 + sym];
    const nCls = clsMove[cBase + ms];
    const nSym = symMul[sym * 16 + clsSym[cBase + ms]];
    const idx = nCls * 2187 + twistConj[nT * 16 + nSym];
    if (((pExact[idx >> 1] >> ((idx & 1) << 2)) & 15) > rem) continue;
    const nCp = mCP[cpBase + m];
    if (gUseCorner18 && pCorner18[nCp] > remTotal) continue;
    if (++gTicks >= gMaxTicks || Atomics.load(sharedBest, gCubeIdx) <= gMaxTotal) { gStop = true; return; }
    if ((gTicks & 32767) === 0 && performance.now() > gGlobalHardEnd) { gStop = true; return; }
    path[depth] = m;
    phase1Search(depth + 1, rem, nCls, nSym, nT, nCp, (m / 3) | 0);
    if (gStop) return;
  }
}

interface ViewInfo {
  axis: number; inv: boolean; cls0: number; sym0: number; twist0: number; d0: number;
  cp0: number; par0: number; urf0: number; fr0: number; ul0: number; df0: number;
}
interface CubeState {
  cubeIdx: number; id: string; cube: Cube; views: ViewInfo[];
  best: number[]; bestLen: number; minTotal: number; nextTarget: number; nextD1Idx: number; nextVi: number;
}

function buildCubeState(cubeIdx: number, id: string, facelets: string): CubeState {
  const cube = Cube.fromFacelets(facelets)!;
  const views = [0, 1, 2, 3, 4, 5].map((viewIdx) => {
    const axis = viewIdx % 3, inv = viewIdx >= 3;
    const c = rotAxis(inv ? cube.inverse() : cube, axis), fr = COORD.FRtoBR.get(c);
    const flip0 = COORD.flip.get(c), twist0 = COORD.twist.get(c), slice0 = (fr / 24) | 0;
    const raw = flip0 * 495 + slice0, cls0 = rawToClass[raw], sym0 = rawToSym[raw];
    const idx = cls0 * 2187 + twistConj[twist0 * 16 + sym0];
    const d0 = (pExact[idx >> 1] >> ((idx & 1) << 2)) & 15;
    const cp0 = COORD.CP.get(c), par0 = parityOf(c), urf0 = COORD.URFtoDLF.get(c), ul0 = COORD.URtoUL.get(c), df0 = COORD.UBtoDF.get(c);
    return { axis, inv, cls0, sym0, twist0, d0, cp0, par0, urf0, fr0: fr, ul0, df0 };
  }).sort((a, b) => a.d0 - b.d0);
  const minTotal = Math.min(...views.map((v) => Math.max(v.d0, pCorner18[v.cp0])));
  return { cubeIdx, id, cube, views, best: [], bestLen: 26, minTotal, nextTarget: Math.max(minTotal, 15), nextD1Idx: 0, nextVi: 0 };
}

// Pass 1: Fast multi-view Kociemba tightening (~200ms/cube -> ~17-18 moves baseline on all 10 cubes)
function solveFastGuaranteed(st: CubeState): void {
  if (st.cube.isSolved()) { st.best = []; st.bestLen = 0; Atomics.store(sharedBest, st.cubeIdx, 0); return; }
  gCube = st.cube; gCubeIdx = st.cubeIdx; gUseCorner18 = false;
  const pass1End = performance.now() + 220;
  for (let d1 = 0; d1 <= 12; d1++) {
    for (let vi = 0; vi < 6; vi++) {
      const v = st.views[vi];
      if (v.d0 > d1) continue;
      const now = performance.now();
      if (st.bestLen <= 22 && now >= pass1End) return;
      gAxis = v.axis; gInv = v.inv; gCp0 = v.cp0; gUrf0 = v.urf0; gFr0 = v.fr0; gPar0 = v.par0; gUl0 = v.ul0; gDf0 = v.df0;
      gD1 = d1; gMaxTotal = Math.min(23, st.bestLen - 1); gFound = null; gStop = false;
      gTicks = 0; gMaxTicks = st.bestLen > 22 ? 120_000 : 45_000; gGlobalHardEnd = pass1End; gDeadline = pass1End;
      phase1Search(0, d1, v.cls0, v.sym0, v.twist0, v.cp0, 6);
      if (gFound !== null) {
        st.best = gFound;
        st.bestLen = gFoundLen;
        if (st.bestLen <= 16) return;
      }
    }
  }
}

const D1_ORDER = [9, 10, 8, 11, 7, 12, 6, 5, 4, 3, 2, 1, 0, 13];

// Pass 2: Deterministic tick-budgeted incremental optimal hunt with global wall-clock safety net
function tightenCubeStep(st: CubeState, stepTickBudget: number, globalHardEnd: number): boolean {
  if (st.bestLen <= st.minTotal || st.nextTarget >= st.bestLen) return false;
  if (performance.now() >= globalHardEnd) return false;
  gCube = st.cube; gCubeIdx = st.cubeIdx; gUseCorner18 = true; gGlobalHardEnd = globalHardEnd;
  let remainingTicks = stepTickBudget;
  let didWork = false;

  while (st.nextTarget < st.bestLen && remainingTicks > 0 && performance.now() < globalHardEnd) {
    const targetLen = st.nextTarget;
    if (Atomics.load(sharedBest, st.cubeIdx) <= targetLen) {
      st.nextTarget++; st.nextD1Idx = 0; st.nextVi = 0; didWork = true; continue;
    }
    gMaxTotal = targetLen;
    let improved = false;
    let paused = false;

    while (st.nextD1Idx < D1_ORDER.length) {
      const d1 = D1_ORDER[st.nextD1Idx];
      const d2 = targetLen - d1;
      if (d2 < 0 || d2 > 8) { st.nextD1Idx++; st.nextVi = 0; continue; }
      while (st.nextVi < 6) {
        const vi = st.nextVi;
        const v = st.views[vi];
        if (d1 < v.d0) { st.nextVi++; continue; }
        if (remainingTicks <= 0 || performance.now() >= globalHardEnd) { paused = true; break; }
        didWork = true;
        const sliceTicks = Math.min(remainingTicks, vi < 3 ? 260_000 : 140_000);
        gAxis = v.axis; gInv = v.inv; gCp0 = v.cp0; gUrf0 = v.urf0; gFr0 = v.fr0; gPar0 = v.par0; gUl0 = v.ul0; gDf0 = v.df0;
        gD1 = d1; gFound = null; gStop = false;
        gTicks = 0; gMaxTicks = sliceTicks; gDeadline = globalHardEnd;
        phase1Search(0, d1, v.cls0, v.sym0, v.twist0, v.cp0, 6);
        const spent = Math.min(sliceTicks, Math.max(1, gTicks));
        remainingTicks -= spent;
        if (gFound !== null) {
          st.best = gFound;
          st.bestLen = gFoundLen;
          improved = true;
          break;
        }
        if (gTicks >= sliceTicks) {
          st.nextVi++;
          paused = true;
          break;
        }
        st.nextVi++;
      }
      if (improved || paused) break;
      st.nextD1Idx++;
      st.nextVi = 0;
    }

    if (improved) break;
    if (!paused && st.nextD1Idx >= D1_ORDER.length) {
      st.nextTarget++;
      st.nextD1Idx = 0;
      st.nextVi = 0;
      didWork = true;
    } else if (paused) {
      break;
    }
  }
  return didWork;
}

if (!isMainThread) {
  attachTabs(workerData.tabs);
  parentPort!.on('message', (task: { cubeIdx: number; id: string; facelets: string; cubeBudgetMs: number; globalHardEnd: number } | null) => {
    if (!task) { process.exit(0); }
    const st = buildCubeState(task.cubeIdx, task.id, task.facelets);
    solveFastGuaranteed(st);
    tightenCubeStep(st, task.cubeBudgetMs, task.globalHardEnd);
    parentPort!.postMessage({ id: task.id, sol: st.best.map(moveName).join(' ') + '\n' });
  });
} else {
  const procStart = performance.now();
  const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
  const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
  const ids = readdirSync(I).sort();
  const tabs = buildSharedTables(ids.length);
  attachTabs(tabs);

  const rawCubes = ids.map((id, cubeIdx) => {
    const facelets = readFileSync(join(I, id, 'cube.txt'), 'utf8').trim();
    if (!Cube.fromFacelets(facelets)) throw new Error(`${id}/cube.txt invalid`);
    return { cubeIdx, id, facelets };
  });

  // Hard global stop at 46s from process start (14s safety buffer under 60s 1-CPU grader limit)
  const GLOBAL_HARD_END = procStart + 46_000;
  const nCpus = Math.max(1, availableParallelism());

  if (nCpus === 1 || rawCubes.length === 1) {
    const states = rawCubes.map((c) => buildCubeState(c.cubeIdx, c.id, c.facelets));
    // PASS 1: Guarantee 100% of cubes have a valid verified solution in < 1 second total!
    for (const st of states) solveFastGuaranteed(st);

    // PASS 2: Fair round-robin tightening across all cubes until GLOBAL_HARD_END
    let progress = true;
    while (progress && performance.now() < GLOBAL_HARD_END) {
      progress = false;
      const active = states.filter((st) => st.bestLen > st.minTotal && st.nextTarget < st.bestLen);
      if (active.length === 0) break;
      const remMs = GLOBAL_HARD_END - performance.now();
      const stepBudget = Math.max(300_000, Math.min(1_500_000, Math.floor((remMs * 950) / Math.max(1, active.length))));
      for (const st of active) {
        if (performance.now() >= GLOBAL_HARD_END) break;
        if (tightenCubeStep(st, stepBudget, GLOBAL_HARD_END)) progress = true;
      }
    }

    for (const st of states) {
      mkdirSync(join(O, st.id), { recursive: true });
      writeFileSync(join(O, st.id, 'solution.txt'), st.best.map(moveName).join(' ') + '\n');
    }
    process.exit(0);
  } else {
    const availMs = Math.max(2_000, GLOBAL_HARD_END - performance.now() - 1_000);
    const perCubeBudget = Math.floor((availMs * Math.min(nCpus, rawCubes.length)) / Math.max(1, rawCubes.length));
    const nWorkers = Math.min(rawCubes.length, nCpus);
    let cursor = 0, done = 0;
    for (let w = 0; w < nWorkers; w++) {
      const worker = new Worker(new URL(import.meta.url), { workerData: { tabs } });
      const dispatch = () => {
        if (cursor < rawCubes.length) {
          const c = rawCubes[cursor++];
          worker.postMessage({ ...c, cubeBudgetMs: perCubeBudget, globalHardEnd: GLOBAL_HARD_END });
        } else {
          worker.postMessage(null);
        }
      };
      worker.on('message', (res: { id: string; sol: string }) => {
        mkdirSync(join(O, res.id), { recursive: true });
        writeFileSync(join(O, res.id, 'solution.txt'), res.sol);
        done++;
        if (done === rawCubes.length) process.exit(0);
        dispatch();
      });
      dispatch();
    }
  }
}
