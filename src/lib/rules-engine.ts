import { prisma } from './db';
import { Prisma } from '@prisma/client';
import type { RuleCondition, RuleAction } from './validations';
import type { Transaction, Rule } from '@prisma/client';

interface TransactionForRules {
  id: string;
  rawDescription: string;
  normalizedDescription: string;
  amount: number;
  direction: string;
  merchantId: string | null;
  categoryId: string | null;
}

/**
 * Evaluate if a transaction matches a rule's conditions
 */
export function evaluateConditions(
  transaction: TransactionForRules,
  conditions: RuleCondition[]
): boolean {
  // All conditions must match (AND logic)
  return conditions.every((condition) => {
    switch (condition.type) {
      case 'description_contains': {
        const desc = condition.caseSensitive 
          ? transaction.rawDescription 
          : transaction.rawDescription.toLowerCase();
        const search = condition.caseSensitive 
          ? condition.value 
          : condition.value.toLowerCase();
        return desc.includes(search);
      }
      
      case 'description_regex': {
        try {
          const regex = new RegExp(condition.value, 'i');
          return regex.test(transaction.rawDescription);
        } catch {
          return false;
        }
      }
      
      case 'amount_range': {
        const absAmount = Math.abs(Number(transaction.amount));
        if (condition.min !== undefined && absAmount < condition.min) {
          return false;
        }
        if (condition.max !== undefined && absAmount > condition.max) {
          return false;
        }
        return true;
      }
      
      case 'direction': {
        return transaction.direction === condition.value;
      }
      
      case 'category_is_null': {
        return transaction.categoryId === null;
      }
      
      case 'merchant_is_null': {
        return transaction.merchantId === null;
      }
      
      default:
        return false;
    }
  });
}

/**
 * Apply a rule's actions to a transaction
 */
export async function applyActions(
  transactionId: string,
  actions: RuleAction[]
): Promise<Record<string, unknown>> {
  const updates: Record<string, unknown> = {};
  const actionsTaken: Record<string, unknown> = {};

  for (const action of actions) {
    switch (action.type) {
      case 'set_merchant': {
        updates.merchantId = action.merchantId;
        actionsTaken.merchantId = action.merchantId;
        break;
      }
      
      case 'set_category': {
        updates.categoryId = action.categoryId;
        actionsTaken.categoryId = action.categoryId;
        break;
      }
      
      case 'add_tag': {
        // Handle tag addition separately
        await prisma.transactionTag.upsert({
          where: {
            transactionId_tagId: {
              transactionId,
              tagId: action.tagId,
            },
          },
          create: {
            transactionId,
            tagId: action.tagId,
          },
          update: {},
        });
        actionsTaken.addedTag = action.tagId;
        break;
      }
    }
  }

  if (Object.keys(updates).length > 0) {
    await prisma.transaction.update({
      where: { id: transactionId },
      data: updates,
    });
  }

  return actionsTaken;
}

/**
 * Run all enabled rules against a single transaction
 */
export async function runRulesOnTransaction(
  transaction: TransactionForRules,
  userId: string
): Promise<{ rulesApplied: number; ruleIds: string[] }> {
  const rules = await prisma.rule.findMany({
    where: {
      userId,
      enabled: true,
    },
    orderBy: { priority: 'asc' },
  });

  const appliedRuleIds: string[] = [];

  for (const rule of rules) {
    const conditions = rule.conditionsJson as RuleCondition[];
    const actions = rule.actionsJson as RuleAction[];

    if (evaluateConditions(transaction, conditions)) {
      const actionsTaken = await applyActions(transaction.id, actions);

      // Record the rule run for audit
      await prisma.ruleRun.create({
        data: {
          ruleId: rule.id,
          transactionId: transaction.id,
          actionsTaken: actionsTaken as Prisma.InputJsonValue,
        },
      });

      appliedRuleIds.push(rule.id);

      // Refresh transaction data after actions (for subsequent rules)
      const updated = await prisma.transaction.findUnique({
        where: { id: transaction.id },
        select: {
          merchantId: true,
          categoryId: true,
        },
      });

      if (updated) {
        transaction.merchantId = updated.merchantId;
        transaction.categoryId = updated.categoryId;
      }
    }
  }

  return {
    rulesApplied: appliedRuleIds.length,
    ruleIds: appliedRuleIds,
  };
}

/**
 * Run all enabled rules against all transactions (for "re-run all" feature)
 */
export async function runRulesOnAllTransactions(
  userId: string,
  options: { 
    onlyUnmatched?: boolean; 
    clearExisting?: boolean;
  } = {}
): Promise<{
  transactionsProcessed: number;
  rulesApplied: number;
}> {
  const { onlyUnmatched = false, clearExisting = false } = options;

  // Get the user's account(s)
  const accounts = await prisma.account.findMany({
    where: { userId },
    select: { id: true },
  });
  const accountIds = accounts.map((a) => a.id);

  // Build query for transactions
  const whereClause: Record<string, unknown> = {
    accountId: { in: accountIds },
  };

  if (onlyUnmatched) {
    whereClause.OR = [
      { merchantId: null },
      { categoryId: null },
    ];
  }

  // Get transactions
  const transactions = await prisma.transaction.findMany({
    where: whereClause,
    select: {
      id: true,
      rawDescription: true,
      normalizedDescription: true,
      amount: true,
      direction: true,
      merchantId: true,
      categoryId: true,
    },
  });

  // Clear existing rule runs if requested
  if (clearExisting) {
    await prisma.ruleRun.deleteMany({
      where: {
        transactionId: { in: transactions.map((t) => t.id) },
      },
    });
  }

  let totalRulesApplied = 0;

  for (const transaction of transactions) {
    const result = await runRulesOnTransaction(
      {
        ...transaction,
        amount: Number(transaction.amount),
      },
      userId
    );
    totalRulesApplied += result.rulesApplied;
  }

  return {
    transactionsProcessed: transactions.length,
    rulesApplied: totalRulesApplied,
  };
}

/**
 * Get rule run history for a transaction
 */
export async function getRuleRunsForTransaction(
  transactionId: string
): Promise<Array<{
  ruleId: string;
  ruleName: string;
  appliedAt: Date;
  actionsTaken: unknown;
}>> {
  const runs = await prisma.ruleRun.findMany({
    where: { transactionId },
    include: {
      rule: { select: { name: true } },
    },
    orderBy: { appliedAt: 'desc' },
  });

  return runs.map((run) => ({
    ruleId: run.ruleId,
    ruleName: run.rule.name,
    appliedAt: run.appliedAt,
    actionsTaken: run.actionsTaken,
  }));
}
