import { PutCommand } from '@aws-sdk/lib-dynamodb';
import { ddb } from '../aws';
import { assert, TestCase } from '../framework';
import { SERVICE } from '../results';

/** The runner role may only write its own partition (dynamodb:LeadingKeys, LLD section 9). */
export const resultsTests: TestCase[] = [
  {
    name: 'Results partition lock',
    envs: ['dev', 'staging'],
    async run({ contract, runId }) {
      const table = contract.testResultsTableName!;
      const expiresAt = Math.floor(Date.now() / 1000) + 3600;
      await ddb.send(
        new PutCommand({
          TableName: table,
          Item: { pk: `SERVICE#${SERVICE}`, sk: `PROBE#${runId}`, expiresAt },
        }),
      );
      let denied = false;
      try {
        await ddb.send(
          new PutCommand({
            TableName: table,
            Item: { pk: 'SERVICE#not-foundation', sk: `PROBE#${runId}`, expiresAt },
          }),
        );
      } catch (err) {
        denied = (err as Error).name === 'AccessDeniedException';
        if (!denied) throw err;
      }
      assert(denied, "The runner could write another service's partition");
    },
  },
];
