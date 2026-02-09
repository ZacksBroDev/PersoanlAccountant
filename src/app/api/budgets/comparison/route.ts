import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { validateSession } from '@/lib/auth';
import { getMonthBounds } from '@/lib/utils';

export async function GET(request: NextRequest) {
  try {
    const { user } = await validateSession();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const month = searchParams.get('month'); // YYYY-MM format

    if (!month) {
      return NextResponse.json({ error: 'Month required' }, { status: 400 });
    }

    const monthDate = new Date(month + '-01');
    const { start, end } = getMonthBounds(monthDate);

    // Get user's accounts
    const accounts = await prisma.account.findMany({
      where: { userId: user.id },
      select: { id: true },
    });
    const accountIds = accounts.map((a) => a.id);

    // Get budgets for the month
    const budgets = await prisma.budget.findMany({
      where: { month: monthDate },
      include: {
        category: {
          select: { id: true, name: true, color: true, isIncome: true },
        },
      },
    });

    // Get actual spending by category for the month
    const actuals = await prisma.transaction.groupBy({
      by: ['categoryId'],
      where: {
        accountId: { in: accountIds },
        date: { gte: start, lte: end },
        direction: 'expense',
      },
      _sum: { amount: true },
    });

    // Combine budgets with actuals
    const comparison = budgets.map((budget) => {
      const actual = actuals.find((a) => a.categoryId === budget.categoryId);
      const actualAmount = actual?._sum?.amount 
        ? Math.abs(Number(actual._sum.amount)) 
        : 0;
      const plannedAmount = Number(budget.plannedAmount);
      const remaining = plannedAmount - actualAmount;
      const percentUsed = plannedAmount > 0 
        ? Math.round((actualAmount / plannedAmount) * 100) 
        : 0;

      return {
        budgetId: budget.id,
        categoryId: budget.categoryId,
        categoryName: budget.category.name,
        categoryColor: budget.category.color,
        plannedAmount,
        actualAmount,
        remaining,
        percentUsed,
        isOverBudget: actualAmount > plannedAmount,
      };
    });

    // Get uncategorized spending
    const uncategorized = actuals.find((a) => a.categoryId === null);
    const uncategorizedAmount = uncategorized?._sum?.amount
      ? Math.abs(Number(uncategorized._sum.amount))
      : 0;

    // Get total income and expenses for the month
    const totals = await prisma.transaction.groupBy({
      by: ['direction'],
      where: {
        accountId: { in: accountIds },
        date: { gte: start, lte: end },
      },
      _sum: { amount: true },
    });

    const income = totals.find((t) => t.direction === 'income')?._sum?.amount || 0;
    const expenses = totals.find((t) => t.direction === 'expense')?._sum?.amount || 0;

    return NextResponse.json({
      month,
      budgets: comparison,
      uncategorizedAmount,
      totals: {
        income: Number(income),
        expenses: Math.abs(Number(expenses)),
        net: Number(income) + Number(expenses),
        totalBudgeted: budgets.reduce((sum, b) => sum + Number(b.plannedAmount), 0),
        totalActual: comparison.reduce((sum, c) => sum + c.actualAmount, 0),
      },
    });
  } catch (error) {
    console.error('Get budget comparison error:', error);
    return NextResponse.json(
      { error: 'Failed to fetch budget comparison' },
      { status: 500 }
    );
  }
}
