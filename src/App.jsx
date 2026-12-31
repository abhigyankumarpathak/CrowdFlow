import { useConvexAuth } from 'convex/react';
import { useState } from 'react';
import { LoadingScreen } from './components/LoadingScreen';
import { usePath } from './lib/router';
import { getWorkspaceId } from './lib/workspace';
import { AccountPage } from './pages/AccountPage';
import { SignInPage, SignUpPage } from './pages/AuthPage';
import { PlanPage } from './pages/PlanPage';
import { PlansPage } from './pages/PlansPage';
import { SharedPage } from './pages/SharedPage';

export function App() {
  const path = usePath();
  const { isLoading } = useConvexAuth();
  const [workspaceId] = useState(getWorkspaceId);
  if (isLoading) return <LoadingScreen />;

  const [, page, id] = path.split('/');
  if (page === 'sign-in') return <SignInPage />;
  if (page === 'sign-up') return <SignUpPage />;
  if (page === 'account') return <AccountPage />;
  if (page === 'plan' && id) return <PlanPage key={id} workspaceId={workspaceId} planId={id} />;
  if (page === 'shared' && id) return <SharedPage key={id} workspaceId={workspaceId} token={id} />;
  return <PlansPage workspaceId={workspaceId} />;
}
