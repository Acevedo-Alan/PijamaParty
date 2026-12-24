import { useEffect, useState } from 'react';

/** The seconds of a wait as "0:59". */
export function waitText(seconds: number): string {
  return `${String(Math.floor(seconds / 60))}:${String(seconds % 60).padStart(2, '0')}`;
}

/**
 * The seconds left of a wait the page starts, counting down once a second; 0 when there is none.
 *
 * @param initial what is left when the page opens, for a wait that already began
 */
export function useCountdown(seconds: number, initial = 0): [number, () => void] {
  const [left, setLeft] = useState(initial);
  const running = left > 0;
  useEffect(() => {
    if (!running) {
      return undefined;
    }
    const timer = setInterval(() => {
      setLeft((value) => Math.max(0, value - 1));
    }, 1000);
    return () => {
      clearInterval(timer);
    };
  }, [running]);
  return [
    left,
    () => {
      setLeft(seconds);
    },
  ];
}
