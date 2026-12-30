// What the player set, kept across visits: how loud (0 to 10), how much moves, how large the words are and how fine the
// picture is. A value that is not one of these is left at its default.
const KEY = 'rubber-duck-pool.settings.v1';
export const SETTINGS = { sound: 7, move: ['Full', 'Gentle'], words: ['Small', 'Large'], picture: ['Fine', 'Fast'] };
const valid = (k, v) => (k === 'sound' ? Number.isInteger(v) && v >= 0 && v <= 10 : Array.isArray(SETTINGS[k]) && SETTINGS[k].includes(v));

export function createSettings(store) {
  const now = Object.fromEntries(Object.entries(SETTINGS).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v]));
  try { for (const [k, v] of Object.entries(JSON.parse(store?.getItem(KEY) ?? '{}') ?? {})) if (valid(k, v)) now[k] = v; } catch { /* unreadable: the defaults */ }
  return {
    get: (k) => now[k],
    set(k, v) {
      if (!valid(k, v)) return false;
      now[k] = v;
      try { store?.setItem(KEY, JSON.stringify(now)); } catch { /* storage full or blocked: it lasts this visit */ }
      return true;
    },
  };
}
