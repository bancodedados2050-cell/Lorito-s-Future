import { resolveAssetPath } from './assetPath';

export const PLAYER_SHIP_IMAGE_PATH = resolveAssetPath('assets/aistudio/Nave_Neon_Rumo_ao_Futuro_aeb2b895.png');

const CROP_X = 415;
const CROP_Y = 184;
const CROP_W = 805;
const CROP_H = 464;

let cachedCanvas: HTMLCanvasElement | null = null;
let cachedDataUrl: string | null = null;
let loadStarted = false;
const listeners = new Set<() => void>();

function notifyListeners() {
  listeners.forEach((cb) => cb());
}

function buildExtractedShip(img: HTMLImageElement) {
  const off = document.createElement('canvas');
  off.width = CROP_W;
  off.height = CROP_H;
  const ctx = off.getContext('2d');
  if (!ctx) return;

  ctx.drawImage(img, CROP_X, CROP_Y, CROP_W, CROP_H, 0, 0, CROP_W, CROP_H);

  try {
    const imgData = ctx.getImageData(0, 0, CROP_W, CROP_H);
    const data = imgData.data;
    const total = CROP_W * CROP_H;

    const isSpaceBg = (idx: number) => {
      const p = idx * 4;
      const r = data[p];
      const g = data[p + 1];
      const b = data[p + 2];
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      return lum < 55 && g < 65 && r < 48;
    };

    const visited = new Uint8Array(total);
    const queue = new Int32Array(total);
    let head = 0;
    let tail = 0;

    const enqueue = (x: number, y: number) => {
      const idx = y * CROP_W + x;
      if (!visited[idx] && isSpaceBg(idx)) {
        visited[idx] = 1;
        queue[tail++] = idx;
      }
    };

    for (let x = 0; x < CROP_W; x++) {
      enqueue(x, 0);
      enqueue(x, CROP_H - 1);
    }
    for (let y = 0; y < CROP_H; y++) {
      enqueue(0, y);
      enqueue(CROP_W - 1, y);
    }

    while (head < tail) {
      const idx = queue[head++];
      const x = idx % CROP_W;
      const y = (idx / CROP_W) | 0;
      if (x > 0) enqueue(x - 1, y);
      if (x + 1 < CROP_W) enqueue(x + 1, y);
      if (y > 0) enqueue(x, y - 1);
      if (y + 1 < CROP_H) enqueue(x, y + 1);
    }

    // Remove isolated tiny background stars left outside the ship hull
    const shipMask = new Uint8Array(total);
    let bestComponentCount = 0;
    const compQueue = new Int32Array(total);
    const compVisited = new Uint8Array(total);

    for (let i = 0; i < total; i++) {
      if (visited[i] || compVisited[i]) continue;
      let cHead = 0;
      let cTail = 0;
      compVisited[i] = 1;
      compQueue[cTail++] = i;
      while (cHead < cTail) {
        const cur = compQueue[cHead++];
        const cx = cur % CROP_W;
        const cy = (cur / CROP_W) | 0;
        if (cx > 0) {
          const n = cur - 1;
          if (!visited[n] && !compVisited[n]) {
            compVisited[n] = 1;
            compQueue[cTail++] = n;
          }
        }
        if (cx + 1 < CROP_W) {
          const n = cur + 1;
          if (!visited[n] && !compVisited[n]) {
            compVisited[n] = 1;
            compQueue[cTail++] = n;
          }
        }
        if (cy > 0) {
          const n = cur - CROP_W;
          if (!visited[n] && !compVisited[n]) {
            compVisited[n] = 1;
            compQueue[cTail++] = n;
          }
        }
        if (cy + 1 < CROP_H) {
          const n = cur + CROP_W;
          if (!visited[n] && !compVisited[n]) {
            compVisited[n] = 1;
            compQueue[cTail++] = n;
          }
        }
      }
      // Keep the main ship + its attached thruster flames; discard small detached star specks
      if (cTail > 800 || cTail > bestComponentCount) {
        if (cTail > bestComponentCount) bestComponentCount = cTail;
        if (cTail > 800) {
          for (let k = 0; k < cTail; k++) shipMask[compQueue[k]] = 1;
        }
      }
    }

    for (let y = 0; y < CROP_H; y++) {
      for (let x = 0; x < CROP_W; x++) {
        const idx = y * CROP_W + x;
        const p = idx * 4;
        if (!shipMask[idx]) {
          data[p + 3] = 0;
          continue;
        }
        // Soften outer anti-aliased edge adjacent to removed space background
        const touchesVoid =
          (x > 0 && !shipMask[idx - 1]) ||
          (x + 1 < CROP_W && !shipMask[idx + 1]) ||
          (y > 0 && !shipMask[idx - CROP_W]) ||
          (y + 1 < CROP_H && !shipMask[idx + CROP_W]);
        if (touchesVoid) {
          const r = data[p];
          const g = data[p + 1];
          if (r < 55 && g < 85) {
            data[p + 3] = 110;
          }
        }
        // Feather left thruster trails smoothly at the left crop boundary
        if (x < 56) {
          const fade = Math.max(0, x / 56);
          data[p + 3] = Math.round(data[p + 3] * fade);
        }
      }
    }

    ctx.putImageData(imgData, 0, 0);
    cachedCanvas = off;
    cachedDataUrl = off.toDataURL('image/png');
    notifyListeners();
  } catch {
    cachedCanvas = off;
    notifyListeners();
  }
}

export function ensurePlayerShipLoaded(): void {
  if (loadStarted || typeof window === 'undefined') return;
  loadStarted = true;
  const img = new Image();
  img.src = PLAYER_SHIP_IMAGE_PATH;
  img.onload = () => buildExtractedShip(img);
}

export function getExtractedShipCanvas(): HTMLCanvasElement | null {
  ensurePlayerShipLoaded();
  return cachedCanvas;
}

export function getExtractedShipDataUrl(): string | null {
  ensurePlayerShipLoaded();
  return cachedDataUrl;
}

export function subscribePlayerShipSprite(cb: () => void): () => void {
  ensurePlayerShipLoaded();
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}
