// Hosted edition serves a pinned local module. GitHub Pages has no Node asset route.
export const THREE=await import(document.body.dataset.hosted==='true'
  ? './vendor/three.module.js'
  : 'https://cdn.jsdelivr.net/npm/three@0.169.0/build/three.module.min.js');
