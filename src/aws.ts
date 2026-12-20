import { BudgetsClient } from '@aws-sdk/client-budgets';
import { CognitoIdentityProviderClient } from '@aws-sdk/client-cognito-identity-provider';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { KMSClient } from '@aws-sdk/client-kms';
import { SecretsManagerClient } from '@aws-sdk/client-secrets-manager';
import { GetParametersByPathCommand, SSMClient } from '@aws-sdk/client-ssm';
import { STSClient } from '@aws-sdk/client-sts';
import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';

export const region = process.env.AWS_REGION ?? 'us-east-1';
export const ssm = new SSMClient({ region });
export const cognito = new CognitoIdentityProviderClient({ region });
export const secrets = new SecretsManagerClient({ region });
export const kms = new KMSClient({ region });
export const budgets = new BudgetsClient({ region: 'us-east-1' });
export const sts = new STSClient({ region });
export const ddb = DynamoDBDocumentClient.from(new DynamoDBClient({ region }), {
  marshallOptions: { removeUndefinedValues: true },
});

/** Reads every parameter under a path, keyed by the last path segment. */
export async function readParametersByPath(path: string): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  let NextToken: string | undefined;
  do {
    const page = await ssm.send(new GetParametersByPathCommand({ Path: path, Recursive: false, NextToken }));
    for (const p of page.Parameters ?? []) {
      if (p.Name && p.Value !== undefined) out[p.Name.slice(path.length + 1)] = p.Value;
    }
    NextToken = page.NextToken;
  } while (NextToken);
  return out;
}
