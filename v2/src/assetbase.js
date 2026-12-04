// Where the files beside the page live (music, weather sounds, building textures). The one-file build
// (tools/build.mjs, dist/index.html) reads them from ../assets/ in the repository; the web build
// (tools/build-web.mjs) copies them to assets/ beside the page. Both set __ASSET_BASE__.
export const ASSET_BASE = typeof __ASSET_BASE__ !== 'undefined' ? __ASSET_BASE__ : 'assets/';
// The one-file build also carries the small building textures inside the page (a page opened from disk may not
// read image files into WebGL); the web build leaves this null and fetches them.
export const ARCH_INLINE = typeof __ARCH_TEX__ !== 'undefined' ? __ARCH_TEX__ : null;
