import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { animations, MOTIONS, type Motion } from './animations';
import { getActiveMotion, getAnimationFrameIndex, getCanvasBackingSize, getNormalizedFramePlacement, renderPoseFrame } from './animationLogic';
import { reportError } from './errorReporting';
export type { Motion } from './animations';

type PetCanvasProps = {
  motion: Motion;
  speed: number;
  size: number;
  flip: boolean;
  paused: boolean;
};

const DISPLAY_SIZE = 100;
const SPRITE_WIDTH = 672;
const SPRITE_HEIGHT = 240;
const BOUNDS_ALPHA_THRESHOLD = 16;

function prepareFrames(image: HTMLImageElement, count: number): HTMLCanvasElement[] {
  const width = image.naturalWidth;
  const height = image.naturalHeight;
  const cellWidth = width / count;
  const strip = document.createElement('canvas');
  strip.width = width;
  strip.height = height;
  const context = strip.getContext('2d', { willReadFrequently: true });
  if (!context) return [];
  context.drawImage(image, 0, 0);

  const pixels = context.getImageData(0, 0, width, height);
  const { data } = pixels;

  // A few authored strips place adjacent poses close enough that a frame cell
  // contains a detached tail/body fragment from its neighbor. Remove only
  // secondary connected shapes that touch a cell's vertical edge; keep the
  // main pose and interior accents such as sleep marks and paw sparks.
  for (let frame = 0; frame < count; frame++) {
    const left = Math.floor(frame * cellWidth);
    const right = Math.floor((frame + 1) * cellWidth);
    const cellWidthPx = right - left;
    const visited = new Uint8Array(cellWidthPx * height);
    const queue = new Int32Array(cellWidthPx * height);
    const components: { pixels: number[]; touchesEdge: boolean }[] = [];

    for (let localY = 0; localY < height; localY++) {
      for (let localX = 0; localX < cellWidthPx; localX++) {
        const seed = localY * cellWidthPx + localX;
        const sourceIndex = (localY * width + left + localX) * 4;
        if (visited[seed] || data[sourceIndex + 3] <= BOUNDS_ALPHA_THRESHOLD) continue;

        let head = 0;
        let tail = 0;
        let touchesEdge = false;
        const componentPixels: number[] = [];
        visited[seed] = 1;
        queue[tail++] = seed;
        while (head < tail) {
          const pixel = queue[head++];
          const x = pixel % cellWidthPx;
          const y = Math.floor(pixel / cellWidthPx);
          componentPixels.push(pixel);
          if (x === 0 || x === cellWidthPx - 1) touchesEdge = true;

          for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
              if (dx === 0 && dy === 0) continue;
              const nextX = x + dx;
              const nextY = y + dy;
              if (nextX < 0 || nextX >= cellWidthPx || nextY < 0 || nextY >= height) continue;
              const next = nextY * cellWidthPx + nextX;
              const nextIndex = (nextY * width + left + nextX) * 4;
              if (visited[next] || data[nextIndex + 3] <= BOUNDS_ALPHA_THRESHOLD) continue;
              visited[next] = 1;
              queue[tail++] = next;
            }
          }
        }
        components.push({ pixels: componentPixels, touchesEdge });
      }
    }

    let mainComponent = 0;
    for (let i = 1; i < components.length; i++) {
      if (components[i].pixels.length > components[mainComponent].pixels.length) mainComponent = i;
    }
    for (let i = 0; i < components.length; i++) {
      if (i === mainComponent || !components[i].touchesEdge) continue;
      for (const pixel of components[i].pixels) {
        const x = pixel % cellWidthPx;
        const y = Math.floor(pixel / cellWidthPx);
        data[(y * width + left + x) * 4 + 3] = 0;
      }
    }
  }
  context.putImageData(pixels, 0, 0);

  const bounds = Array.from({ length: count }, (_, frame) => {
    const left = Math.floor(frame * cellWidth);
    const right = Math.floor((frame + 1) * cellWidth);
    let minX = right;
    let minY = height;
    let maxX = left;
    let maxY = 0;
    for (let y = 0; y < height; y++) {
      for (let x = left; x < right; x++) {
        // Ignore nearly transparent fringe pixels when measuring the pose.
        // They can sit far outside the painted cat and shrink the normalized
        // walk/run sprite even though they are effectively invisible.
        if (data[(y * width + x) * 4 + 3] > BOUNDS_ALPHA_THRESHOLD) {
          minX = Math.min(minX, x);
          maxX = Math.max(maxX, x);
          minY = Math.min(minY, y);
          maxY = Math.max(maxY, y);
        }
      }
    }
    return { minX, minY, maxX, maxY };
  });
  const visibleHeights = bounds.filter(({ minX, maxX, minY, maxY }) => minX <= maxX && minY <= maxY)
    .map(({ minY, maxY }) => maxY - minY + 1).sort((a, b) => a - b);
  // Fit the tallest pose so every frame, including upright-to-sleep
  // transitions, stays inside the fixed-height canvas. Median sizing clipped
  // tall frames such as the first sleep pose at the top edge.
  const referenceHeight = Math.max(...visibleHeights);
  const safeReferenceHeight = referenceHeight || height;

  return bounds.map(({ minX, minY, maxX, maxY }) => {
    const canvas = document.createElement('canvas');
    canvas.width = SPRITE_WIDTH;
    canvas.height = SPRITE_HEIGHT;
    if (minX <= maxX && minY <= maxY) {
      const frameWidth = maxX - minX + 1;
      const frameHeight = maxY - minY + 1;
      // Match the animation's median character scale while preserving natural
      // frame-to-frame squash, stretch, and silhouette changes.
      const placement = getNormalizedFramePlacement(frameWidth, frameHeight, SPRITE_WIDTH, SPRITE_HEIGHT, safeReferenceHeight);
      const frameContext = canvas.getContext('2d');
      if (frameContext) {
        frameContext.imageSmoothingEnabled = true;
        frameContext.imageSmoothingQuality = 'high';
        frameContext.drawImage(strip, minX, minY, frameWidth, frameHeight,
          placement.x, placement.y, placement.width, placement.height);
      }
    }
    return canvas;
  });
}

export default function PetCanvas({ motion, speed, size, flip, paused }: PetCanvasProps) {
  const [documentVisible, setDocumentVisible] = useState(document.visibilityState === 'visible');
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sprites = useRef<Partial<Record<Motion, HTMLCanvasElement[]>>>({});
  const motionRef = useRef(motion);
  const started = useRef(performance.now());
  motionRef.current = motion;
  const shouldPause = paused || !documentVisible;

  useEffect(() => {
    const updateVisibility = () => setDocumentVisible(document.visibilityState === 'visible');
    document.addEventListener('visibilitychange', updateVisibility);
    return () => document.removeEventListener('visibilitychange', updateVisibility);
  }, []);

  // Keep the CSS size as the source of truth and allocate enough backing
  // pixels for the current display scale (including Retina and window moves).
  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context) return;
    const syncResolution = () => {
      const { width, height } = canvas.getBoundingClientRect();
      const ratio = window.devicePixelRatio || 1;
      const backingSize = getCanvasBackingSize(width, height, ratio);
      const backingWidth = backingSize.width;
      const backingHeight = backingSize.height;
      if (canvas.width !== backingWidth || canvas.height !== backingHeight) {
        canvas.width = backingWidth;
        canvas.height = backingHeight;
      }
      // Drawing code and prepared poses use the fixed 672×240 coordinate
      // space; this transform maps it exactly onto the CSS-sized backing.
      context.setTransform(backingWidth / SPRITE_WIDTH, 0, 0, backingHeight / SPRITE_HEIGHT, 0, 0);
      context.imageSmoothingEnabled = true;
      context.imageSmoothingQuality = 'high';
    };
    syncResolution();
    window.addEventListener('resize', syncResolution);
    const pixelRatioQuery = window.matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`);
    pixelRatioQuery.addEventListener('change', syncResolution);
    return () => {
      window.removeEventListener('resize', syncResolution);
      pixelRatioQuery.removeEventListener('change', syncResolution);
    };
  }, [size]);

  useEffect(() => {
    let live = true;
    const load = async () => {
      for (const name of MOTIONS) {
        const image = new Image();
        image.src = `/assets/animations/${name === 'idle' ? 'idle_blink' : name}.png`;
        await new Promise<void>((resolve) => {
          image.onload = () => resolve();
          image.onerror = () => {
            reportError('sprite-load', new Error('Image failed to load'), { motion: name, src: image.src });
            resolve();
          };
        });
        if (!live || !image.naturalWidth) continue;
        try {
          const prepared = prepareFrames(image, animations[name].frames);
          if (prepared.length !== animations[name].frames) throw new Error(`Expected ${animations[name].frames} frames, received ${prepared.length}`);
          if (live) sprites.current[name] = prepared;
        } catch (error) {
          reportError('sprite-prepare', error, { motion: name, src: image.src });
        }
      }
    };
    void load();
    return () => {
      live = false;
      sprites.current = {};
    };
  }, []);

  useLayoutEffect(() => {
    started.current = performance.now();
    if (shouldPause) return;
    const context = canvasRef.current?.getContext('2d');
    context?.clearRect(0, 0, SPRITE_WIDTH, SPRITE_HEIGHT);
  }, [motion, shouldPause]);

  useEffect(() => { started.current = performance.now(); }, [shouldPause]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context) return;
    let timeout = 0;
    let animationFrame = 0;
    let previousFrame = -1;
    let previousMotion: Motion | null = null;
    let live = true;
    const draw = (now: number) => {
      if (!live) return;
      if (shouldPause) return;
      const current = motionRef.current;
      const activeMotion = getActiveMotion(current, sprites.current);
      const sequence = sprites.current[activeMotion];
      if (sequence?.length) {
        const index = getAnimationFrameIndex(now - started.current, activeMotion, speed, sequence.length);
        if (index !== previousFrame || current !== previousMotion) {
          // One canvas represents one pose. Clear before every replacement so
          // transparent pixels from the previous frame or pose cannot remain.
          renderPoseFrame(context, sequence[index], flip);
          previousFrame = index;
          previousMotion = current;
        }
      }
      const frameInterval = 1000 / (animations[activeMotion].fps * speed);
      timeout = window.setTimeout(() => { animationFrame = requestAnimationFrame(draw); }, frameInterval);
    };
    timeout = window.setTimeout(() => { animationFrame = requestAnimationFrame(draw); }, 0);
    return () => {
      live = false;
      clearTimeout(timeout);
      cancelAnimationFrame(animationFrame);
    };
  }, [motion, speed, flip, shouldPause]);

  const motionScale = motion === 'walk' || motion === 'run' ? 1.08 : 1;
  const canvasStyle = {
    // The locomotion sprites have much slimmer silhouettes than idle poses.
    // Enlarge the whole frame slightly so they read at the same visual scale.
    '--pet-display-width': `${DISPLAY_SIZE * 2.8 * size * motionScale}px`,
    '--pet-display-height': `${DISPLAY_SIZE * size * motionScale}px`,
  } as CSSProperties;
  return <canvas ref={canvasRef} className="pet-canvas" width={SPRITE_WIDTH} height={SPRITE_HEIGHT} style={canvasStyle} />;
}
