import { getApiHealth } from './api';

describe('getApiHealth', () => {
  it('reports ok when the API answers', async () => {
    const fake = (async () =>
      new Response(JSON.stringify({ status: 'ok', version: '1.0.0' }))) as typeof fetch;
    await expect(getApiHealth(fake)).resolves.toEqual({ status: 'ok', version: '1.0.0' });
  });

  it('reports unreachable when the request fails', async () => {
    const failing = (async () => {
      throw new Error('ECONNREFUSED');
    }) as typeof fetch;
    await expect(getApiHealth(failing)).resolves.toEqual({ status: 'unreachable' });
  });
});
