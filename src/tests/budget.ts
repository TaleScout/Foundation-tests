import { DescribeBudgetCommand, DescribeNotificationsForBudgetCommand } from '@aws-sdk/client-budgets';
import { GetCallerIdentityCommand } from '@aws-sdk/client-sts';
import { budgets, sts } from '../aws';
import { assert, TestCase } from '../framework';

export const budgetTests: TestCase[] = [
  {
    name: 'Budget exists',
    envs: ['dev', 'staging', 'prod'],
    async run({ env }) {
      const { Account } = await sts.send(new GetCallerIdentityCommand({}));
      const BudgetName = `talescout-${env}-monthly`;
      const budget = await budgets.send(new DescribeBudgetCommand({ AccountId: Account!, BudgetName }));
      assert(budget.Budget?.TimeUnit === 'MONTHLY', `${BudgetName} is not monthly`);
      const notes = await budgets.send(new DescribeNotificationsForBudgetCommand({ AccountId: Account!, BudgetName }));
      const thresholds = (notes.Notifications ?? []).map((n) => n.Threshold).sort((a, b) => (a ?? 0) - (b ?? 0));
      assert(thresholds.includes(80) && thresholds.includes(100), `Alert thresholds are ${thresholds.join(', ')}`);
    },
  },
];
