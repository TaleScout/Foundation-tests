import {
  AdminDeleteUserCommand,
  AdminGetUserCommand,
  InvalidPasswordException,
  SignUpCommand,
} from '@aws-sdk/client-cognito-identity-provider';
import { cognito, region } from '../aws';
import { assert, TestCase, TestContext } from '../framework';
import { claims, loadIdentities, signInSrp } from '../identities';

function throwawayEmail(ctx: TestContext, domain: string, label: string): string {
  return `test+${ctx.runId.toLowerCase()}-${label}@${domain}`;
}

async function deleteUser(userPoolId: string, email: string): Promise<void> {
  try {
    await cognito.send(new AdminDeleteUserCommand({ UserPoolId: userPoolId, Username: email }));
  } catch (err) {
    if ((err as Error).name !== 'UserNotFoundException') throw err;
  }
}

export const cognitoTests: TestCase[] = [
  {
    name: 'Family sign-in',
    envs: ['dev', 'staging', 'prod'],
    async run({ contract }) {
      const ids = await loadIdentities(contract.testIdentitiesSecretArn!);
      const session = await signInSrp(contract.userPoolId!, contract.appClientId!, ids.family);
      const id = claims(session.getIdToken().getJwtToken());
      const access = claims(session.getAccessToken().getJwtToken());
      const issuer = `https://cognito-idp.${region}.amazonaws.com/${contract.userPoolId}`;
      assert(id.iss === issuer, `ID token issuer ${String(id.iss)} != ${issuer}`);
      assert(id.aud === contract.appClientId, 'ID token audience is not the app client');
      assert(access.client_id === contract.appClientId, 'Access token client_id is not the app client');
      assert(id.email === ids.family.email, 'ID token email does not match the test family');
    },
  },
  {
    name: 'Admin group',
    envs: ['dev', 'staging', 'prod'],
    async run({ contract }) {
      const ids = await loadIdentities(contract.testIdentitiesSecretArn!);
      const admin = await signInSrp(contract.userPoolId!, contract.webClientId!, ids.admin);
      const family = await signInSrp(contract.userPoolId!, contract.webClientId!, ids.family);
      const adminGroups = (claims(admin.getIdToken().getJwtToken())['cognito:groups'] as string[]) ?? [];
      const familyGroups = (claims(family.getIdToken().getJwtToken())['cognito:groups'] as string[]) ?? [];
      assert(adminGroups.includes('admin'), 'Test admin token does not list the admin group');
      assert(!familyGroups.includes('admin'), 'Test family token lists the admin group');
    },
  },
  {
    name: 'Password policy',
    envs: ['dev', 'staging'],
    async run(ctx) {
      const { contract } = ctx;
      const email = throwawayEmail(ctx, await ctx.emailDomain(), 'weak');
      try {
        await cognito.send(
          new SignUpCommand({
            ClientId: contract.appClientId!,
            Username: email,
            Password: 'weakpass',
            UserAttributes: [{ Name: 'email', Value: email }],
          }),
        );
        await deleteUser(contract.userPoolId!, email);
        assert(false, 'A weak password was accepted');
      } catch (err) {
        if (err instanceof InvalidPasswordException) return;
        throw err;
      }
    },
  },
  {
    name: 'Auto-confirm',
    envs: ['dev'],
    async run(ctx) {
      const { contract } = ctx;
      const email = throwawayEmail(ctx, await ctx.emailDomain(), 'auto');
      try {
        const res = await cognito.send(
          new SignUpCommand({
            ClientId: contract.appClientId!,
            Username: email,
            Password: `Aa1${ctx.runId}`,
            UserAttributes: [{ Name: 'email', Value: email }],
          }),
        );
        assert(res.UserConfirmed === true, 'New dev sign-up was not auto-confirmed');
      } finally {
        await deleteUser(contract.userPoolId!, email);
      }
    },
  },
  {
    name: 'Email verification',
    envs: ['staging'],
    async run(ctx) {
      const { contract } = ctx;
      const email = throwawayEmail(ctx, await ctx.emailDomain(), 'verify');
      try {
        const res = await cognito.send(
          new SignUpCommand({
            ClientId: contract.appClientId!,
            Username: email,
            Password: `Aa1${ctx.runId}`,
            UserAttributes: [{ Name: 'email', Value: email }],
          }),
        );
        assert(res.UserConfirmed === false, 'New sign-up was confirmed without the email code');
        const user = await cognito.send(new AdminGetUserCommand({ UserPoolId: contract.userPoolId!, Username: email }));
        assert(user.UserStatus === 'UNCONFIRMED', `Expected UNCONFIRMED, got ${user.UserStatus}`);
      } finally {
        await deleteUser(contract.userPoolId!, email);
      }
    },
  },
];
