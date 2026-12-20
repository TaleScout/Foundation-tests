#!/usr/bin/env node
import { App } from 'aws-cdk-lib';
import { EnvName, FoundationTestsStack } from '../lib/tests-stack';

/** Usage: npx cdk deploy TaleScoutFoundationTests-dev -c env=dev [-c testsVersion=<git sha>] */
const app = new App();
const envName = ((app.node.tryGetContext('env') as string | undefined) ?? 'dev') as EnvName;
if (!['dev', 'staging', 'prod'].includes(envName)) throw new Error(`Unknown env "${envName}"`);

new FoundationTestsStack(app, `TaleScoutFoundationTests-${envName}`, {
  env: { account: process.env.CDK_DEFAULT_ACCOUNT, region: process.env.CDK_DEFAULT_REGION ?? 'us-east-1' },
  description: `TaleScout Foundation tests runner (${envName})`,
  envName,
  testsVersion: app.node.tryGetContext('testsVersion') as string | undefined,
});
