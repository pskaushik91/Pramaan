import { describe, expect, it } from 'vitest';

describe('test environment', () => {
  it('runs under one of the two required time zones', () => {
    expect(['Asia/Kolkata', 'UTC']).toContain(process.env.TZ);
  });
});
