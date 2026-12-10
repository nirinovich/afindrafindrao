export interface DeploymentRecord {
  id?: string;
  slug: string;
  url: string;
  manageToken?: string;
  createdAt: string;
  expiresAt: string | null;
  fileCount: number;
  size: number;
  isProtected: boolean;
}

const STORAGE_KEY = 'afindrafindrao_recent_deployments';
const MAX_RECENT = 20;

export function getRecentDeployments(): DeploymentRecord[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveRecentDeployment(record: DeploymentRecord): void {
  if (typeof localStorage === 'undefined') return;
  try {
    const current = getRecentDeployments().filter((item) => item.slug !== record.slug);
    const updated = [record, ...current].slice(0, MAX_RECENT);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
  } catch {
    // ignore local storage quota / access exceptions
  }
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} Mo`;
}

export function clearRecentDeployments(): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function isDeploymentExpired(record: DeploymentRecord): boolean {
  if (!record.expiresAt) return false;
  const ts = new Date(record.expiresAt).getTime();
  // Fail closed: an unparsable date counts as expired.
  return !Number.isFinite(ts) || ts <= Date.now();
}
