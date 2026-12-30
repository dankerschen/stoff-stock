// Pure logic (no browser APIs), so it can be tested with Node.

/** "1,5" or "1.5" → 1.5. Anything else → null. */
export function num(v) {
  const s = String(v ?? '').trim().replace(',', '.');
  if (!/^-?(\d+(\.\d*)?|\.\d+)$/.test(s)) return null;
  return Number(s);
}

export const fmt = (n, digits = 2) => Number(n.toFixed(digits)).toLocaleString('en-GB', { maximumFractionDigits: digits });

/** Fabric totals: length in metres, width in centimetres. */
export function fabricTotals(items) {
  let m = 0, m2 = 0, partial = false;
  for (const f of items) {
    const l = num(f.length), w = num(f.width);
    if (l != null) m += l;
    if (l != null && w != null) m2 += (l * w) / 100;
    if (l == null || w == null) partial = true;
  }
  return { m, m2, partial };
}

/**
 * Is a number field acceptable? Empty is fine. `error` blocks saving; `unusual` only asks.
 * positive: zero is not allowed. low / high: outside this range is probably a typo.
 */
export function checkNumber(v, { positive = false, low, high } = {}) {
  if (!String(v ?? '').trim()) return {};
  const n = num(v);
  if (n == null) return { error: 'Enter a number, for example 1.5.' };
  if (n < 0 || (positive && n === 0)) return { error: positive ? 'Enter a number above 0.' : 'This cannot be below 0.' };
  return (low != null && n < low) || (high != null && n > high) ? { unusual: true } : {};
}

/** What is left after cutting, as a field value. null if the cut is not possible. */
export function cutLength(length, cut) {
  const l = num(length), c = num(cut);
  if (l == null || c == null || c <= 0 || c > l + 1e-9) return null;
  return String(Math.max(0, Math.round((l - c) * 100) / 100));
}

export function progress(tasks = []) {
  const real = tasks.filter(t => t.text?.trim());
  return real.length ? Math.round(100 * real.filter(t => t.done).length / real.length) : null;
}

/** A timestamp for a local edit that is always newer than the version being edited. */
export const stamp = (prev, now = Date.now()) => Math.max(now, (prev?.updatedAt || 0) + 1);

/** A record arriving from the cloud. Returns what to store, or null to keep the local one. */
export function mergeRemote(local, remote) {
  if (local && local.updatedAt > remote.updatedAt) return null;       // local is newer: it gets pushed later
  if (local && local.updatedAt === remote.updatedAt && !local.dirty) return null;
  return { ...remote, dirty: 0 };
}

/** A record from a backup file. A backup also brings back things deleted since it was made. */
export function mergeImport(local, backup, now = Date.now()) {
  if (backup.deleted) return null;
  if (!local) return { ...backup, dirty: 1 };
  if (local.deleted) return { ...backup, updatedAt: stamp(local, now), dirty: 1 };
  return backup.updatedAt > local.updatedAt ? { ...backup, dirty: 1 } : null;
}

export const validRecord = r =>
  !!r && typeof r.id === 'string' && /^[\w-]{1,80}$/.test(r.id) && typeof r.type === 'string' && Number.isFinite(r.updatedAt);
