import { ulid } from 'ulid';
import { readParametersByPath } from './aws';
import { EnvName, runTests, TestCase, TestContext } from './framework';
import { loadIdentities } from './identities';
import { finishRun, RunSummary, startRun, summarize, Trigger } from './results';
import { ALL_TESTS } from './tests';

export interface RunRequest {
  trigger?: Trigger;
  /** Who or what started the run (never an email address). */
  startedBy?: string;
}

const TESTS_VERSION = process.env.TESTS_VERSION ?? 'local';

export async function runFoundationTests(env: EnvName, request: RunRequest = {}, tests: TestCase[] = ALL_TESTS): Promise<RunSummary> {
  const runId = ulid();
  const contract = await readParametersByPath(`/talescout/${env}/foundation`);
  const table = contract.testResultsTableName;
  const startedAt = new Date();

  // Record the run if the table is known; a broken contract is still reported in the summary.
  if (table) {
    await startRun(table, {
      runId,
      env,
      trigger: request.trigger ?? 'manual',
      startedBy: request.startedBy ?? 'unknown',
      startedAt: startedAt.toISOString(),
      serviceVersion: contract.version ?? 'unknown',
      testsVersion: TESTS_VERSION,
    });
  }

  const ctx: TestContext = {
    env,
    runId,
    contract,
    async emailDomain() {
      const ids = await loadIdentities(contract.testIdentitiesSecretArn!);
      return ids.family.email.split('@')[1]!;
    },
  };
  const outcomes = await runTests(tests, ctx);
  const summary = summarize(runId, env, outcomes, Date.now() - startedAt.getTime());
  if (table) await finishRun(table, summary);
  return summary;
}

/** Lambda entry point: invoked by the nightly schedule, the admin website, or CI after a deploy. */
export const handler = async (event: RunRequest = {}): Promise<RunSummary> => {
  const env = process.env.TALESCOUT_ENV as EnvName;
  const summary = await runFoundationTests(env, {
    trigger: event.trigger ?? 'manual',
    startedBy: event.startedBy ?? 'unknown',
  });
  console.log(JSON.stringify({ msg: 'foundation tests finished', runId: summary.runId, status: summary.status, counts: summary.counts }));
  return summary;
};
