# Meshy AI models

Some of the 3D models in the game were generated with [Meshy](https://www.meshy.ai) (text to 3D, "realistic"
style) and then cut down to game size. They are display only: the simulation never reads them.

## What is used where

| Model | Used for | Triangles (near / far) |
|---|---|---|
| hatch, SUV with ski rack, dual-cab ute, light truck, coach | moving traffic and parked cars (`cars.js`, `traffic.js`, `town.js`) | about 2,100–2,700 / 550–700 |
| aluminium tinny, sailing dinghy | boats on the lake (`world.js`) | about 1,700 / 450 |
| mountain gum, snow gum | the trees nearest the camera (`trees.js`), handing over to the procedural trees further out | about 1,500 / 570 |
| granite boulder | rocks nearest the camera (`rocks.js`) | about 700 |
| eastern grey kangaroo, Angus cow, merino sheep | mobs and herds in the paddocks (`animals.js`) | about 1,000–1,400 / 300–400 |

Each vehicle and animal is drawn with its detailed model within a few hundred metres of the camera and its
simplified model beyond (`ModelSet` in `cars.js`). Car paint is white in the texture so each car can be tinted
its own colour; glass, tyres and trim keep theirs. Trees and boulders go through the instanced scatter, which
colours by vertex, so their texture is baked into vertex colours and dropped; tree leaves take their colour from
the satellite image like the procedural trees.

Generated but not used: a chalet, a house and a shop (the player's buildings stay procedural, because they show
fire-resistant cladding, hail roofs and other mitigation, fit the real footprints, and light up at night), a ski
lift tower and chair (there is no lift in Jindabyne), and a jetty (the result was poor).

## Rebuilding

The raw Meshy downloads (GLB, 2048 px textures, 3–5 MB each) are kept outside the repository, in the project
files under `mountainside/meshy/raw/`. To rebuild `src/data/meshy.js` from them:

    npm install
    node tools/prep_meshy.mjs <folder with the raw .glb files> [model names]

The tool simplifies each model to its triangle budgets with meshoptimizer, turns it to face +z, scales it to its
real size in metres, quantises it to 16/8-bit integers and shrinks its texture to a 256–512 px JPEG. Budgets,
sizes and orientation are in the `MODELS` table at the top of the tool. Without `src/data/meshy.js` entries the
game falls back to the procedural models.

## Size

`src/data/meshy.js` is about 2.1 MB, which is what it adds to `dist/index.html`.
