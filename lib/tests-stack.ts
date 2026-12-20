import * as path from 'node:path';
import { Duration, RemovalPolicy, Stack, StackProps, Tags } from 'aws-cdk-lib';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import * as nodejs from 'aws-cdk-lib/aws-lambda-nodejs';
import * as logs from 'aws-cdk-lib/aws-logs';
import * as scheduler from 'aws-cdk-lib/aws-scheduler';
import * as ssm from 'aws-cdk-lib/aws-ssm';
import { Construct } from 'constructs';

export type EnvName = 'dev' | 'staging' | 'prod';

export interface FoundationTestsStackProps extends StackProps {
  envName: EnvName;
  /** Version label stored with each run, e.g. the git SHA. */
  testsVersion?: string;
}

/**
 * TaleScoutFoundationTests-<env>: the Foundation test runner Lambda, its nightly schedule,
 * and the SSM parameter the admin website and CI use to find it.
 * It depends on Foundation only through the SSM contract (LLD sections 3 and 14).
 */
export class FoundationTestsStack extends Stack {
  constructor(scope: Construct, id: string, props: FoundationTestsStackProps) {
    super(scope, id, props);
    const env = props.envName;
    const readOnly = env === 'prod';
    const contractPath = `/talescout/${env}/foundation`;
    const fromContract = (name: string) => ssm.StringParameter.valueForStringParameter(this, `${contractPath}/${name}`);

    Tags.of(this).add('project', 'talescout');
    Tags.of(this).add('service', 'foundation-tests');
    Tags.of(this).add('env', env);

    const runner = new nodejs.NodejsFunction(this, 'Runner', {
      functionName: `talescout-${env}-foundation-tests`,
      entry: path.join(__dirname, '../src/runner.ts'),
      handler: 'handler',
      runtime: lambda.Runtime.NODEJS_24_X,
      architecture: lambda.Architecture.ARM_64,
      memorySize: 512,
      timeout: Duration.minutes(5),
      environment: { TALESCOUT_ENV: env, TESTS_VERSION: props.testsVersion ?? 'unknown' },
      logGroup: new logs.LogGroup(this, 'RunnerLogs', {
        retention: logs.RetentionDays.ONE_MONTH,
        removalPolicy: RemovalPolicy.DESTROY,
      }),
    });

    const account = Stack.of(this).account;
    const region = Stack.of(this).region;
    const userPoolArn = fromContract('userPoolArn');

    // Read the contract.
    runner.addToRolePolicy(
      new iam.PolicyStatement({
        actions: ['ssm:GetParametersByPath', 'ssm:GetParameter'],
        resources: [`arn:aws:ssm:${region}:${account}:parameter${contractPath}`, `arn:aws:ssm:${region}:${account}:parameter${contractPath}/*`],
      }),
    );
    // Test identities.
    runner.addToRolePolicy(
      new iam.PolicyStatement({ actions: ['secretsmanager:GetSecretValue'], resources: [fromContract('testIdentitiesSecretArn')] }),
    );
    // Key settings (all envs) and round-trip (not prod).
    runner.addToRolePolicy(
      new iam.PolicyStatement({
        actions: ['kms:DescribeKey', 'kms:GetKeyRotationStatus', ...(readOnly ? [] : ['kms:Encrypt', 'kms:Decrypt'])],
        resources: [fromContract('userDataKeyArn')],
      }),
    );
    // Budget check.
    runner.addToRolePolicy(
      new iam.PolicyStatement({
        actions: ['budgets:ViewBudget'],
        resources: [`arn:aws:budgets::${account}:budget/talescout-${env}-monthly`],
      }),
    );
    // Clean up throwaway sign-ups (not prod: no sign-up tests run there).
    if (!readOnly) {
      runner.addToRolePolicy(
        new iam.PolicyStatement({ actions: ['cognito-idp:AdminDeleteUser', 'cognito-idp:AdminGetUser'], resources: [userPoolArn] }),
      );
    }
    // Write results to our own partition only (dynamodb:LeadingKeys, LLD section 9).
    runner.addToRolePolicy(
      new iam.PolicyStatement({
        actions: ['dynamodb:PutItem', 'dynamodb:UpdateItem'],
        resources: [fromContract('testResultsTableArn')],
        conditions: { 'ForAllValues:StringEquals': { 'dynamodb:LeadingKeys': ['SERVICE#foundation'] } },
      }),
    );

    // Nightly run, 03:00 UTC.
    const scheduleRole = new iam.Role(this, 'ScheduleRole', {
      assumedBy: new iam.ServicePrincipal('scheduler.amazonaws.com'),
    });
    runner.grantInvoke(scheduleRole);
    new scheduler.CfnSchedule(this, 'Nightly', {
      name: `talescout-${env}-foundation-tests-nightly`,
      scheduleExpression: 'cron(0 3 * * ? *)',
      flexibleTimeWindow: { mode: 'OFF' },
      target: {
        arn: runner.functionArn,
        roleArn: scheduleRole.roleArn,
        input: JSON.stringify({ trigger: 'schedule', startedBy: 'eventbridge-scheduler' }),
        retryPolicy: { maximumRetryAttempts: 0 },
      },
    });

    // Lets the admin website and CI find the runner (project convention).
    new ssm.StringParameter(this, 'RunnerArnParam', {
      parameterName: `/talescout/${env}/tests/foundation/runnerArn`,
      stringValue: runner.functionArn,
      description: 'Foundation tests runner Lambda ARN',
    });
  }
}
