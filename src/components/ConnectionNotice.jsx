import { useConvexConnectionState } from 'convex/react';
import { useEffect, useState } from 'react';

/**
 * Says so when the connection drops, after a short moment so a brief blip
 * doesn't flash a warning. Changes made meanwhile are sent when it comes back.
 */
export function ConnectionNotice() {
  const { isWebSocketConnected, hasEverConnected, inflightMutations, connectionCount } = useConvexConnectionState();
  const lost = hasEverConnected && !isWebSocketConnected;
  // Each loss of connection waits its own two seconds before showing.
  const [shownFor, setShownFor] = useState(-1);
  useEffect(() => {
    if (!lost) return undefined;
    const id = setTimeout(() => setShownFor(connectionCount), 2000);
    return () => clearTimeout(id);
  }, [lost, connectionCount]);
  const shown = lost && shownFor === connectionCount;

  return (
    <p role="status" className="empty:hidden">
      {shown && (
        <span className="block bg-amber-100 px-4 py-1.5 text-center text-sm text-amber-950">
          You’re offline. Trying to reconnect…
          {inflightMutations > 0 ? ' Your latest changes will be saved when the connection comes back.' : ''}
        </span>
      )}
    </p>
  );
}
