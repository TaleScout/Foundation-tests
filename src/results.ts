import { PutCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import { ddb } from './aws';
import { EnvName, TestOutcome } from './framework';

export const SERVICE = 'foundation';
const TTL_DAYS = 90;

export type Trigger = 'schedule' | 'manual' | 'deploy';

export interface RunSummary {
  runId: string;
  env: EnvName;
  status: 'passed' | 'failed';
  counts: { passed: number; failed: number; skipped: number };
  durationMs: number;
  tests: TestOutcome[];
}

/** Writes the run as `running` (contract/test-run.schema.json, LLD section 7). */
export async function startRun(
  table: string,
  item: { runId: string; env: EnvName; trigger: Trigger; startedBy: string; startedAt: string; serviceVersion: string; testsVersion: string },
): Promise<void> {
  await ddb.send(
    new PutCommand({
      TableName: table,
      Item: {
        pk: `SERVICE#${SERVICE}`,
        sk: `RUN#${item.runId}`,
        env: item.env,
        trigger: item.trigger,
        startedBy: item.startedBy,
        status: 'running',
        startedAt: item.startedAt,
        serviceVersion: item.serviceVersion,
        testsVersion: item.testsVersion,
        expiresAt: Math.floor(Date.now() / 1000) + TTL_DAYS * 86400,
      },
      ConditionExpression: 'attribute_not_exists(pk)',
    }),
  );
}

/** Updates the run once, when it finishes. */
export async function finishRun(table: string, summary: RunSummary): Promise<void> {
  await ddb.send(
    new UpdateCommand({
      TableName: table,
      Key: { pk: `SERVICE#${SERVICE}`, sk: `RUN#${summary.runId}` },
      UpdateExpression: 'SET #s = :s, finishedAt = :f, durationMs = :d, counts = :c, tests = :t',
      ExpressionAttributeNames: { '#s': 'status' },
      ExpressionAttributeValues: {
        ':s': summary.status,
        ':f': new Date().toISOString(),
        ':d': summary.durationMs,
        ':c': summary.counts,
        ':t': summary.tests,
      },
    }),
  );
}

export function summarize(runId: string, env: EnvName, tests: TestOutcome[], durationMs: number): RunSummary {
  const counts = { passed: 0, failed: 0, skipped: 0 };
  for (const t of tests) counts[t.status]++;
  return { runId, env, status: counts.failed > 0 ? 'failed' : 'passed', counts, durationMs, tests };
}
