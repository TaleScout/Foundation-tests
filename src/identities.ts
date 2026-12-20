import { GetSecretValueCommand } from '@aws-sdk/client-secrets-manager';
import { AuthenticationDetails, CognitoUser, CognitoUserPool, CognitoUserSession } from 'amazon-cognito-identity-js';
import { secrets } from './aws';

export interface Identity {
  email: string;
  password: string;
}
export interface TestIdentities {
  family: Identity;
  admin: Identity;
}

let cached: TestIdentities | undefined;

export async function loadIdentities(secretArn: string): Promise<TestIdentities> {
  if (!cached) {
    const res = await secrets.send(new GetSecretValueCommand({ SecretId: secretArn }));
    cached = JSON.parse(res.SecretString ?? '{}') as TestIdentities;
  }
  return cached;
}

/** Signs in with SRP, the only flow the Foundation clients allow. */
export function signInSrp(userPoolId: string, clientId: string, identity: Identity): Promise<CognitoUserSession> {
  const pool = new CognitoUserPool({ UserPoolId: userPoolId, ClientId: clientId });
  const user = new CognitoUser({ Username: identity.email, Pool: pool });
  const details = new AuthenticationDetails({ Username: identity.email, Password: identity.password });
  return new Promise((resolve, reject) => {
    user.authenticateUser(details, {
      onSuccess: resolve,
      onFailure: reject,
      newPasswordRequired: () => reject(new Error('User must change password')),
      mfaRequired: () => reject(new Error('Unexpected MFA challenge')),
      totpRequired: () => reject(new Error('Unexpected TOTP challenge')),
    });
  });
}

/** Decodes a JWT payload without verifying it (Cognito already signed it; we only inspect claims). */
export function claims(jwt: string): Record<string, unknown> {
  const payload = jwt.split('.')[1] ?? '';
  return JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as Record<string, unknown>;
}
