# Third-party code

## minamo

The pools' and the slide's water optics in `src/pool/renderer.js` (`POOL_WATER`, `fresnelExact`, `waterPhase`,
`waterPath`, the bounded screen-space refraction in `fsPoolWater`) are ported to this engine's WGSL from minamo's
`src/ocean/waterMaterial.js` and `src/ocean/oceanNodes.js`: https://github.com/kanaworksai-hue/minamo

MIT License

Copyright (c) 2026 東京AI映像合同会社

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

## Leon Sans

The page's lettering (`src/pool/lettering.js`) draws with Leon Sans, a typeface made with code; its source is in
`vendor/leonsans/` unchanged (`vendor/leonsans/VERSION` names the commit): https://github.com/cmiscm/leonsans

MIT License

Copyright (c) 2019 Jongmin Kim

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

## Recorded sound

The recordings in `assets/04_audio` (used by `src/pool/sound.js`) were supplied by the user on 2026-11-05, under these
original names: `ambience/pool-lapping.mp3` was `pool/gentle-lake-waves-lapping-shore.mp3`; `ambience/sea-waves-01.mp3`
and `-02.mp3` were `wave/01.mp3` and `02.mp3`; `sfx/water/water-01.mp3` to `-04.mp3` were `pool/01.mp3` to `04.mp3`;
`sfx/water/water-hand-splash.mp3` and `water-heavy-slosh.mp3` were `pool/hand-splashing-water-in-a-tub.mp3` and
`pool/heavy-water-sloshing-in-a-large-tub.mp3`; `sfx/ducks/duck-01.mp3` to `-12.mp3` were `rubber-duck/01.mp3` to
`12.mp3`. Their source and licence are the user's to record here.

The small sounds in `assets/04_audio/foley` (used by `src/pool/foley.js`, both maps) were cut from these recordings by
`tools/audio/foley.py` on 2026-12-28. All are CC0 1.0 (public domain), so no credit is required. Those marked * were taken
as kept in lumina-sfx (`recipes/_recordings`), whose own licence lets its sounds be rendered, edited and shipped inside a
game but not passed on as a sound pack.

| Sounds | Recording | By | Source |
|---|---|---|---|
| `birds` | Birds Loop | vdr3 * | https://freesound.org/people/vdr3/sounds/393699/ |
| `crickets` | Night crickets | Vrymaa * | https://freesound.org/people/Vrymaa/sounds/734642/ |
| `brook` | Small brook, stream, water sound | SamsterBirdies * | https://freesound.org/people/SamsterBirdies/sounds/584269/ |
| `spout` | Fountain of a Japanese Temple | Joseph Sardin, BigSoundBank | https://bigsoundbank.com/sound-s0913.html |
| `hearth` | Fire_Burning_03.flac | wwstudioswastaken * | https://freesound.org/people/wwstudioswastaken/sounds/624425/ |
| `hearth` | Fireplace wood crackling | Sadiquecat * | https://freesound.org/people/Sadiquecat/sounds/707262/ |
| `rain` | Light Rain | soundrecorder7 * | https://freesound.org/people/soundrecorder7/sounds/167034/ |
| `hum` | Neon or transformer #2 | Joseph Sardin, BigSoundBank | https://bigsoundbank.com/sound-s2119.html |
| `ticks` | Timer #2 | Joseph Sardin, BigSoundBank | https://bigsoundbank.com/sound-s0082.html |
| `gull0`, `gull1`, `gull2` | Gulls on the Harbor | Joseph Sardin, BigSoundBank | https://bigsoundbank.com/sound-s2573.html |
| `chime0`, `chime1`, `chime2` | Cluster Chimes #1 | Joseph Sardin, BigSoundBank | https://bigsoundbank.com/sound-s2687.html |
| `wings` | wingflap_fast.wav | philberts * | https://freesound.org/people/philberts/sounds/71417/ |
| `boom0`, `boom1` | Fireworks far Away | Joseph Sardin, BigSoundBank | https://bigsoundbank.com/sound-s1050.html |
| `rocket` | Fireworks #1 | Joseph Sardin, BigSoundBank | https://bigsoundbank.com/sound-s0831.html |
| `bump0`, `bump1`, `boing` | Ball Rebounds | Joseph Sardin, BigSoundBank | https://bigsoundbank.com/sound-s1045.html |
| `land` | Balloon against wall #1 | Joseph Sardin, BigSoundBank | https://bigsoundbank.com/sound-s1825.html |
| `glass` | Turning a Small Hour Glass.wav | el_boss | https://freesound.org/people/el_boss/sounds/625655/ |
| `dial`, `switch` | Light Switch On Off.flac | qubodup * | https://freesound.org/people/qubodup/sounds/183994/ |
| `dial` | Crackling Radio #1 | Joseph Sardin, BigSoundBank | https://bigsoundbank.com/sound-s0312.html |
| `lidOpen`, `lidShut` | Tapedeck open and closing | stecman * | https://freesound.org/people/stecman/sounds/376059/ |
| `lidOpen` | Wooden Chest Open.wav | The_Frisbee_of_Peace * | https://freesound.org/people/The_Frisbee_of_Peace/sounds/573654/ |
| `lidShut` | Wooden Chest Lid Close.wav | The_Frisbee_of_Peace * | https://freesound.org/people/The_Frisbee_of_Peace/sounds/573648/ |
| `sit`, `stand`, `cloth` | Foley_Clothes_Jacket_Whoosh_Sequence_Stereo.wav | Nox_Sound * | https://freesound.org/people/Nox_Sound/sounds/495390/ |
| `sit`, `stand` | piece_of_wood_thrown_or_dropped.wav | vibe_crc * | https://freesound.org/people/vibe_crc/sounds/59319/ |
| `bookOpen`, `bookShut`, `stamp` | buchklapp | opriema * | https://freesound.org/people/opriema/sounds/749741/ |
| `bookOpen`, `page` | Page Flip | qubodup * | https://freesound.org/people/qubodup/sounds/442858/ |
| `pencil` | Pencil, signature #1 | Joseph Sardin, BigSoundBank | https://bigsoundbank.com/sound-s3236.html |
| `stamp` | open-cardboard-box-compartment.wav | newagesoup * | https://freesound.org/people/newagesoup/sounds/364740/ |
| `key0` | Typewriter, Key | Joseph Sardin, BigSoundBank | https://bigsoundbank.com/sound-s2842.html |
| `squeal`, `crank` | squeaky valve thing | Lynxmoth | https://freesound.org/people/Lynxmoth/sounds/807417/ |
| `squeal` | Faucet 1 | Timmeh515 * | https://freesound.org/people/Timmeh515/sounds/413283/ |
| `crank` | Pulling a lever.mp3 | A_Kuha * | https://freesound.org/people/A_Kuha/sounds/676412/ |
| `puff0`, `puff1` | Pumping bicycle air pump | 13GPanska_Lakota_Jan | https://freesound.org/people/13GPanska_Lakota_Jan/sounds/378359/ |
| `deflate` | balloon deflate | hareball101 | https://freesound.org/people/hareball101/sounds/326756/ |
| `soap0`, `soap1`, `soap2` | Bubbles Burst | Joseph Sardin, BigSoundBank | https://bigsoundbank.com/sound-s1074.html |
| `bubbles` | Water bubbles | Joseph Sardin, BigSoundBank | https://bigsoundbank.com/sound-s0150.html |
| `ice` | Ice cubes in a glass #1 | Joseph Sardin, BigSoundBank | https://bigsoundbank.com/sound-s2123.html |
| `fruit`, `boat` | Scooping Water with Plastic Watering Can | qubodup * | https://freesound.org/people/qubodup/sounds/210424/ |
| `blend` | Blender.mp3 | bmusic92 | https://freesound.org/people/bmusic92/sounds/232915/ |
| `clink` | Glass jar - Open & close | Vrymaa * | https://freesound.org/people/Vrymaa/sounds/734624/ |
| `cork` | Glass lid on.wav | BillyPalmer * | https://freesound.org/people/BillyPalmer/sounds/434999/ |
| `cork` | Opening_Jar_Pop.wav | vcspran * | https://freesound.org/people/vcspran/sounds/344607/ |
| `pour` | pouring milk in to metal jug.wav | greatsoundstube * | https://freesound.org/people/greatsoundstube/sounds/628846/ |
| `fizz` | Sparkling water | Joseph Sardin, BigSoundBank | https://bigsoundbank.com/sound-s0230.html |
| `hiss` | Water that burns | Joseph Sardin, BigSoundBank | https://bigsoundbank.com/sound-s0202.html |
| `ding` | Counter Bell #3 | Joseph Sardin, BigSoundBank | https://bigsoundbank.com/sound-s2531.html |
| `bell` | Small Bell #1 | Joseph Sardin, BigSoundBank | https://bigsoundbank.com/sound-s0292.html |
| `bowl` | Tibetan bowl struck #2 | Joseph Sardin, BigSoundBank | https://bigsoundbank.com/sound-s2553.html |
| `string0`, `string1` | Nylon Plucks | bangcorrupt | https://freesound.org/people/bangcorrupt/sounds/833157/ |
| `burp` | Whoopee Cushion | FlashTrauma | https://freesound.org/people/FlashTrauma/sounds/398284/ |
| `oar` | Rowing slowly | Joseph Sardin, BigSoundBank | https://bigsoundbank.com/sound-s1514.html |
| `oar`, `boat` | rowing boat from inside.wav | Fenodyrie * | https://freesound.org/people/Fenodyrie/sounds/588307/ |
| `creak` | Big door creak.wav | jemburyturner * | https://freesound.org/people/jemburyturner/sounds/273466/ |
| `drip0`, `drip1` | Waterdrop falling on water surface | damarlo * | https://freesound.org/people/damarlo/sounds/736528/ |
| `fish` | Water Splash | felix.blume * | https://freesound.org/people/felix.blume/sounds/434978/ |
| `cast` | Fishing reel, fast | Joseph Sardin, BigSoundBank | https://bigsoundbank.com/sound-s1435.html |
| `reel` | Fishing reel, slow | Joseph Sardin, BigSoundBank | https://bigsoundbank.com/sound-s1437.html |
| `camera` | Old SLR film camera film advance lever and shutter button click | khenshom * | https://freesound.org/people/khenshom/sounds/516486/ |

## Surface scans

The images in `public/sanctuary/scans` (used by `src/sanctuary/scan-surfaces.js`) are the 1K colour and OpenGL normal
maps of these scans, resized and saved as WebP on 2026-12-22. All are CC0 1.0 (public domain), so no credit is required.

| Files | Scan | Source |
|---|---|---|
| `stone-blocks` | Japanese Stone Wall | https://polyhaven.com/a/japanese_stone_wall |
| `bark` | Japanese Camphor Bark | https://polyhaven.com/a/japanese_camphor_bark |
| `soil` | Brown Mud Leaves 01 | https://polyhaven.com/a/brown_mud_leaves_01 |
| `terracotta` | Red Plaster Weathered | https://polyhaven.com/a/red_plaster_weathered |
| `stone-plain` | Rock020 | https://ambientcg.com/a/Rock020 |
| `wood-grain` | Wood051 | https://ambientcg.com/a/Wood051 |
| `limestone` | Tiles142 | https://ambientcg.com/a/Tiles142 |
| `ironpaint` | PaintedMetal006 | https://ambientcg.com/a/PaintedMetal006 |
| `boulder` | Rock Boulder Dry | https://polyhaven.com/a/rock_boulder_dry |

`bark` and the last three are used by `src/sanctuary/finishes.js`: their slope and roughness are packed into one picture, `-relief`.

Licences: https://polyhaven.com/license and https://docs.ambientcg.com/license/
