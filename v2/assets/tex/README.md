# Building material textures (Will, Dec 2026)

Seven 512 px WebP photo textures from Will's Documents: concrete, brick, sandstone, timber, painted timber,
corrugated iron and galvanised corrugated iron. `src/render/archtex.js` loads them after the first frames into
one texture array shared by every building material; until then (or if the files are missing) buildings use
their procedural patterns. Each is applied as grain around its own mean, so a building keeps its paint colour.
