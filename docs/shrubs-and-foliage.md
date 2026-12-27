# Detailed shrubs and trees

## What changed

The shrubs were one plain green box each, the same in every environment, and the trees a few plain boxes. Both are still blocky, but are now built of many small clumps with leaves drawn on them.

![Before and after](img/plants-before-after.jpg)

**Shrubs** (`game/src/world/shrubs.ts`): two or three kinds in each environment, eight in all.

| Environment | Kinds |
| --- | --- |
| Temperate | litre (dense, dark dome), colliguay (open, grey-green, on bare stems), romerillo (low, light green, cream flowers) |
| Forest | maqui (leafy dome), chilco (arching, red flowers), fern |
| Desert | tola (stiff grey-green bush), coirón (straw-coloured tussock) |

![The kinds of shrub](img/shrub-kinds.jpg)

They stand on the same cells as before (`shrubAt` in `treeplaces.ts`), and are never taller than 3.5 m, so the student (eyes at 4.6 m) still sees the rocks over them. A shrub sinks with its block when the block is dug.

**Trees** (`game/src/world/trees.ts`): the same five species, places and heights, with tapering, forking trunks and crowns of 20 to 50 clumps. Their greens are somewhat lighter, since the crowns looked almost black.

**Leaves** (`game/src/world/foliage.ts`): the shader works them out from the position on each face, so there is no texture to blur: they stay sharp at any zoom. Leaves smaller than a pixel fade into the plain colour, so far crowns do not shimmer.

## Performance

| Distance | Trees | Shrubs |
| --- | --- | --- |
| Near | in full, to 95 m | in full, to 120 m |
| Middle | a few boxes with leaves, to 240 m | a simple dome, on the finely drawn chunks |
| Far | a trunk and one box | two steps, in the chunk mesh |

Triangles drawn, before and after, at the same viewpoints: forest 1.04-1.11 M to 1.06-1.21 M; temperate 0.12-0.33 M to 0.20-0.46 M; desert 0.09-0.13 M to 0.10-0.15 M. On a device that stays below 20 frames per second the leaves are switched off together with the rock patterns.

## Left open

- The frame rate on a real phone or tablet has not been measured; the checks ran on a software renderer.
- Trees do not sink when the block under them is dug.
