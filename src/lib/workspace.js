const KEY = 'crowdflow:workspace';

/** A long random ID that keeps this browser's plans apart from everyone else's. */
export function getWorkspaceId() {
  let id = localStorage.getItem(KEY);
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem(KEY, id);
  }
  return id;
}
