/** A tiny test framework that runs inside a Lambda and reports to the Test Results table. */
export type EnvName = 'dev' | 'staging' | 'prod';

export interface FoundationContract {
  version: string;
  userPoolId: string;
  userPoolArn: string;
  appClientId: string;
  webClientId: string;
  userDataKeyArn: string;
  testResultsTableName: string;
  testResultsTableArn: string;
  testIdentitiesSecretArn: string;
  githubOidcProviderArn: string;
  [name: string]: string;
}

export interface TestContext {
  env: EnvName;
  runId: string;
  /** Every parameter found under /talescout/<env>/foundation/, by short name. */
  contract: Partial<FoundationContract>;
  /** Domain used for throwaway sign-up emails (from the test family's address). */
  emailDomain(): Promise<string>;
}

export interface TestCase {
  name: string;
  /** Environments the test runs in. prod tests must be read-only (LLD section 14). */
  envs: EnvName[];
  run(ctx: TestContext): Promise<void>;
}

export interface TestOutcome {
  name: string;
  status: 'passed' | 'failed' | 'skipped';
  durationMs: number;
  error?: string;
}

export class AssertionError extends Error {}

export function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new AssertionError(message);
}

/** Error text is cut to 1 KB per test (LLD section 5). */
export function shortError(err: unknown): string {
  const text = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
  return text.length > 1024 ? `${text.slice(0, 1021)}...` : text;
}

export async function runTests(tests: TestCase[], ctx: TestContext): Promise<TestOutcome[]> {
  const outcomes: TestOutcome[] = [];
  for (const test of tests) {
    if (!test.envs.includes(ctx.env)) {
      outcomes.push({ name: test.name, status: 'skipped', durationMs: 0 });
      continue;
    }
    const started = Date.now();
    try {
      await test.run(ctx);
      outcomes.push({ name: test.name, status: 'passed', durationMs: Date.now() - started });
    } catch (err) {
      outcomes.push({ name: test.name, status: 'failed', durationMs: Date.now() - started, error: shortError(err) });
    }
  }
  return outcomes;
}
