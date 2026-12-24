import { SYMBOL_COUNT, getSymbolUrl } from "@shared/games/dobble/index.js";

let preloadPromise = null;
let iconsLoaded = false;

export function areDobbleIconsLoaded() {
  return iconsLoaded;
}

function loadImage(url) {
  return new Promise((resolve) => {
    const img = new Image();
    img.decoding = "async";
    img.onload = () => {
      if (typeof img.decode === "function") {
        img.decode().catch(() => {}).finally(resolve);
      } else {
        resolve();
      }
    };
    img.onerror = () => resolve();
    img.src = url;
  });
}

export function preloadDobbleIcons() {
  if (iconsLoaded) return Promise.resolve();
  if (preloadPromise) return preloadPromise;

  const tasks = [];
  for (let id = 0; id < SYMBOL_COUNT; id++) {
    const url = getSymbolUrl(id);
    if (url) tasks.push(loadImage(url));
  }

  preloadPromise = Promise.all(tasks).then(() => {
    iconsLoaded = true;
  });

  return preloadPromise;
}
