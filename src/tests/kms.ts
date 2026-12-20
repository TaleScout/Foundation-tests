import { DecryptCommand, DescribeKeyCommand, EncryptCommand, GetKeyRotationStatusCommand } from '@aws-sdk/client-kms';
import { kms } from '../aws';
import { assert, TestCase } from '../framework';

export const kmsTests: TestCase[] = [
  {
    name: 'Key usable',
    envs: ['dev', 'staging'],
    async run({ contract, runId }) {
      const plaintext = Buffer.from(`talescout foundation test ${runId}`);
      const enc = await kms.send(new EncryptCommand({ KeyId: contract.userDataKeyArn!, Plaintext: plaintext }));
      assert(enc.CiphertextBlob, 'Encrypt returned no ciphertext');
      const dec = await kms.send(new DecryptCommand({ CiphertextBlob: enc.CiphertextBlob, KeyId: contract.userDataKeyArn! }));
      assert(Buffer.from(dec.Plaintext ?? []).equals(plaintext), 'Decrypt did not return the original text');
    },
  },
  {
    name: 'Key settings',
    envs: ['dev', 'staging', 'prod'],
    async run({ contract }) {
      const key = await kms.send(new DescribeKeyCommand({ KeyId: contract.userDataKeyArn! }));
      assert(key.KeyMetadata?.Enabled === true, 'User data key is not enabled');
      assert(key.KeyMetadata?.KeyManager === 'CUSTOMER', 'User data key is not customer-managed');
      const rotation = await kms.send(new GetKeyRotationStatusCommand({ KeyId: contract.userDataKeyArn! }));
      assert(rotation.KeyRotationEnabled === true, 'Key rotation is off');
    },
  },
];
