import { afterEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { GET, POST } from '../src/app/api/cron/sync/route';

const originalSecret = process.env.CRON_SECRET;
afterEach(() => {
  if (originalSecret === undefined) delete process.env.CRON_SECRET;
  else process.env.CRON_SECRET = originalSecret;
});

describe('Gmail cron sync authentication', () => {
  it('fails closed for GET when CRON_SECRET is unset', async () => {
    delete process.env.CRON_SECRET;
    const response = await GET(new Request('https://example.test/api/cron/sync'));
    assert.equal(response.status, 401);
  });

  it('rejects invalid bearer credentials for both scheduler methods', async () => {
    process.env.CRON_SECRET = 'test-secret';
    const request = () => new Request('https://example.test/api/cron/sync', { headers: { Authorization: 'Bearer wrong-secret' } });
    assert.equal((await GET(request())).status, 401);
    assert.equal((await POST(request())).status, 401);
  });
});
