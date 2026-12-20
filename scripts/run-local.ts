/**
 * Run the Foundation tests from a laptop with your own AWS credentials:
 *   npx tsx scripts/run-local.ts dev
 * Results are written to the Test Results table like any other run (trigger "manual").
 */
import { EnvName } from '../src/framework';
import { runFoundationTests } from '../src/runner';

const env = (process.argv[2] ?? 'dev') as EnvName;
runFoundationTests(env, { trigger: 'manual', startedBy: 'local' })
  .then((summary) => {
    for (const t of summary.tests) {
      const mark = t.status === 'passed' ? 'PASS' : t.status === 'failed' ? 'FAIL' : 'SKIP';
      console.log(`${mark}  ${t.name}${t.error ? `\n      ${t.error}` : ''}`);
    }
    console.log(`\n${summary.status.toUpperCase()}  ${JSON.stringify(summary.counts)}  run ${summary.runId}`);
    process.exit(summary.status === 'passed' ? 0 : 1);
  })
  .catch((err) => {
    console.error(err);
    process.exit(2);
  });
