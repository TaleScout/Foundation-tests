import { describe, expect, it } from 'vitest';
import { assert, runTests, shortError, TestCase, TestContext } from '../src/framework';
import { summarize } from '../src/results';
import { ALL_TESTS } from '../src/tests';

const ctx = (env: TestContext['env']): TestContext => ({ env, runId: 'RUN', contract: {}, emailDomain: async () => 'example.com' });

describe('runTests', () => {
  const tests: TestCase[] = [
    { name: 'ok', envs: ['dev'], run: async () => {} },
    { name: 'bad', envs: ['dev'], run: async () => assert(false, 'boom') },
    { name: 'staging only', envs: ['staging'], run: async () => {} },
  ];

  it('runs tests for the env, skips the others, and records failures', async () => {
    const out = await runTests(tests, ctx('dev'));
    expect(out.map((o) => [o.name, o.status])).toEqual([
      ['ok', 'passed'],
      ['bad', 'failed'],
      ['staging only', 'skipped'],
    ]);
    expect(out[1]!.error).toContain('boom');
  });

  it('summarizes counts and overall status', async () => {
    const s = summarize('RUN', 'dev', await runTests(tests, ctx('dev')), 10);
    expect(s.counts).toEqual({ passed: 1, failed: 1, skipped: 1 });
    expect(s.status).toBe('failed');
  });

  it('cuts error text to 1 KB', () => {
    expect(shortError(new Error('x'.repeat(5000))).length).toBe(1024);
  });
});

describe('Foundation test plan (LLD section 14)', () => {
  const byName = Object.fromEntries(ALL_TESTS.map((t) => [t.name, t.envs]));

  it('has every test from the LLD with the right environments', () => {
    expect(byName).toEqual({
      'Contract complete': ['dev', 'staging', 'prod'],
      'Contract version': ['dev', 'staging', 'prod'],
      'Family sign-in': ['dev', 'staging', 'prod'],
      'Admin group': ['dev', 'staging', 'prod'],
      'Password policy': ['dev', 'staging'],
      'Auto-confirm': ['dev'],
      'Email verification': ['staging'],
      'Key usable': ['dev', 'staging'],
      'Key settings': ['dev', 'staging', 'prod'],
      'Results partition lock': ['dev', 'staging'],
      'Budget exists': ['dev', 'staging', 'prod'],
    });
  });
});
