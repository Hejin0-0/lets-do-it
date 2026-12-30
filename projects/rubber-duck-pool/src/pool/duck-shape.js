// Made by tools/build_duck_assets.py from the duck models (npm run assets:ducks); not edited by hand.
// stride: bytes a vertex; vertices, indices: how many of the solid and of the see-through parts, in that order in public/flock/flock.bin;
// designs: the first index and the count of each one's, how high it stands and the ball its head is (x and y of the middle, radius: hats); spheres: [x, y, z, r] the body floats on;
// head: where a hat sits.
export const DUCK_SHAPE = {
  stride: 28,
  vertices: [128873, 11715], indices: [445794, 64851],
  bounds: [[-0.1005, 0, -0.0834], [0.1006, 0.175, 0.0832]],
  spheres: [[-0.0078, 0.0575, 0, 0.0767], [-0.0571, 0.0435, 0, 0.0434], [0.0215, 0.1195, 0, 0.0555]],
  head: { centre: [0.0215, 0.1195, 0], r: 0.0555 },
  designs: {
    '01-glow_polygon': { solid: [0, 23997], clear: [0, 0], top: 0.1749, head: [0.0235, 0.122, 0.0525] },
    '02-pool_mosaic': { solid: [23997, 23994], clear: [0, 0], top: 0.175, head: [0.0175, 0.125, 0.051] },
    '03-bottle_ship': { solid: [47991, 52239], clear: [0, 21633], top: 0.1749, head: [0.0235, 0.1225, 0.0535] },
    '04-toy_brick': { solid: [100230, 35994], clear: [21633, 0], top: 0.175, head: [0.019, 0.1235, 0.052] },
    '05-crochet_plush': { solid: [136224, 35994], clear: [21633, 0], top: 0.1751, head: [0.021, 0.125, 0.05] },
    '06-foil_balloon': { solid: [172218, 23997], clear: [21633, 0], top: 0.1751, head: [0.0185, 0.1255, 0.0495] },
    '07-yuzu_onsen': { solid: [196215, 23976], clear: [21633, 0], top: 0.2066, head: [0.0175, 0.1295, 0.0505] },
    '08-snorkel_diver': { solid: [220191, 29997], clear: [21633, 0], top: 0.1733, head: [0.0195, 0.1055, 0.049] },
    '09-melon_soda_float': { solid: [250188, 16425], clear: [21633, 16680], top: 0.2237, head: [0.0235, 0.123, 0.0545] },
    '10-lavender_dino': { solid: [266613, 23997], clear: [38313, 0], top: 0.1959, head: [0.035, 0.127, 0.053] },
    '11-honeybee_drip': { solid: [290610, 29997], clear: [38313, 0], top: 0.2013, head: [0.027, 0.1295, 0.054] },
    '12-mini_astronaut': { solid: [320607, 34767], clear: [38313, 7800], top: 0.1907, head: [0.017, 0.11, 0.0495] },
    '13-koi_pond_crystal': { solid: [355374, 30453], clear: [46113, 18738], top: 0.1986, head: [0.0235, 0.123, 0.0535] },
    '14-starlight_aurora': { solid: [385827, 24000], clear: [64851, 0], top: 0.2135, head: [0.024, 0.126, 0.052] },
    '15-clockwork_musicbox': { solid: [409827, 35967], clear: [64851, 0], top: 0.175, head: [0.0325, 0.123, 0.0535] },
  },
};
