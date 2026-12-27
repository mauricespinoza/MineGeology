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

**Leaves** (`game/src/world/foliage.ts`): the shader works them out from the position on each face, so there is no texture to blur. How large they are drawn follows the distance, see `far-plants-and-grass.md`.

## Left open

- The frame rate on a real phone or tablet has not been measured; the checks ran on a software renderer.
