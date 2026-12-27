# The title: a geologist at work, a stone logo and music

## What was built

- **A title before the list of scenarios.** The student's own figure (`Tu geólog@`) stands close up and mines a wall of rock: four blows crack a block of copper ore, it breaks, the ore pops out and a new block takes its place. The camera sways a little, clouds drift and a condor glides by.
- **The 3D model behind it.** A voxel cut of Quebrada Los Litres, with the dipping beds of its lithology block along the cut face. `tools/make-title-landscape.mjs` thins the scenario to voxels of 20 m and writes `src/title/landscape.bin` (about 11 kB), so the title never downloads a scenario. The scenario is not named on the title.
- **A new logo.** Heavy block letters of cracked stone in perspective, drawn on a canvas from a font of our own (`src/ui/logo.ts`). The first O of "Geology" is a geode. No picture, letter or texture of another game is used; the same goes for the blocks (`src/title/blocks.ts`).
- **«Elegir escenario»** leads to the list, over the same scene, now darker and seen from farther away. The address becomes `#escenarios`, so the browser's back button returns to the title and «Cambiar de escenario» in a scenario goes straight to the list.
- **Music on the title and the list of scenarios.** An original tune of sixteen bars in G major at 96 beats a minute, for kalimba, plucked strings, bass and a soft shaker (`src/audio/theme.ts`), synthesised like the rest of the sound. It tries to start as the title opens, which some browsers allow. Phones allow no sound before the first tap, so there the button at the top right says «Toca para oír la música», and the first tap anywhere starts it. It goes on without a break from the title to the list. The same button turns it off, and that choice is the same one kept for the game. Inside a scenario the music chosen there plays, as before.

## On a phone

- The logo and the button show at once; the 3D scene fades in when it is ready, and without WebGL the title works without it.
- After about a second and a half of slow frames the scene drops to one pixel per point, and then drops its shadows. It stops while the page is hidden.
- With "reduce motion" set on the device the geologist still digs, but the camera, the clouds and the condor keep still. The first version showed a still picture there, which looked broken.

## Checks

- Unit tests (`tests/title.test.ts`): the timing of the blows, the land file and its mesh, and the tune.
- `e2e/walk.mjs` and `e2e/kinematics.mjs` go through the title.
- In an emulated browser: phone upright and sideways, tablet and desktop. The tune was measured at an RMS level of 0.036, in line with the other styles.

## Left open

- Speed and sound have not been checked on a real phone.
- The letters of the buttons are Jersey 15 (SIL Open Font License, `src/title/JERSEY-15-LICENSE.txt`).
