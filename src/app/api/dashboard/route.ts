import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { validateSession } from '@/lib/auth';
import { getMonthBounds, amountsMatch, daysBetween } from '@/lib/utils';

export async function GET(request: NextRequest) {
  try {
    const { user } = await validateSession();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const type = searchParams.get('type');
    const months = parseInt(searchParams.get('months') || '6', 10);
    const days = parseInt(searchParams.get('days') || '30', 10);

    // Get user's accounts
    const accounts = await prisma.account.findMany({
      where: { userId: user.id },
      select: { id: true },
    });
    const accountIds = accounts.map((a) => a.id);

    switch (type) {
      case 'spending-by-category':
        return await getSpendingByCategory(accountIds, months);
      case 'cashflow':
        return await getCashflow(accountIds, months);
      case 'top-merchants':
        return await getTopMerchants(accountIds, days);
      case 'subscriptions':
        return await detectSubscriptions(accountIds);
      case 'summary':
        return await getSummary(accountIds);
      default:
        return NextResponse.json({ error: 'Invalid dashboard type' }, { status: 400 });
    }
  } catch (error) {
    console.error('Dashboard error:', error);
    return NextResponse.json(
      { error: 'Failed to fetch dashboard data' },
      { status: 500 }
    );
  }
}

async function getSpendingByCategory(accountIds: string[], months: number) {
  const startDate = new Date();
  startDate.setMonth(startDate.getMonth() - months + 1);
  startDate.setDate(1);
  startDate.setHours(0, 0, 0, 0);

  // Get spending grouped by month and category
  const transactions = await prisma.transaction.findMany({
    where: {
      accountId: { in: accountIds },
      date: { gte: startDate },
      direction: 'expense',
    },
    include: {
      category: { select: { id: true, name: true, color: true } },
    },
  });

  // Group by month and category
  const monthlyData: Record<string, Record<string, number>> = {};
  const categories: Record<string, { name: string; color: string }> = {};

  transactions.forEach((t) => {
    const monthKey = t.date.toISOString().slice(0, 7);
    const categoryName = t.category?.name || 'Uncategorized';
    const categoryId = t.category?.id || 'uncategorized';

    if (!monthlyData[monthKey]) monthlyData[monthKey] = {};
    if (!monthlyData[monthKey][categoryId]) monthlyData[monthKey][categoryId] = 0;
    
    monthlyData[monthKey][categoryId] += Math.abs(Number(t.amount));

    if (!categories[categoryId]) {
      categories[categoryId] = {
        name: categoryName,
        color: t.category?.color || '#9ca3af',
      };
    }
  });

  // Build series data
  const sortedMonths = Object.keys(monthlyData).sort();
  const series = Object.entries(categories).map(([id, cat]) => ({
    id,
    name: cat.name,
    color: cat.color,
    data: sortedMonths.map((month) => monthlyData[month]?.[id] || 0),
  }));

  return NextResponse.json({
    months: sortedMonths,
    series,
    categories,
  });
}

async function getCashflow(accountIds: string[], months: number) {
  const startDate = new Date();
  startDate.setMonth(startDate.getMonth() - months + 1);
  startDate.setDate(1);
  startDate.setHours(0, 0, 0, 0);

  const transactions = await prisma.transaction.findMany({
    where: {
      accountId: { in: accountIds },
      date: { gte: startDate },
    },
    select: {
      date: true,
      amount: true,
      direction: true,
    },
  });

  // Group by month
  const monthlyData: Record<string, { income: number; expense: number }> = {};

  transactions.forEach((t) => {
    const monthKey = t.date.toISOString().slice(0, 7);
    if (!monthlyData[monthKey]) {
      monthlyData[monthKey] = { income: 0, expense: 0 };
    }

    const amount = Number(t.amount);
    if (t.direction === 'income') {
      monthlyData[monthKey].income += amount;
    } else {
      monthlyData[monthKey].expense += Math.abs(amount);
    }
  });

  const sortedMonths = Object.keys(monthlyData).sort();
  
  return NextResponse.json({
    months: sortedMonths,
    income: sortedMonths.map((m) => monthlyData[m].income),
    expenses: sortedMonths.map((m) => monthlyData[m].expense),
    net: sortedMonths.map((m) => monthlyData[m].income - monthlyData[m].expense),
  });
}

async function getTopMerchants(accountIds: string[], days: number) {
  const startDate = new Date();
  startDate.setDate(startDate.getDate() - days);

  const result = await prisma.transaction.groupBy({
    by: ['merchantId'],
    where: {
      accountId: { in: accountIds },
      date: { gte: startDate },
      direction: 'expense',
      merchantId: { not: null },
    },
    _sum: { amount: true },
    _count: true,
  });

  // Get merchant details
  const merchantIds = result.map((r) => r.merchantId).filter(Boolean) as string[];
  const merchants = await prisma.merchant.findMany({
    where: { id: { in: merchantIds } },
    select: { id: true, name: true },
  });

  const merchantMap = new Map(merchants.map((m) => [m.id, m.name]));

  const topMerchants = result
    .map((r) => ({
      merchantId: r.merchantId,
      merchantName: merchantMap.get(r.merchantId!) || 'Unknown',
      totalSpent: Math.abs(Number(r._sum.amount)),
      transactionCount: r._count,
    }))
    .sort((a, b) => b.totalSpent - a.totalSpent)
    .slice(0, 10);

  return NextResponse.json({ merchants: topMerchants, days });
}

async function detectSubscriptions(accountIds: string[]) {
  // Look at last 90 days of transactions
  const startDate = new Date();
  startDate.setDate(startDate.getDate() - 90);

  const transactions = await prisma.transaction.findMany({
    where: {
      accountId: { in: accountIds },
      date: { gte: startDate },
      direction: 'expense',
    },
    include: {
      merchant: { select: { id: true, name: true, isSubscription: true } },
    },
    orderBy: { date: 'asc' },
  });

  // Group by merchant or normalized description
  const grouped: Record<string, Array<{ date: Date; amount: number }>> = {};

  transactions.forEach((t) => {
    const key = t.merchantId || t.normalizedDescription;
    if (!grouped[key]) grouped[key] = [];
    grouped[key].push({
      date: t.date,
      amount: Math.abs(Number(t.amount)),
    });
  });

  // Detect recurring patterns (monthly-ish)
  const subscriptions: Array<{
    key: string;
    name: string;
    amount: number;
    frequency: string;
    confidence: number;
    lastCharge: Date;
  }> = [];

  for (const [key, txns] of Object.entries(grouped)) {
    if (txns.length < 2) continue;

    // Check for similar amounts
    const amounts = txns.map((t) => t.amount);
    const avgAmount = amounts.reduce((a, b) => a + b, 0) / amounts.length;
    const amountsMatch = amounts.every((a) => 
      Math.abs(a - avgAmount) / avgAmount < 0.1 // Within 10%
    );

    if (!amountsMatch) continue;

    // Check for regular intervals
    const intervals: number[] = [];
    for (let i = 1; i < txns.length; i++) {
      intervals.push(daysBetween(txns[i].date, txns[i - 1].date));
    }

    const avgInterval = intervals.reduce((a, b) => a + b, 0) / intervals.length;
    
    // Determine frequency
    let frequency = 'unknown';
    let confidence = 0;

    if (avgInterval >= 25 && avgInterval <= 35) {
      frequency = 'monthly';
      confidence = 0.9;
    } else if (avgInterval >= 12 && avgInterval <= 16) {
      frequency = 'bi-weekly';
      confidence = 0.8;
    } else if (avgInterval >= 6 && avgInterval <= 8) {
      frequency = 'weekly';
      confidence = 0.7;
    } else if (avgInterval >= 355 && avgInterval <= 375) {
      frequency = 'yearly';
      confidence = 0.9;
    }

    if (frequency !== 'unknown') {
      // Get the merchant name
      const lastTxn = transactions.find(
        (t) => (t.merchantId || t.normalizedDescription) === key
      );
      
      subscriptions.push({
        key,
        name: lastTxn?.merchant?.name || lastTxn?.normalizedDescription || key,
        amount: avgAmount,
        frequency,
        confidence,
        lastCharge: txns[txns.length - 1].date,
      });
    }
  }

  return NextResponse.json({
    subscriptions: subscriptions.sort((a, b) => b.amount - a.amount),
  });
}

async function getSummary(accountIds: string[]) {
  const now = new Date();
  const thisMonthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const lastMonthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const lastMonthEnd = new Date(now.getFullYear(), now.getMonth(), 0);

  // This month's stats
  const thisMonth = await prisma.transaction.groupBy({
    by: ['direction'],
    where: {
      accountId: { in: accountIds },
      date: { gte: thisMonthStart },
    },
    _sum: { amount: true },
    _count: true,
  });

  // Last month's stats
  const lastMonth = await prisma.transaction.groupBy({
    by: ['direction'],
    where: {
      accountId: { in: accountIds },
      date: { gte: lastMonthStart, lte: lastMonthEnd },
    },
    _sum: { amount: true },
  });

  // Uncategorized count
  const uncategorizedCount = await prisma.transaction.count({
    where: {
      accountId: { in: accountIds },
      categoryId: null,
    },
  });

  // Total transaction count
  const totalTransactions = await prisma.transaction.count({
    where: { accountId: { in: accountIds } },
  });

  const thisMonthIncome = Number(thisMonth.find((t) => t.direction === 'income')?._sum.amount || 0);
  const thisMonthExpenses = Math.abs(Number(thisMonth.find((t) => t.direction === 'expense')?._sum.amount || 0));
  const lastMonthExpenses = Math.abs(Number(lastMonth.find((t) => t.direction === 'expense')?._sum.amount || 0));

  return NextResponse.json({
    thisMonth: {
      income: thisMonthIncome,
      expenses: thisMonthExpenses,
      net: thisMonthIncome - thisMonthExpenses,
      transactionCount: thisMonth.reduce((sum, t) => sum + t._count, 0),
    },
    lastMonth: {
      expenses: lastMonthExpenses,
    },
    expenseChange: lastMonthExpenses > 0
      ? ((thisMonthExpenses - lastMonthExpenses) / lastMonthExpenses) * 100
      : 0,
    uncategorizedCount,
    totalTransactions,
  });
}
