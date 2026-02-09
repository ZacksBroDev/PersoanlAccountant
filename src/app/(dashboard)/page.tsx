'use client';

import { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { formatCurrency } from '@/lib/utils';

// Dynamic import for ECharts to avoid SSR issues
const ReactECharts = dynamic(() => import('echarts-for-react'), { ssr: false });

interface SummaryData {
  thisMonth: {
    income: number;
    expenses: number;
    net: number;
    transactionCount: number;
  };
  lastMonth: {
    expenses: number;
  };
  expenseChange: number;
  uncategorizedCount: number;
  totalTransactions: number;
}

interface SpendingData {
  months: string[];
  series: Array<{
    id: string;
    name: string;
    color: string;
    data: number[];
  }>;
}

interface CashflowData {
  months: string[];
  income: number[];
  expenses: number[];
  net: number[];
}

interface Subscription {
  key: string;
  name: string;
  amount: number;
  frequency: string;
  confidence: number;
  lastCharge: string;
}

interface TopMerchant {
  merchantId: string;
  merchantName: string;
  totalSpent: number;
  transactionCount: number;
}

interface Transaction {
  id: string;
  date: string;
  amount: number;
  direction: string;
  rawDescription: string;
  category?: { name: string; color: string } | null;
}

export default function DashboardPage() {
  const [summary, setSummary] = useState<SummaryData | null>(null);
  const [spending, setSpending] = useState<SpendingData | null>(null);
  const [cashflow, setCashflow] = useState<CashflowData | null>(null);
  const [subscriptions, setSubscriptions] = useState<Subscription[]>([]);
  const [topMerchants, setTopMerchants] = useState<TopMerchant[]>([]);
  const [recentTransactions, setRecentTransactions] = useState<Transaction[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    async function fetchData() {
      try {
        const [summaryRes, spendingRes, cashflowRes, subscriptionsRes, merchantsRes, transactionsRes] = await Promise.all([
          fetch('/api/dashboard?type=summary'),
          fetch('/api/dashboard?type=spending-by-category&months=6'),
          fetch('/api/dashboard?type=cashflow&months=6'),
          fetch('/api/dashboard?type=subscriptions'),
          fetch('/api/dashboard?type=top-merchants&days=30'),
          fetch('/api/transactions?limit=50'),
        ]);

        const [summaryData, spendingData, cashflowData, subscriptionsData, merchantsData, transactionsData] = await Promise.all([
          summaryRes.json(),
          spendingRes.json(),
          cashflowRes.json(),
          subscriptionsRes.json(),
          merchantsRes.json(),
          transactionsRes.json(),
        ]);

        setSummary(summaryData);
        setSpending(spendingData);
        setCashflow(cashflowData);
        setSubscriptions(subscriptionsData.subscriptions || []);
        setTopMerchants(merchantsData.merchants || []);
        setRecentTransactions(transactionsData.transactions || []);
      } catch (error) {
        console.error('Failed to fetch dashboard data:', error);
      } finally {
        setIsLoading(false);
      }
    }

    fetchData();
  }, []);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600"></div>
      </div>
    );
  }

  // Calculate current month's spending by category for pie chart
  const currentMonthPieData = spending?.series
    .map((s) => ({
      name: s.name,
      value: s.data[s.data.length - 1] || 0,
      color: s.color,
    }))
    .filter((d) => d.value > 0)
    .sort((a, b) => b.value - a.value) || [];

  const totalCurrentSpending = currentMonthPieData.reduce((sum, d) => sum + d.value, 0);

  // Pie chart for current month spending
  const pieChartOption = {
    tooltip: {
      trigger: 'item',
      formatter: (params: any) => {
        return `<div class="font-semibold">${params.name}</div>
                <div>${formatCurrency(params.value)} (${params.percent.toFixed(1)}%)</div>`;
      },
    },
    legend: {
      type: 'scroll',
      orient: 'vertical',
      right: 10,
      top: 20,
      bottom: 20,
    },
    series: [
      {
        type: 'pie',
        radius: ['40%', '70%'],
        center: ['35%', '50%'],
        avoidLabelOverlap: true,
        itemStyle: {
          borderRadius: 8,
          borderColor: '#fff',
          borderWidth: 2,
        },
        label: {
          show: false,
        },
        emphasis: {
          label: {
            show: true,
            fontSize: 14,
            fontWeight: 'bold',
          },
        },
        data: currentMonthPieData.map((d) => ({
          value: d.value,
          name: d.name,
          itemStyle: { color: d.color },
        })),
      },
    ],
  };

  // Spending trend line chart
  const spendingTrendOption = spending ? {
    tooltip: {
      trigger: 'axis',
      formatter: (params: any) => {
        const total = params.reduce((sum: number, p: any) => sum + (p.value || 0), 0);
        return `<div class="font-semibold">${params[0]?.axisValue}</div>
                <div>Total: ${formatCurrency(total)}</div>`;
      },
    },
    grid: {
      left: '3%',
      right: '4%',
      bottom: '3%',
      top: '3%',
      containLabel: true,
    },
    xAxis: {
      type: 'category',
      boundaryGap: false,
      data: spending.months.map((m) => {
        const [year, month] = m.split('-');
        return new Date(parseInt(year), parseInt(month) - 1).toLocaleString('default', { 
          month: 'short'
        });
      }),
      axisLine: { show: false },
      axisTick: { show: false },
    },
    yAxis: {
      type: 'value',
      show: false,
    },
    series: [
      {
        type: 'line',
        smooth: true,
        data: spending.months.map((_, i) => 
          spending.series.reduce((sum, s) => sum + (s.data[i] || 0), 0)
        ),
        areaStyle: {
          color: {
            type: 'linear',
            x: 0, y: 0, x2: 0, y2: 1,
            colorStops: [
              { offset: 0, color: 'rgba(99, 102, 241, 0.4)' },
              { offset: 1, color: 'rgba(99, 102, 241, 0.05)' },
            ],
          },
        },
        lineStyle: { color: '#6366f1', width: 3 },
        itemStyle: { color: '#6366f1' },
        symbol: 'circle',
        symbolSize: 8,
      },
    ],
  } : null;

  // Stacked bar chart for spending by category
  const spendingChartOption = spending ? {
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      formatter: (params: any) => {
        let total = 0;
        let content = `<div class="font-semibold">${params[0]?.axisValue}</div>`;
        params.forEach((p: any) => {
          if (p.value > 0) {
            content += `<div class="flex justify-between gap-4">
              <span>${p.marker} ${p.seriesName}</span>
              <span class="font-medium">${formatCurrency(p.value)}</span>
            </div>`;
            total += p.value;
          }
        });
        content += `<div class="border-t mt-1 pt-1 font-semibold">Total: ${formatCurrency(total)}</div>`;
        return content;
      },
    },
    legend: {
      type: 'scroll',
      bottom: 0,
      data: spending.series.map((s) => s.name),
    },
    grid: {
      left: '3%',
      right: '4%',
      bottom: '15%',
      containLabel: true,
    },
    xAxis: {
      type: 'category',
      data: spending.months.map((m) => {
        const [year, month] = m.split('-');
        return new Date(parseInt(year), parseInt(month) - 1).toLocaleString('default', { 
          month: 'short', 
          year: '2-digit' 
        });
      }),
    },
    yAxis: {
      type: 'value',
      axisLabel: {
        formatter: (value: number) => formatCurrency(value).replace('.00', ''),
      },
    },
    series: spending.series.map((s) => ({
      name: s.name,
      type: 'bar',
      stack: 'total',
      emphasis: { focus: 'series' },
      data: s.data,
      itemStyle: { color: s.color },
    })),
  } : null;

  // Cashflow chart
  const cashflowChartOption = cashflow ? {
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'cross' },
    },
    legend: {
      data: ['Income', 'Expenses', 'Net'],
      bottom: 0,
    },
    grid: {
      left: '3%',
      right: '4%',
      bottom: '15%',
      containLabel: true,
    },
    xAxis: {
      type: 'category',
      data: cashflow.months.map((m) => {
        const [year, month] = m.split('-');
        return new Date(parseInt(year), parseInt(month) - 1).toLocaleString('default', { 
          month: 'short', 
          year: '2-digit' 
        });
      }),
    },
    yAxis: {
      type: 'value',
      axisLabel: {
        formatter: (value: number) => formatCurrency(value).replace('.00', ''),
      },
    },
    series: [
      {
        name: 'Income',
        type: 'bar',
        data: cashflow.income,
        itemStyle: { color: '#10b981' },
      },
      {
        name: 'Expenses',
        type: 'bar',
        data: cashflow.expenses,
        itemStyle: { color: '#ef4444' },
      },
      {
        name: 'Net',
        type: 'line',
        data: cashflow.net,
        itemStyle: { color: '#3b82f6' },
        lineStyle: { width: 3 },
        symbol: 'circle',
        symbolSize: 8,
      },
    ],
  } : null;

  // Daily spending for last 30 days
  const dailySpending = recentTransactions
    .filter((t) => t.direction === 'expense')
    .reduce((acc, t) => {
      const day = new Date(t.date).toISOString().slice(0, 10);
      acc[day] = (acc[day] || 0) + Math.abs(t.amount);
      return acc;
    }, {} as Record<string, number>);

  const avgDailySpend = Object.values(dailySpending).length > 0
    ? Object.values(dailySpending).reduce((a, b) => a + b, 0) / Object.values(dailySpending).length
    : 0;

  // Top categories progress bars
  const topCategories = currentMonthPieData.slice(0, 5);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>
        <div className="text-sm text-gray-500">
          {new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="card bg-gradient-to-br from-green-50 to-green-100 border-green-200">
          <div className="text-sm font-medium text-green-700">Income</div>
          <div className="mt-1 text-2xl font-bold text-green-700">
            {formatCurrency(summary?.thisMonth.income || 0)}
          </div>
          <div className="text-xs text-green-600 mt-1">This month</div>
        </div>
        <div className="card bg-gradient-to-br from-red-50 to-red-100 border-red-200">
          <div className="text-sm font-medium text-red-700">Expenses</div>
          <div className="mt-1 text-2xl font-bold text-red-700">
            {formatCurrency(summary?.thisMonth.expenses || 0)}
          </div>
          {summary && summary.expenseChange !== 0 && (
            <div className={`text-xs mt-1 ${summary.expenseChange > 0 ? 'text-red-600' : 'text-green-600'}`}>
              {summary.expenseChange > 0 ? '↑' : '↓'} {Math.abs(summary.expenseChange).toFixed(0)}% vs last month
            </div>
          )}
        </div>
        <div className={`card ${(summary?.thisMonth.net || 0) >= 0 
          ? 'bg-gradient-to-br from-blue-50 to-blue-100 border-blue-200' 
          : 'bg-gradient-to-br from-amber-50 to-amber-100 border-amber-200'}`}>
          <div className={`text-sm font-medium ${(summary?.thisMonth.net || 0) >= 0 ? 'text-blue-700' : 'text-amber-700'}`}>
            Net Savings
          </div>
          <div className={`mt-1 text-2xl font-bold ${(summary?.thisMonth.net || 0) >= 0 ? 'text-blue-700' : 'text-amber-700'}`}>
            {formatCurrency(summary?.thisMonth.net || 0)}
          </div>
          <div className={`text-xs mt-1 ${(summary?.thisMonth.net || 0) >= 0 ? 'text-blue-600' : 'text-amber-600'}`}>
            {(summary?.thisMonth.net || 0) >= 0 ? '🎉 Great job!' : 'Spending more than income'}
          </div>
        </div>
        <div className="card bg-gradient-to-br from-purple-50 to-purple-100 border-purple-200">
          <div className="text-sm font-medium text-purple-700">Transactions</div>
          <div className="mt-1 text-2xl font-bold text-purple-700">
            {summary?.thisMonth.transactionCount || 0}
          </div>
          <div className="text-xs text-purple-600 mt-1">
            {summary?.uncategorizedCount || 0} uncategorized
          </div>
        </div>
      </div>

      {/* Main Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Current Month Pie Chart */}
        <div className="card">
          <h2 className="text-lg font-semibold text-gray-900 mb-2">This Month&apos;s Spending</h2>
          <div className="text-sm text-gray-500 mb-4">
            Total: {formatCurrency(totalCurrentSpending)}
          </div>
          {currentMonthPieData.length > 0 ? (
            <div style={{ height: '280px' }}>
              <ReactECharts option={pieChartOption} style={{ height: '100%' }} />
            </div>
          ) : (
            <div className="h-64 flex items-center justify-center text-gray-500">
              No spending data for this month
            </div>
          )}
        </div>

        {/* Spending Trend */}
        <div className="card lg:col-span-2">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Spending Trend (6 Months)</h2>
          {spendingTrendOption ? (
            <div style={{ height: '280px' }}>
              <ReactECharts option={spendingTrendOption} style={{ height: '100%' }} />
            </div>
          ) : (
            <div className="h-64 flex items-center justify-center text-gray-500">
              No spending data yet
            </div>
          )}
        </div>
      </div>

      {/* Category Breakdown & Stats */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Top Categories Progress Bars */}
        <div className="card">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Top Categories This Month</h2>
          {topCategories.length > 0 ? (
            <div className="space-y-4">
              {topCategories.map((cat) => (
                <div key={cat.name}>
                  <div className="flex justify-between text-sm mb-1">
                    <span className="font-medium text-gray-700">{cat.name}</span>
                    <span className="text-gray-600">{formatCurrency(cat.value)}</span>
                  </div>
                  <div className="h-3 bg-gray-100 rounded-full overflow-hidden">
                    <div 
                      className="h-full rounded-full transition-all duration-500"
                      style={{ 
                        width: `${(cat.value / (topCategories[0]?.value || 1)) * 100}%`,
                        backgroundColor: cat.color,
                      }}
                    />
                  </div>
                  <div className="text-xs text-gray-500 mt-1">
                    {((cat.value / totalCurrentSpending) * 100).toFixed(1)}% of total
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center text-gray-500 py-8">
              No spending data for this month
            </div>
          )}
        </div>

        {/* Daily Average & Quick Stats */}
        <div className="card">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Spending Insights</h2>
          <div className="grid grid-cols-2 gap-4">
            <div className="p-4 bg-gray-50 rounded-lg">
              <div className="text-2xl font-bold text-gray-900">
                {formatCurrency(avgDailySpend)}
              </div>
              <div className="text-sm text-gray-500">Avg. daily spend</div>
            </div>
            <div className="p-4 bg-gray-50 rounded-lg">
              <div className="text-2xl font-bold text-gray-900">
                {Object.keys(dailySpending).length}
              </div>
              <div className="text-sm text-gray-500">Active spending days</div>
            </div>
            <div className="p-4 bg-gray-50 rounded-lg">
              <div className="text-2xl font-bold text-gray-900">
                {topMerchants.length}
              </div>
              <div className="text-sm text-gray-500">Unique merchants</div>
            </div>
            <div className="p-4 bg-gray-50 rounded-lg">
              <div className="text-2xl font-bold text-gray-900">
                {subscriptions.length}
              </div>
              <div className="text-sm text-gray-500">Subscriptions detected</div>
            </div>
          </div>
          
          {/* Monthly Comparison */}
          {summary && cashflow && cashflow.expenses.length >= 2 && (
            <div className="mt-4 pt-4 border-t">
              <h3 className="font-medium text-gray-700 mb-3">Month-over-Month</h3>
              <div className="flex items-center gap-4">
                <div className="flex-1">
                  <div className="text-sm text-gray-500">Last Month</div>
                  <div className="font-semibold">{formatCurrency(summary.lastMonth.expenses)}</div>
                </div>
                <div className="text-2xl">→</div>
                <div className="flex-1">
                  <div className="text-sm text-gray-500">This Month</div>
                  <div className="font-semibold">{formatCurrency(summary.thisMonth.expenses)}</div>
                </div>
                <div className={`px-3 py-1 rounded-full text-sm font-medium ${
                  summary.expenseChange <= 0 
                    ? 'bg-green-100 text-green-700' 
                    : 'bg-red-100 text-red-700'
                }`}>
                  {summary.expenseChange > 0 ? '+' : ''}{summary.expenseChange.toFixed(0)}%
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Detailed Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Spending by Category (Stacked Bar) */}
        <div className="card">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Category Breakdown Over Time</h2>
          {spendingChartOption ? (
            <div style={{ height: '300px' }}>
              <ReactECharts option={spendingChartOption} style={{ height: '100%' }} />
            </div>
          ) : (
            <div className="h-64 flex items-center justify-center text-gray-500">
              No spending data yet
            </div>
          )}
        </div>

        {/* Cashflow */}
        <div className="card">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Income vs Expenses</h2>
          {cashflowChartOption ? (
            <div style={{ height: '300px' }}>
              <ReactECharts option={cashflowChartOption} style={{ height: '100%' }} />
            </div>
          ) : (
            <div className="h-64 flex items-center justify-center text-gray-500">
              No transaction data yet
            </div>
          )}
        </div>
      </div>

      {/* Bottom Row - Lists */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Top Merchants */}
        <div className="card">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Top Merchants</h2>
          {topMerchants.length > 0 ? (
            <div className="space-y-3">
              {topMerchants.slice(0, 5).map((merchant, index) => (
                <div key={merchant.merchantId} className="flex items-center gap-3">
                  <span className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${
                    index === 0 ? 'bg-yellow-100 text-yellow-700' :
                    index === 1 ? 'bg-gray-100 text-gray-700' :
                    index === 2 ? 'bg-amber-100 text-amber-700' :
                    'bg-gray-50 text-gray-500'
                  }`}>
                    {index + 1}
                  </span>
                  <div className="flex-1 min-w-0">
                    <div className="font-medium text-gray-900 truncate">{merchant.merchantName}</div>
                    <div className="text-xs text-gray-500">{merchant.transactionCount} transactions</div>
                  </div>
                  <div className="font-semibold text-gray-900">
                    {formatCurrency(merchant.totalSpent)}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center text-gray-500 py-4">
              No merchant data yet
            </div>
          )}
        </div>

        {/* Subscriptions */}
        <div className="card">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Subscriptions</h2>
          {subscriptions.length > 0 ? (
            <>
              <div className="space-y-3">
                {subscriptions.slice(0, 5).map((sub) => (
                  <div key={sub.key} className="flex items-center justify-between">
                    <div>
                      <div className="font-medium text-gray-900">{sub.name}</div>
                      <div className="text-xs text-gray-500 capitalize">{sub.frequency}</div>
                    </div>
                    <div className="font-semibold text-gray-900">
                      {formatCurrency(sub.amount)}/mo
                    </div>
                  </div>
                ))}
              </div>
              <div className="mt-4 pt-4 border-t">
                <div className="flex justify-between">
                  <span className="text-sm text-gray-500">Est. Monthly Total</span>
                  <span className="font-bold text-gray-900">
                    {formatCurrency(subscriptions.reduce((sum, s) => sum + s.amount, 0))}
                  </span>
                </div>
              </div>
            </>
          ) : (
            <div className="text-center text-gray-500 py-4">
              <p>No subscriptions detected</p>
              <p className="text-xs mt-1">Need recurring charges to detect</p>
            </div>
          )}
        </div>

        {/* Recent Activity */}
        <div className="card">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Recent Activity</h2>
          {recentTransactions.length > 0 ? (
            <div className="space-y-3">
              {recentTransactions.slice(0, 5).map((t) => (
                <div key={t.id} className="flex items-center gap-3">
                  <div className={`w-2 h-2 rounded-full ${
                    t.direction === 'income' ? 'bg-green-500' : 'bg-red-500'
                  }`} />
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-medium text-gray-900 truncate">
                      {t.rawDescription.length > 30 
                        ? t.rawDescription.slice(0, 30) + '...' 
                        : t.rawDescription}
                    </div>
                    <div className="text-xs text-gray-500">
                      {new Date(t.date).toLocaleDateString()}
                    </div>
                  </div>
                  <div className={`font-medium ${
                    t.direction === 'income' ? 'text-green-600' : 'text-red-600'
                  }`}>
                    {t.direction === 'income' ? '+' : '-'}{formatCurrency(Math.abs(t.amount))}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center text-gray-500 py-4">
              No transactions yet
            </div>
          )}
          <Link href="/transactions" className="block mt-4 text-center text-primary-600 hover:underline text-sm">
            View all transactions →
          </Link>
        </div>
      </div>

      {/* Quick Actions */}
      <div className="card bg-gradient-to-r from-primary-50 to-primary-100 border-primary-200">
        <h2 className="text-lg font-semibold text-primary-900 mb-4">Quick Actions</h2>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <Link href="/import" className="btn bg-white text-primary-700 hover:bg-primary-50 text-center shadow-sm">
            📥 Import CSV
          </Link>
          <Link href="/transactions" className="btn bg-white text-primary-700 hover:bg-primary-50 text-center shadow-sm">
            📋 Transactions
          </Link>
          <Link href="/budgets" className="btn bg-white text-primary-700 hover:bg-primary-50 text-center shadow-sm">
            💰 Budgets
          </Link>
          <Link href="/rules" className="btn bg-white text-primary-700 hover:bg-primary-50 text-center shadow-sm">
            ⚙️ Rules
          </Link>
        </div>
      </div>
    </div>
  );
}
