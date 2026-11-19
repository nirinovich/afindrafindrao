export type AssetType = 'pdf' | 'html' | 'zip' | 'image' | 'other';

export interface DeploymentMetadata {
  id: string;
  filename: string;
  sender: string;
  size: number;
  expireLe?: string;
  expiresAtStr?: string;
  expiresAt: Date | null;
  isExpired: boolean;
  isProtected: boolean;
  passwordHash: string | null;
  assetType: AssetType;
  fileType: AssetType; // backwards-compatible alias
  downloadUrl: string;
  previewUrl: string;
}

export const BACKEND_URL = 'https://afindrafindrao-api.nikita-andrianaritsalama.workers.dev';

export async function resolveBackendApi(providedBinding?: any): Promise<any> {
  if (providedBinding && typeof providedBinding.fetch === 'function') {
    return providedBinding;
  }
  try {
    const cf = await import('cloudflare:workers');
    if (cf.env?.BACKEND_API && typeof cf.env.BACKEND_API.fetch === 'function') {
      return cf.env.BACKEND_API;
    }
  } catch {
    // Not in workerd runtime
  }
  return null;
}

export function parseExpiryDate(dateStr?: string): Date | null {
  if (!dateStr || typeof dateStr !== 'string') return null;
  const trimmed = dateStr.trim();
  if (!trimmed) return null;

  // DD/MM/YYYY HH:mm:ss format
  const slashMatch = trimmed.match(/^(\d{2})\/(\d{2})\/(\d{4})(?:\s+(\d{2}):(\d{2}):(\d{2}))?$/);
  if (slashMatch) {
    const day = parseInt(slashMatch[1], 10);
    const month = parseInt(slashMatch[2], 10) - 1;
    const year = parseInt(slashMatch[3], 10);
    const hours = slashMatch[4] ? parseInt(slashMatch[4], 10) : 0;
    const minutes = slashMatch[5] ? parseInt(slashMatch[5], 10) : 0;
    const seconds = slashMatch[6] ? parseInt(slashMatch[6], 10) : 0;
    const d = new Date(year, month, day, hours, minutes, seconds);
    return isNaN(d.getTime()) ? null : d;
  }

  // Standard ISO or string fallback
  const d = new Date(trimmed);
  return isNaN(d.getTime()) ? null : d;
}

export function isDeploymentExpired(dateStr?: string | Date | null): boolean {
  if (!dateStr) return false;
  const date = dateStr instanceof Date ? dateStr : parseExpiryDate(dateStr);
  if (!date) return false;
  if (date.getFullYear() <= 1970) return true;
  return date.getTime() <= Date.now();
}

export function getAssetType(filename: string): AssetType {
  if (!filename) return 'other';
  const lower = filename.toLowerCase();
  if (lower.endsWith('.pdf')) return 'pdf';
  if (lower.endsWith('.html') || lower.endsWith('.htm')) return 'html';
  if (lower.endsWith('.zip')) return 'zip';
  if (
    lower.endsWith('.png') ||
    lower.endsWith('.jpg') ||
    lower.endsWith('.jpeg') ||
    lower.endsWith('.svg') ||
    lower.endsWith('.webp') ||
    lower.endsWith('.gif')
  ) {
    return 'image';
  }
  return 'other';
}

// Backwards-compatible alias for getAssetType
export const getFileType = getAssetType;

export function inferContentType(filename: string): string {
  const type = getAssetType(filename);
  switch (type) {
    case 'pdf':
      return 'application/pdf';
    case 'html':
      return 'text/html; charset=utf-8';
    case 'zip':
      return 'application/zip';
    case 'image': {
      const lower = filename.toLowerCase();
      if (lower.endsWith('.svg')) return 'image/svg+xml';
      if (lower.endsWith('.png')) return 'image/png';
      if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
      if (lower.endsWith('.webp')) return 'image/webp';
      if (lower.endsWith('.gif')) return 'image/gif';
      return 'application/octet-stream';
    }
    default:
      return 'application/octet-stream';
  }
}

export function extractPasswordHash(message?: string): string | null {
  if (!message || typeof message !== 'string') return null;
  const match = message.match(/\[Protected:([a-fA-F0-9]{64})\]/);
  return match ? match[1] : null;
}

export function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
}

export function formatRemainingTime(dateStr?: string | Date | null): string {
  if (!dateStr) return 'No expiration';
  const date = dateStr instanceof Date ? dateStr : parseExpiryDate(dateStr);
  if (!date) return 'No expiration';

  const diffMs = date.getTime() - Date.now();
  if (diffMs <= 0 || date.getFullYear() <= 1970) return 'Expired';

  const diffSec = Math.floor(diffMs / 1000);
  const days = Math.floor(diffSec / 86400);
  const hours = Math.floor((diffSec % 86400) / 3600);
  const minutes = Math.floor((diffSec % 3600) / 60);

  if (days > 0) {
    return `${days}d ${hours}h`;
  }
  if (hours > 0) {
    return `${hours}h ${minutes}m`;
  }
  return `${minutes}m`;
}

export async function fetchDeploymentMetadata(
  id: string,
  backendApiBinding?: any
): Promise<DeploymentMetadata | null> {
  if (!id) return null;

  try {
    const backendApi = await resolveBackendApi(backendApiBinding);

    let res: Response;
    if (backendApi && typeof backendApi.fetch === 'function') {
      res = await backendApi.fetch(`${BACKEND_URL}/files`);
    } else {
      res = await fetch(`${BACKEND_URL}/files`);
    }

    if (!res.ok) return null;

    const files = (await res.json()) as any[];
    if (!Array.isArray(files)) return null;

    const record = files.find((f) => f.id === id);
    if (!record) return null;

    const filename = record.fichier || record.nomOriginal || `${id}.bin`;
    const expireLe = record.expireLe;
    const expiresAt = parseExpiryDate(expireLe);
    const expired = isDeploymentExpired(expiresAt);
    const passwordHash = extractPasswordHash(record.message);
    const isProtected = !!passwordHash;
    const assetType = getAssetType(filename);

    return {
      id,
      filename,
      sender: record.expediteur || id,
      size: typeof record.tailleOctets === 'number' ? record.tailleOctets : 0,
      expireLe,
      expiresAtStr: expireLe,
      expiresAt,
      isExpired: expired,
      isProtected,
      passwordHash,
      assetType,
      fileType: assetType,
      downloadUrl: record.lien || `${BACKEND_URL}/download/${id}`,
      previewUrl: `/api/preview/${id}`,
    };
  } catch {
    return null;
  }
}
