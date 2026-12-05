import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { healthStatus, readinessStatus } from '../src/lib/health';

describe('health checks', () => {
  it('always reports the process as healthy', () => {
    assert.deepEqual(healthStatus({}, new Date('2026-01-01T00:00:00.000Z')), {
      status: 'ok', service: 'subzero', timestamp: '2026-01-01T00:00:00.000Z',
      dependencies: { firebaseAdmin: false, gmailOAuth: false, gemini: false },
    });
  });

  it('adds optional deployment metadata without making it required', () => {
    assert.deepEqual(healthStatus({ APP_VERSION: '1.0.0', GIT_SHA: 'abc123' }, new Date('2026-01-01T00:00:00.000Z')), {
      status: 'ok', service: 'subzero', timestamp: '2026-01-01T00:00:00.000Z',
      dependencies: { firebaseAdmin: false, gmailOAuth: false, gemini: false }, version: '1.0.0', revision: 'abc123',
    });
  });

  it('reports configured integrations as readiness booleans without returning credentials', () => {
    const status = healthStatus({
      FIREBASE_PROJECT_ID: 'safe-id', FIREBASE_CLIENT_EMAIL: 'private@example.invalid', FIREBASE_PRIVATE_KEY: 'secret',
      GOOGLE_CLIENT_ID: 'oauth-id', GOOGLE_CLIENT_SECRET: 'oauth-secret', GEMINI_API_KEY: 'gemini-secret',
    }, new Date('2026-01-01T00:00:00.000Z'));
    assert.deepEqual(status.dependencies, { firebaseAdmin: true, gmailOAuth: true, gemini: true });
    assert.equal(JSON.stringify(status).includes('secret'), false);
  });

  it('reports ready when core Firebase Admin configuration is present', () => {
    assert.deepEqual(readinessStatus({
      FIREBASE_PROJECT_ID: 'test-project',
      FIREBASE_CLIENT_EMAIL: 'test@example.invalid',
      FIREBASE_PRIVATE_KEY: 'fake-private-key',
    }), { status: 'ready', service: 'subzero' });
  });

  it('lists only missing core configuration names', () => {
    assert.deepEqual(readinessStatus({
      FIREBASE_PROJECT_ID: 'test-project',
      FIREBASE_CLIENT_EMAIL: '  ',
      GOOGLE_CLIENT_SECRET: 'optional-test-value',
    }), {
      status: 'unavailable',
      service: 'subzero',
      missing: ['FIREBASE_CLIENT_EMAIL', 'FIREBASE_PRIVATE_KEY'],
    });
  });
});
