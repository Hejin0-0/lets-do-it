# Pool seats

Three places to sit: the pool chair on the stone by the big pool, the sea chair on the lawn looking over the round
pool and the beach to the sea, and the lounger on the beach facing the water. Sitting eases the camera to just behind and above the
chair; orbiting from there turns round what the chair looks at; the hook's `resetView()` goes back.

## Sub-features

- a click on a chair where it is drawn; the hook's `sit(i)`.
- the word "Sit" over a chair: under the mouse, and by itself after 8 s with nothing touched, at most twice, until the player has sat once.
- a press on the cooler leans in to the things on its lid: the radio, the clock, the logbook, the boat's bell and the key home; Escape leans back.
- in a narrow window the seated look turns toward the cooler, so that the things stay in view (`seatLook`, lid.js).

## How to get to it (user POV)

- Click a deck chair (on the stone by the big pool, on the lawn above the round pool) or the lounger left of the cabana.

## Driving it with probe

`--serve projects/rubber-duck-pool/dist --webgpu --eval "$(cat drive/pool-seats.js)"`. For each seat the script clicks the canvas at `__pool.toPx(__pool.spots().seats[i].chair)`, goes back, then sits by the hook. Proof: the camera's eye ends within 0.02 of the seat's eye (`off`), four times.

## Gotchas

- The eye is worked out from `state().camera` (az, el, dist, target), the way the view places it.
- Wait out the ease (1.1 s to a seat, 0.7 s back) before reading the camera.
