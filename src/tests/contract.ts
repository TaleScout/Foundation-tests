import { assert, TestCase } from '../framework';

export const CONTRACT_PARAMETERS = [
  'version',
  'userPoolId',
  'userPoolArn',
  'appClientId',
  'webClientId',
  'userDataKeyArn',
  'testResultsTableName',
  'testResultsTableArn',
  'testIdentitiesSecretArn',
  'githubOidcProviderArn',
] as const;

/** The contract major version these tests were written for. */
export const EXPECTED_MAJOR = 1;

export const contractTests: TestCase[] = [
  {
    name: 'Contract complete',
    envs: ['dev', 'staging', 'prod'],
    async run({ contract }) {
      const missing = CONTRACT_PARAMETERS.filter((p) => !contract[p]?.trim());
      assert(missing.length === 0, `Missing or empty SSM parameters: ${missing.join(', ')}`);
    },
  },
  {
    name: 'Contract version',
    envs: ['dev', 'staging', 'prod'],
    async run({ contract }) {
      const version = contract.version ?? '';
      assert(/^\d+\.\d+\.\d+$/.test(version), `version "${version}" is not semver`);
      const major = Number(version.split('.')[0]);
      assert(major === EXPECTED_MAJOR, `Expected contract major ${EXPECTED_MAJOR}, got ${version}`);
    },
  },
];
