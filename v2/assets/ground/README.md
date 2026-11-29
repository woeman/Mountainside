# Ground textures (Will, 29 Nov 2026)

Three square, top-down ground textures made for Mountainside: summer alpine grassland, irrigated pasture / mown
lawn, and eucalyptus forest floor. 1254 x 1254 px, stored here as quality-95 JPEG (converted from the supplied
PNGs). tools/prep_ground.py makes them seamless (half-offset cross-fade), resizes them to the atlas tile size and
derives a height map from their fine luminance detail.

Batch 02 (same day): weathered granite scree, granite lake shore, cleared earth and gravel. They replace the
procedural granite and soil tiles, and the lake shore one draws the draw-down beach.
