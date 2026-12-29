import { useState } from 'react';
import { same } from './same';

/** Keep the same object until its contents change, so a saved echo does not restart anything. */
export function useStable(value) {
  const [stable, setStable] = useState(value);
  if (same(stable, value)) return stable;
  setStable(value);
  return value;
}
