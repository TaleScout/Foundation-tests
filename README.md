# Foundation-tests

Tests for the **Foundation** repo. They use only Foundation's public interface: the SSM contract
under `/talescout/<env>/foundation/`, Cognito sign-in, and the test identities secret. Nothing here
imports Foundation's code (see the Foundation LLD, section 14).

## What runs where

| Test | dev | staging | prod (read-only) |
| --- | --- | --- | --- |
| Contract complete | ✓ | ✓ | ✓ |
| Contract version | ✓ | ✓ | ✓ |
| Family sign-in | ✓ | ✓ | ✓ |
| Admin group | ✓ | ✓ | ✓ |
| Password policy | ✓ | ✓ | |
| Auto-confirm | ✓ | | |
| Email verification | | ✓ | |
| Key usable | ✓ | ✓ | |
| Key settings | ✓ | ✓ | ✓ |
| Results partition lock | ✓ | ✓ | |
| Budget exists | ✓ | ✓ | ✓ |

## How it runs

- A runner Lambda `talescout-<env>-foundation-tests` runs every test for its environment.
- It runs nightly at 03:00 UTC, on demand from the admin website, and after every deploy.
- Each run is written to the Foundation Test Results table under `SERVICE#foundation`
  (format: `contract/test-run.schema.json`, copied from Foundation). The runner's role can only
  write that partition.
- The runner ARN is published at `/talescout/<env>/tests/foundation/runnerArn`.

## Commands

```bash
npm ci
npm run build                     # type check
npm test                          # unit tests (no AWS needed)
npx tsx scripts/run-local.ts dev  # run the real tests against dev with your AWS credentials
npx cdk deploy TaleScoutFoundationTests-dev -c env=dev
```

Deploy Foundation first: this stack reads its SSM parameters at deploy time.
