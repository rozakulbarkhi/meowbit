import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { animations, MOTIONS, type Motion } from './animations';
export type { Motion } from './animations';

type PetCanvasProps = {
  motion: Motion;
  speed: number;
  size: number;
  flip: boolean;
  paused: boolean;
};

const DISPLAY_SIZE = 100;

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

  return Array.from({ length: count }, (_, frame) => {
    const left = Math.floor(frame * cellWidth);
    const right = Math.floor((frame + 1) * cellWidth);
    let minX = right;
    let minY = height;
    let maxX = left;
    let maxY = 0;
    for (let y = 0; y < height; y++) {
      for (let x = left; x < right; x++) {
        if (data[(y * width + x) * 4 + 3] > 0) {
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
        frameContext.drawImage(strip, minX, minY, frameWidth, frameHeight,
          (200 - frameWidth * scale) / 2, (200 - frameHeight * scale) / 2,
          frameWidth * scale, frameHeight * scale);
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

  useEffect(() => {
    let live = true;
    const load = async () => {
      for (const name of MOTIONS) {
        const image = new Image();
        image.src = `/assets/animations/${name === 'idle' ? 'idle_blink' : name}.png`;
        await new Promise<void>((resolve) => {
          image.onload = () => resolve();
          image.onerror = () => resolve();
        });
        if (!live || !image.naturalWidth) continue;
        const prepared = prepareFrames(image, animations[name].frames);
        if (live) sprites.current[name] = prepared;
      }
    };
    void load();
    return () => {
      live = false;
      sprites.current = {};
    };
  }, []);

  useEffect(() => { started.current = performance.now(); }, [motion, shouldPause]);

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
      const sequence = sprites.current[current] ?? sprites.current.idle;
      if (sequence?.length) {
        let index = Math.floor(((now - started.current) / 1000) * animations[current].fps * speed);
        index = animations[current].loops ? index % sequence.length : Math.min(index, sequence.length - 1);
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
      const frameInterval = 1000 / (animations[current].fps * speed);
      timeout = window.setTimeout(() => { animationFrame = requestAnimationFrame(draw); }, frameInterval);
    };
    timeout = window.setTimeout(() => { animationFrame = requestAnimationFrame(draw); }, 0);
    return () => {
      live = false;
      clearTimeout(timeout);
      cancelAnimationFrame(animationFrame);
    };
  }, [speed, flip, shouldPause]);

  const canvasStyle = { '--pet-display-size': `${DISPLAY_SIZE * size}px` } as CSSProperties;
  return <canvas ref={canvasRef} className="pet-canvas" width="240" height="240" style={canvasStyle} />;
}
