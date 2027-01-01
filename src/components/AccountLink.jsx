import { useQuery } from 'convex/react';
import { api } from '../../convex/_generated/api';
import { usePath } from '../lib/router';
import { Link } from './Link';

export function AccountLink() {
  const me = useQuery(api.users.me);
  const path = usePath();
  if (me === undefined) return null;
  return me ? (
    <Link to="/account" className="btn max-w-48">
      <span className="truncate">{me.username ?? 'Your account'}</span>
    </Link>
  ) : (
    <Link to={`/sign-in?next=${encodeURIComponent(path)}`} className="btn">
      Sign in
    </Link>
  );
}
