import { App } from 'aws-cdk-lib';
import { Match, Template } from 'aws-cdk-lib/assertions';
import { describe, expect, it } from 'vitest';
import { EnvName, FoundationTestsStack } from '../lib/tests-stack';

function synth(envName: EnvName): Template {
  const app = new App();
  return Template.fromStack(
    new FoundationTestsStack(app, `T-${envName}`, { env: { account: '111111111111', region: 'us-east-1' }, envName }),
  );
}

const allActions = (t: Template): string[] =>
  Object.values(t.findResources('AWS::IAM::Policy')).flatMap((p) =>
    (p.Properties.PolicyDocument.Statement as { Action: string | string[] }[]).flatMap((s) => [s.Action].flat()),
  );

describe('FoundationTestsStack', () => {
  const dev = synth('dev');
  const prod = synth('prod');

  it('publishes the runner ARN for the admin website and CI', () => {
    dev.hasResourceProperties('AWS::SSM::Parameter', { Name: '/talescout/dev/tests/foundation/runnerArn' });
  });

  it('runs nightly', () => {
    dev.hasResourceProperties('AWS::Scheduler::Schedule', {
      ScheduleExpression: 'cron(0 3 * * ? *)',
      Target: Match.objectLike({ Input: JSON.stringify({ trigger: 'schedule', startedBy: 'eventbridge-scheduler' }) }),
    });
  });

  it('writes results only to its own partition', () => {
    dev.hasResourceProperties('AWS::IAM::Policy', {
      PolicyDocument: {
        Statement: Match.arrayWith([
          Match.objectLike({
            Action: ['dynamodb:PutItem', 'dynamodb:UpdateItem'],
            Condition: { 'ForAllValues:StringEquals': { 'dynamodb:LeadingKeys': ['SERVICE#foundation'] } },
          }),
        ]),
      },
    });
  });

  it('is read-only in prod (no encrypt, decrypt or user deletion)', () => {
    const prodActions = allActions(prod);
    for (const a of ['kms:Encrypt', 'kms:Decrypt', 'cognito-idp:AdminDeleteUser']) {
      expect(prodActions).not.toContain(a);
      expect(allActions(dev)).toContain(a);
    }
  });
});
