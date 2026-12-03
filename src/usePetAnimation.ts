import { useCallback, useEffect, useRef, useState } from 'react';
import { animations, type Motion } from './animations';

type UsePetAnimationOptions = {
  behavior: number;
  sleepAfter: number;
  speed: number;
  paused: boolean;
};

const randomMotions: Motion[] = ['stretch', 'play_paws', 'jump'];
const playableMotions: Motion[] = ['jump', 'play_paws', 'stretch', 'sit', 'walk', 'run'];

export default function usePetAnimation({ behavior, sleepAfter, speed, paused }: UsePetAnimationOptions) {
  const [motion, setMotion] = useState<Motion>('idle');
  const lastActivity = useRef(Date.now());
  const motionRef = useRef(motion);
  motionRef.current = motion;

  const setPose = useCallback((next: Motion) => {
    lastActivity.current = Date.now();
    setMotion(next);
  }, []);

  const recordActivity = useCallback(() => {
    lastActivity.current = Date.now();
  }, []);

  const playRandom = useCallback(() => {
    setPose(playableMotions[Math.floor(Math.random() * playableMotions.length)]);
  }, [setPose]);

  const toggleSleep = useCallback(() => {
    setPose(motionRef.current === 'sleep' ? 'idle' : 'sleep');
  }, [setPose]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (paused) return;
      const elapsed = Date.now() - lastActivity.current;
      if (sleepAfter > 0 && elapsed >= sleepAfter * 60_000 && motionRef.current !== 'sleep') setMotion('sleep');
      else if (motionRef.current === 'idle' && Math.random() < 0.025 * behavior / 3) {
        const choice = randomMotions[Math.floor(Math.random() * randomMotions.length)];
        setMotion(choice);
      }
    }, 4000);
    return () => clearInterval(timer);
  }, [behavior, paused, sleepAfter]);

  useEffect(() => {
    if (motion === 'sit' || (animations[motion].loops && motion !== 'walk' && motion !== 'run')) return;
    const duration = motion === 'walk' || motion === 'run'
      ? 2600
      : animations[motion].frames / (animations[motion].fps * speed) * 1000;
    const timer = window.setTimeout(() => setMotion('idle'), duration);
    return () => clearTimeout(timer);
  }, [motion, speed]);

  return { motion, setPose, recordActivity, playRandom, toggleSleep };
}
