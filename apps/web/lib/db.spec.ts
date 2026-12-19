import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
vi.mock('@doctordm/database', () => ({ createPrismaClient: vi.fn() }));

const { isConnectionError, withConnectionRetry } = await import('./db');

describe('withConnectionRetry', () => {
  it('retries a dropped connection, then returns the result', async () => {
    let calls = 0;
    const result = await withConnectionRetry(async () => {
      calls++;
      if (calls < 3)
        throw Object.assign(new Error('Server has closed the connection.'), { code: 'P1017' });
      return 'ok';
    }, [0, 0, 0]);
    expect(result).toBe('ok');
    expect(calls).toBe(3);
  });

  it('does not retry query errors', async () => {
    let calls = 0;
    await expect(
      withConnectionRetry(async () => {
        calls++;
        throw Object.assign(new Error('Unique constraint failed'), { code: 'P2002' });
      }, [0, 0]),
    ).rejects.toThrow('Unique constraint');
    expect(calls).toBe(1);
  });

  it('gives up after the last delay', async () => {
    let calls = 0;
    await expect(
      withConnectionRetry(async () => {
        calls++;
        throw new Error('connect ENOENT /data/run/.s.PGSQL.5432');
      }, [0, 0]),
    ).rejects.toThrow('ENOENT');
    expect(calls).toBe(3);
  });

  it('recognises connection errors', () => {
    expect(isConnectionError(new Error('connect ECONNREFUSED 127.0.0.1:5432'))).toBe(true);
    expect(isConnectionError(new Error('Record not found'))).toBe(false);
  });
});
