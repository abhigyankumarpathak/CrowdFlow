import { useState } from 'react';
import { usePath } from './lib/router';
import { getWorkspaceId } from './lib/workspace';
import { PlanPage } from './pages/PlanPage';
import { PlansPage } from './pages/PlansPage';

export function App() {
  const path = usePath();
  const [workspaceId] = useState(getWorkspaceId);
  const planId = path.match(/^\/plan\/([^/]+)$/)?.[1];
  if (planId) return <PlanPage key={planId} workspaceId={workspaceId} planId={planId} />;
  return <PlansPage workspaceId={workspaceId} />;
}
