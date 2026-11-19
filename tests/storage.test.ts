import { describe, it, expect, beforeEach } from 'vitest';
import {
  getRecentDeployments,
  saveRecentDeployment,
  clearRecentDeployments,
  isDeploymentExpired,
  type DeploymentRecord,
} from '../src/lib/storage';

describe('Local Recent Deployments Storage Seam', () => {
  const mockStorage: Record<string, string> = {};

  beforeEach(() => {
    for (const key in mockStorage) delete mockStorage[key];

    // Mock localStorage
    globalThis.localStorage = {
      getItem: (key: string) => mockStorage[key] ?? null,
      setItem: (key: string, val: string) => {
        mockStorage[key] = val;
      },
      removeItem: (key: string) => {
        delete mockStorage[key];
      },
      clear: () => {
        for (const k in mockStorage) delete mockStorage[k];
      },
      length: 0,
      key: () => null,
    };
  });

  it('starts with empty recent deployments list', () => {
    expect(getRecentDeployments()).toEqual([]);
  });

  it('saves and retrieves a deployment record', () => {
    const record: DeploymentRecord = {
      slug: 'amber-falcon-42',
      url: 'https://afindrafindrao.workers.dev/s/amber-falcon-42/',
      createdAt: '2026-11-19T12:00:00Z',
      expiresAt: '2026-11-26T12:00:00Z',
      fileCount: 3,
      size: 1024,
      isProtected: false,
    };

    saveRecentDeployment(record);
    const list = getRecentDeployments();
    expect(list.length).toBe(1);
    expect(list[0].slug).toBe('amber-falcon-42');
  });

  it('prepends newer deployments and limits max records to 20', () => {
    for (let i = 1; i <= 25; i++) {
      saveRecentDeployment({
        slug: `slug-${i}`,
        url: `https://site.com/s/slug-${i}/`,
        createdAt: new Date().toISOString(),
        expiresAt: null,
        fileCount: 1,
        size: 500,
        isProtected: false,
      });
    }

    const list = getRecentDeployments();
    expect(list.length).toBe(20);
    expect(list[0].slug).toBe('slug-25');
  });

  it('correctly detects active vs expired deployments', () => {
    const active: DeploymentRecord = {
      slug: 'active',
      url: '',
      createdAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 60000).toISOString(),
      fileCount: 1,
      size: 1,
      isProtected: false,
    };

    const expired: DeploymentRecord = {
      slug: 'expired',
      url: '',
      createdAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() - 60000).toISOString(),
      fileCount: 1,
      size: 1,
      isProtected: false,
    };

    const permanent: DeploymentRecord = {
      slug: 'permanent',
      url: '',
      createdAt: new Date().toISOString(),
      expiresAt: null,
      fileCount: 1,
      size: 1,
      isProtected: false,
    };

    expect(isDeploymentExpired(active)).toBe(false);
    expect(isDeploymentExpired(expired)).toBe(true);
    expect(isDeploymentExpired(permanent)).toBe(false);
  });

  it('clears all recent deployments', () => {
    saveRecentDeployment({
      slug: 'test',
      url: '',
      createdAt: new Date().toISOString(),
      expiresAt: null,
      fileCount: 1,
      size: 1,
      isProtected: false,
    });

    expect(getRecentDeployments().length).toBe(1);
    clearRecentDeployments();
    expect(getRecentDeployments().length).toBe(0);
  });
});
