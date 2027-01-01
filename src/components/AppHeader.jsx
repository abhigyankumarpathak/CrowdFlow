import { AccountLink } from './AccountLink';
import { Brand } from './Brand';
import { ConnectionNotice } from './ConnectionNotice';

/**
 * The translucent bar at the top of every screen: the brand (back to all
 * plans), whatever the screen puts in the middle, and the account. Content
 * scrolls under it. On phone-sized screens it scrolls away with the page, so a
 * header that wraps onto several rows never covers a third of the screen.
 */
export function AppHeader({ children, end, compactBrand = false, account = true }) {
  return (
    <header className="chrome relative z-30 sm:sticky sm:top-0">
      <div className="mx-auto flex max-w-screen-2xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2.5">
        <Brand compact={compactBrand} />
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-2">{children}</div>
        <div className="flex flex-wrap items-center gap-2">
          {end}
          {account && <AccountLink />}
        </div>
      </div>
      <ConnectionNotice />
    </header>
  );
}
