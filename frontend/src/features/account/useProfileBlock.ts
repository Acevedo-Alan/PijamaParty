import { useEffect } from 'react';
import { useLocation } from 'react-router';

/**
 * T-E7-142: brings the block of the address's hash into sight once what is above it has loaded, so it does not move
 * away after. The page jumps, without an animation; the focus stays where a new page leaves it.
 */
export function useProfileBlock(ready: boolean) {
  const { hash } = useLocation();
  useEffect(() => {
    if (ready && hash !== '') {
      document.getElementById(hash.slice(1))?.scrollIntoView({ block: 'start', behavior: 'instant' });
    }
  }, [ready, hash]);
}
