export const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
export const sumBy = <T>(xs: T[], f: (x: T) => number) => xs.reduce((a, x) => a + f(x), 0);
export const groupBy = <T, K extends string | number>(xs: T[], f: (x: T) => K) => {
  const m = new Map<K, T[]>(); xs.forEach((x) => { const k = f(x); const arr = m.get(k); if (arr) arr.push(x); else m.set(k, [x]); }); return m;
};
export const indexBy = <T, K extends string>(xs: T[], f: (x: T) => K) => new Map(xs.map((x) => [f(x), x] as const));
export const median = (xs: number[]) => { if (!xs.length) return 0; const s = [...xs].sort((a, b) => a - b); const m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
export const unique = <T>(xs: T[]) => [...new Set(xs)];
