import { TestCase } from '../framework';
import { budgetTests } from './budget';
import { cognitoTests } from './cognito';
import { contractTests } from './contract';
import { kmsTests } from './kms';
import { resultsTests } from './results';

/** All Foundation tests, in the order of the LLD section 14 table. */
export const ALL_TESTS: TestCase[] = [
  ...contractTests,
  ...cognitoTests,
  ...kmsTests,
  ...resultsTests,
  ...budgetTests,
];
