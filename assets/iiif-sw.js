// Service Worker entry point for client-side IIIF rendering.
// A worker must be served from the site it controls, so this file sits at the
// site root and loads the real worker (fetched at build time) from ./iiif-wasm/.
self.IIIF_WASM_BASE = new URL('iiif-wasm/', self.location.href).href;
importScripts(self.IIIF_WASM_BASE + 'sw.js');
