// Dimensions of the authored Blender kit, in metres. Conversion happens exactly once at asset build time.
export const POOL_KIT = { inner: [7.4, 4.4], rim: 1.245, floor: 0.20,
  steps: [[1.70, .22], [1.38, .42], [1.06, .62], [.74, .80]] };   // quarter-round, down from the back right corner: how far each reaches from it (units), its height over the floor (metres)
export const BOWL_KIT = { scale: .5, base: .53,
  inner: [[.32,.10],[.60,.20],[1.10,.48],[1.63,.88],[1.82,1.22],[1.86,1.34]] };
export function bowlHeight(radius) {
  const p = BOWL_KIT.inner, r = radius / BOWL_KIT.scale;
  let i = 1; while (i < p.length - 1 && p[i][0] < r) i++;
  const [a,b] = [p[i-1],p[i]], t = Math.max(0,Math.min(1,(r-a[0])/(b[0]-a[0])));
  return BOWL_KIT.base + (a[1]+(b[1]-a[1])*t)*BOWL_KIT.scale;
}
