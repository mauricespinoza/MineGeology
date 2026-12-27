# Plants that keep their shape at every distance, and blades of grass

![Before and after](img/far-plants-and-grass.jpg)

## Far plants

Trees and shrubs used to change to simpler boxes at fixed distances, and their leaves faded out within a few tens of metres on a phone, so the student saw them change on the way.

- **Pictures** (`pictures.ts`). Each kind's own model is drawn once at the start, from eight sides and three heights of the eye, into an atlas of colours and one of surface directions. Far away a plant is one rectangle turned to the eye that shows the picture from the right side, lit by the same sun. It costs 2 triangles, against 20 for the old far box.
- **No jump** (`planting.ts`). Models give way to pictures between 78 and 100 % of their reach (130 m for trees, 85 m for shrubs), pixel by pixel and by each plant's own distance, on the graphics chip.
- **Leaves at every distance** (`foliage.ts`). Leaves are drawn larger the farther the plant, so that each covers about two pixels, and one size blends into the next.
- Plants stand on the ground as it is drawn, in fine or coarse blocks, and sink with a block that is dug.
- The atlas is drawn again if the phone drops it while the app is in the background.

## Grass

`grass.ts` lays blades in tufts on the grass patches (medium level) and, thinner, on the ground of the vegetation. Long, arching grass with violet flowers in the forest; annual grass with straw tips and yellow and white flowers on temperate land; short, stiff grass in the desert. The tallest is about 1.2 m, a quarter of the height of the eyes. None grows on rock, water, dug blocks or ground stained by alteration.

Each tuft shrinks into the ground at its own distance, up to 64 m, so the grass thins out little by little. Beyond, the ground's pattern (`rockPattern.ts`) goes on with tufts and broad drier and greener patches.

## Cost

Triangles drawn at the same viewpoints, before and after:

| Land | Before | After |
| --- | --- | --- |
| Forest | 1.03-1.21 M | 0.54-0.83 M |
| Temperate | 0.15-0.46 M | 0.22-0.57 M |
| Desert | 0.10-0.15 M | 0.12-0.38 M |

On a software renderer a frame took between about 0.7 and 1.6 times as long as before, since pictures and blades cost more per pixel. The frame rate on a real phone has not been measured.

On a device that stays below 20 frames per second the rock patterns go first. If that is not enough, plants turn into pictures and grass thins out nearer by, in steps down to half the distance. The leaves are no longer switched off.
