export function parseInitialStoreIdFromUrl(url: URL): number | null {
  const raw = url.searchParams.get("store");
  if (!raw) return null;
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    return null;
  }
  return parsed;
}
