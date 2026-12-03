import { useCallback, useEffect, useRef, useState } from 'react';
import type { Motion } from './animations';
import { getMotionDuration, getRandomIdleMotion, getRandomPlayableMotion, shouldPlayRandomIdle } from './animationLogic';

type UsePetAnimationOptions = {
  behavior: number;
  sleepAfter: number;
  speed: number;
  paused: boolean;
};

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
    setPose(getRandomPlayableMotion(Math.random()));
  }, [setPose]);

  const toggleSleep = useCallback(() => {
    setPose(motionRef.current === 'sleep' ? 'idle' : 'sleep');
  }, [setPose]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (paused) return;
      const elapsed = Date.now() - lastActivity.current;
      if (sleepAfter > 0 && elapsed >= sleepAfter * 60_000 && motionRef.current !== 'sleep') setMotion('sleep');
      else if (motionRef.current === 'idle' && shouldPlayRandomIdle(behavior, Math.random())) {
        setMotion(getRandomIdleMotion(Math.random()));
      }
    }, 4000);
    return () => clearInterval(timer);
  }, [behavior, paused, sleepAfter]);

  useEffect(() => {
    if (paused) return;
    const duration = getMotionDuration(motion, speed);
    if (duration === null) return;
    const timer = window.setTimeout(() => setMotion('idle'), duration);
    return () => clearTimeout(timer);
  }, [motion, paused, speed]);

  return { motion, setPose, recordActivity, playRandom, toggleSleep };
}
