import { useEffect, useRef } from 'react';

export type Motion = 'idle' | 'walk' | 'run' | 'sit' | 'sleep' | 'jump' | 'play_paws' | 'stretch';

type PetCanvasProps = {
  motion: Motion;
  speed: number;
  size: number;
  flip: boolean;
  frames: Record<Motion, number>;
  fps: Record<Motion, number>;
  loops: Record<Motion, boolean>;
};

const motions: Motion[] = ['idle', 'walk', 'run', 'sit', 'sleep', 'jump', 'play_paws', 'stretch'];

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
  const seen = new Uint8Array(width * height);
  const queue = new Int32Array(width * height);
  let head = 0;
  let tail = 0;
  const isBackground = (i: number) => data[i] > 218 && data[i + 1] > 218 && data[i + 2] > 218
    && Math.max(data[i], data[i + 1], data[i + 2]) - Math.min(data[i], data[i + 1], data[i + 2]) < 17;
  const add = (x: number, y: number) => {
    const pixel = y * width + x;
    const index = pixel * 4;
    if (!seen[pixel] && isBackground(index)) {
      seen[pixel] = 1;
      queue[tail++] = pixel;
    }
  };

  for (let x = 0; x < width; x++) {
    add(x, 0);
    add(x, height - 1);
  }
  for (let y = 1; y < height - 1; y++) {
    add(0, y);
    add(width - 1, y);
  }
  while (head < tail) {
    const pixel = queue[head++];
    const x = pixel % width;
    const y = (pixel / width) | 0;
    data[pixel * 4 + 3] = 0;
    if (x) add(x - 1, y);
    if (x + 1 < width) add(x + 1, y);
    if (y) add(x, y - 1);
    if (y + 1 < height) add(x, y + 1);
  }
  context.putImageData(pixels, 0, 0);

  return Array.from({ length: count }, (_, frame) => {
    const left = Math.floor(frame * cellWidth);
    const right = Math.floor((frame + 1) * cellWidth);
    let minX = right;
    let minY = height;
    let maxX = left;
    let maxY = 0;
    for (let y = 0; y < height; y++) {
      for (let x = left; x < right; x++) {
        if (data[(y * width + x) * 4 + 3] > 24) {
          minX = Math.min(minX, x);
          maxX = Math.max(maxX, x);
          minY = Math.min(minY, y);
          maxY = Math.max(maxY, y);
        }
      }
    }
    const canvas = document.createElement('canvas');
    canvas.width = 200;
    canvas.height = 200;
    if (minX <= maxX) {
      const padding = 8;
      const frameWidth = maxX - minX + 1;
      const frameHeight = maxY - minY + 1;
      const scale = Math.min((200 - padding * 2) / frameWidth, (200 - padding * 2) / frameHeight);
      const frameContext = canvas.getContext('2d');
      if (frameContext) {
        frameContext.imageSmoothingEnabled = true;
        frameContext.drawImage(strip, minX, minY, frameWidth, frameHeight,
          (200 - frameWidth * scale) / 2, (200 - frameHeight * scale) / 2,
          frameWidth * scale, frameHeight * scale);
      }
    }
    return canvas;
  });
}

export default function PetCanvas({ motion, speed, size, flip, frames, fps, loops }: PetCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sprites = useRef<Partial<Record<Motion, HTMLCanvasElement[]>>>({});
  const motionRef = useRef(motion);
  const started = useRef(performance.now());
  motionRef.current = motion;

  useEffect(() => {
    let live = true;
    const load = async () => {
      for (const name of motions) {
        const image = new Image();
        image.src = `/assets/animations/${name === 'idle' ? 'idle_blink' : name}.png`;
        await new Promise<void>((resolve) => {
          image.onload = () => resolve();
          image.onerror = () => resolve();
        });
        if (!live || !image.naturalWidth) continue;
        const prepared = prepareFrames(image, frames[name]);
        if (live) sprites.current[name] = prepared;
      }
    };
    void load();
    return () => {
      live = false;
      sprites.current = {};
    };
  }, [frames]);

  useEffect(() => { started.current = performance.now(); }, [motion]);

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
      const current = motionRef.current;
      const sequence = sprites.current[current] ?? sprites.current.idle;
      if (sequence?.length) {
        let index = Math.floor(((now - started.current) / 1000) * fps[current] * speed);
        index = loops[current] ? index % sequence.length : Math.min(index, sequence.length - 1);
        if (index !== previousFrame || current !== previousMotion) {
          context.clearRect(0, 0, 240, 240);
          context.save();
          context.translate(120, 0);
          context.scale(flip ? -1 : 1, 1);
          context.drawImage(sequence[index], -120, 0, 240, 240);
          context.restore();
          previousFrame = index;
          previousMotion = current;
        }
      }
      timeout = window.setTimeout(() => { animationFrame = requestAnimationFrame(draw); }, 50);
    };
    timeout = window.setTimeout(() => { animationFrame = requestAnimationFrame(draw); }, 0);
    return () => {
      live = false;
      clearTimeout(timeout);
      cancelAnimationFrame(animationFrame);
    };
  }, [speed, flip, fps, loops]);

  return <canvas ref={canvasRef} className="pet-canvas" width="240" height="240" style={{ width: `${220 * size}px`, height: `${220 * size}px` }} />;
}
