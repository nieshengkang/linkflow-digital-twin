import { useEffect, useState } from 'react';

// Cancel the previous exit timer when a user switches again mid-animation.
export function useSlideTransition<T>() {
  const [transition, setTransition] = useState<{
    prev: T;
    dir: 'next' | 'prev';
  } | null>(null);

  useEffect(() => {
    if (!transition) return;
    const timeout = window.setTimeout(() => setTransition(null), 580);
    return () => window.clearTimeout(timeout);
  }, [transition]);

  return [transition, setTransition] as const;
}
