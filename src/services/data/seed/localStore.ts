// Browser-only persistence used by the SEED provider for things the user creates in the demo
// (assessment submissions, movement plans, transfer decisions, generated-report history).
// Records written here are tagged with provenance "user-local" so they are never confused with
// seed or real data. The API provider does not use this.
const PREFIX = 'apscscl-demo:';

export const localStore = {
  read<T>(key: string, fallback: T): T {
    try {
      const raw = window.localStorage.getItem(PREFIX + key);
      return raw ? (JSON.parse(raw) as T) : fallback;
    } catch {
      return fallback;
    }
  },
  write<T>(key: string, value: T): void {
    try {
      window.localStorage.setItem(PREFIX + key, JSON.stringify(value));
    } catch {
      /* storage full or disabled — the demo keeps working in memory */
    }
  },
  clearAll(): void {
    Object.keys(window.localStorage).filter((k) => k.startsWith(PREFIX)).forEach((k) => window.localStorage.removeItem(k));
  },
};
