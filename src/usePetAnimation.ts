import { useCallback, useEffect, useRef, useState } from 'react';
import type { Motion } from './animations';
import { getInactivityMotion, getRandomIdleMotion, getRandomPlayableMotion, scheduleMotionTransition, shouldPlayRandomIdle } from './animationLogic';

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
  const automaticMotion = useRef<Motion | null>(null);
  motionRef.current = motion;

  const setPose = useCallback((next: Motion) => {
    automaticMotion.current = null;
    lastActivity.current = Date.now();
    setMotion(next);
  }, []);

  // Autonomous pose changes must not count as user activity. Keeping them on
  // the same motion state avoids competing animation owners.
  const setAutomaticPose = useCallback((next: Motion) => {
    automaticMotion.current = next;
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
      const inactivityMotion = getInactivityMotion(motionRef.current, elapsed, sleepAfter);
      if (inactivityMotion) setMotion(inactivityMotion);
      else if (motionRef.current === 'idle' && shouldPlayRandomIdle(behavior, Math.random())) {
        setMotion(getRandomIdleMotion(Math.random()));
      }
    }, 4000);
    return () => clearInterval(timer);
  }, [behavior, paused, sleepAfter]);

  useEffect(() => {
    if (paused) return;
    return scheduleMotionTransition(motion, speed, setMotion, window.setTimeout.bind(window), window.clearTimeout.bind(window), automaticMotion.current === motion);
  }, [motion, paused, speed]);

  return { motion, setPose, setAutomaticPose, recordActivity, playRandom, toggleSleep };
}
