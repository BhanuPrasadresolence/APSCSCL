// Central loader for the seed JSON files served from the site's data/ folder.
// The path is relative (BASE_URL is "./"), so the site works from any folder on any static host.
const cache = new Map<string, Promise<any>>();

export function loadJson<T = any>(file: string): Promise<T> {
  let pending = cache.get(file);
  if (!pending) {
    pending = fetch(`${import.meta.env.BASE_URL}data/${file}.json`).then((res) => {
      if (!res.ok) throw new Error(`Could not load data/${file}.json (HTTP ${res.status}).`);
      return res.json();
    });
    cache.set(file, pending);
    pending.catch(() => cache.delete(file)); // let "Retry" fetch it again
  }
  return pending;
}
