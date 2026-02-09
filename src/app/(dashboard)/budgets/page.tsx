'use client';

import { useState, useEffect, useCallback } from 'react';
import dynamic from 'next/dynamic';
import { formatCurrency, getMonthKey } from '@/lib/utils';

const ReactECharts = dynamic(() => import('echarts-for-react'), { ssr: false });

interface Category {
  id: string;
  name: string;
  color: string;
  isIncome: boolean;
}

interface Budget {
  id: string;
  categoryId: string;
  month: string;
  plannedAmount: number;
  category: Category;
}

interface BudgetComparison {
  budgetId: string;
  categoryId: string;
  categoryName: string;
  categoryColor: string;
  plannedAmount: number;
  actualAmount: number;
  remaining: number;
  percentUsed: number;
  isOverBudget: boolean;
}

interface ComparisonData {
  month: string;
  budgets: BudgetComparison[];
  uncategorizedAmount: number;
  totals: {
    income: number;
    expenses: number;
    net: number;
    totalBudgeted: number;
    totalActual: number;
  };
}

export default function BudgetsPage() {
  const [selectedMonth, setSelectedMonth] = useState(getMonthKey(new Date()));
  const [categories, setCategories] = useState<Category[]>([]);
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [comparison, setComparison] = useState<ComparisonData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  
  // Form state
  const [editingBudget, setEditingBudget] = useState<Budget | null>(null);
  const [categoryId, setCategoryId] = useState('');
  const [plannedAmount, setPlannedAmount] = useState('');

  const fetchData = useCallback(async () => {
    setIsLoading(true);
    try {
      const [catRes, compRes] = await Promise.all([
        fetch('/api/categories'),
        fetch(`/api/budgets/comparison?month=${selectedMonth}`),
      ]);

      const [catData, compData] = await Promise.all([
        catRes.json(),
        compRes.json(),
      ]);

      setCategories(catData.categories?.filter((c: Category) => !c.isIncome) || []);
      setComparison(compData);
    } catch (error) {
      console.error('Failed to fetch data:', error);
    } finally {
      setIsLoading(false);
    }
  }, [selectedMonth]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const resetForm = () => {
    setCategoryId('');
    setPlannedAmount('');
    setEditingBudget(null);
    setShowForm(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    try {
      const res = await fetch('/api/budgets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          categoryId: editingBudget?.categoryId || categoryId,
          month: selectedMonth,
          plannedAmount: parseFloat(plannedAmount),
        }),
      });

      if (res.ok) {
        resetForm();
        fetchData();
      } else {
        const data = await res.json();
        alert(data.error || 'Failed to save budget');
      }
    } catch (error) {
      console.error('Failed to save budget:', error);
    }
  };

  const handleEdit = (budget: BudgetComparison) => {
    setEditingBudget({
      id: budget.budgetId,
      categoryId: budget.categoryId,
      month: selectedMonth,
      plannedAmount: budget.plannedAmount,
      category: { id: budget.categoryId, name: budget.categoryName, color: budget.categoryColor, isIncome: false },
    });
    setPlannedAmount(budget.plannedAmount.toString());
    setShowForm(true);
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Delete this budget?')) return;

    try {
      const res = await fetch(`/api/budgets?id=${id}`, { method: 'DELETE' });
      if (res.ok) {
        fetchData();
      }
    } catch (error) {
      console.error('Failed to delete budget:', error);
    }
  };

  // Generate month options (current + 11 months back + 6 months forward)
  const monthOptions = [];
  const now = new Date();
  for (let i = -11; i <= 6; i++) {
    const date = new Date(now.getFullYear(), now.getMonth() + i, 1);
    monthOptions.push({
      value: getMonthKey(date),
      label: date.toLocaleDateString('default', { month: 'long', year: 'numeric' }),
    });
  }

  // Categories not yet budgeted
  const budgetedCategoryIds = comparison?.budgets.map((b) => b.categoryId) || [];
  const unbudgetedCategories = categories.filter((c) => !budgetedCategoryIds.includes(c.id));

  // Chart option
  const chartOption = comparison ? {
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      formatter: (params: any) => {
        const budget = params[0];
        const actual = params[1];
        return `
          <div class="font-semibold">${budget.name}</div>
          <div>Budgeted: ${formatCurrency(budget.value)}</div>
          <div>Spent: ${formatCurrency(actual.value)}</div>
          <div>Remaining: ${formatCurrency(budget.value - actual.value)}</div>
        `;
      },
    },
    legend: {
      data: ['Budgeted', 'Spent'],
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
      data: comparison.budgets.map((b) => b.categoryName),
      axisLabel: {
        rotate: 45,
        interval: 0,
      },
    },
    yAxis: {
      type: 'value',
      axisLabel: {
        formatter: (value: number) => formatCurrency(value).replace('.00', ''),
      },
    },
    series: [
      {
        name: 'Budgeted',
        type: 'bar',
        data: comparison.budgets.map((b) => b.plannedAmount),
        itemStyle: { color: '#94a3b8' },
      },
      {
        name: 'Spent',
        type: 'bar',
        data: comparison.budgets.map((b) => ({
          value: b.actualAmount,
          itemStyle: { color: b.isOverBudget ? '#ef4444' : '#22c55e' },
        })),
      },
    ],
  } : null;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <h1 className="text-2xl font-bold text-gray-900">Budgets</h1>
        <div className="flex items-center gap-4">
          <select
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="input w-auto"
          >
            {monthOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
          </select>
          <button
            onClick={() => setShowForm(true)}
            className="btn btn-primary"
            disabled={unbudgetedCategories.length === 0}
          >
            Add Budget
          </button>
        </div>
      </div>

      {/* Summary Cards */}
      {comparison && (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div className="card">
            <div className="text-sm font-medium text-gray-500">Total Budgeted</div>
            <div className="mt-1 text-2xl font-bold text-gray-900">
              {formatCurrency(comparison.totals.totalBudgeted)}
            </div>
          </div>
          <div className="card">
            <div className="text-sm font-medium text-gray-500">Total Spent</div>
            <div className={`mt-1 text-2xl font-bold ${
              comparison.totals.totalActual > comparison.totals.totalBudgeted
                ? 'text-red-600'
                : 'text-green-600'
            }`}>
              {formatCurrency(comparison.totals.totalActual)}
            </div>
          </div>
          <div className="card">
            <div className="text-sm font-medium text-gray-500">Remaining</div>
            <div className={`mt-1 text-2xl font-bold ${
              comparison.totals.totalBudgeted - comparison.totals.totalActual < 0
                ? 'text-red-600'
                : 'text-green-600'
            }`}>
              {formatCurrency(comparison.totals.totalBudgeted - comparison.totals.totalActual)}
            </div>
          </div>
          <div className="card">
            <div className="text-sm font-medium text-gray-500">Uncategorized Spending</div>
            <div className="mt-1 text-2xl font-bold text-amber-600">
              {formatCurrency(comparison.uncategorizedAmount)}
            </div>
          </div>
        </div>
      )}

      {/* Add/Edit Form */}
      {showForm && (
        <div className="card">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">
            {editingBudget ? `Edit Budget: ${editingBudget.category.name}` : 'Add Budget'}
          </h2>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {!editingBudget && (
                <div>
                  <label className="label">Category</label>
                  <select
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                    className="input"
                    required
                  >
                    <option value="">Select category...</option>
                    {unbudgetedCategories.map((cat) => (
                      <option key={cat.id} value={cat.id}>{cat.name}</option>
                    ))}
                  </select>
                </div>
              )}
              <div>
                <label className="label">Budget Amount</label>
                <input
                  type="number"
                  value={plannedAmount}
                  onChange={(e) => setPlannedAmount(e.target.value)}
                  className="input"
                  placeholder="0.00"
                  min="0"
                  step="0.01"
                  required
                />
              </div>
            </div>

            <div className="flex gap-2">
              <button type="submit" className="btn btn-primary">
                {editingBudget ? 'Update' : 'Create'}
              </button>
              <button type="button" onClick={resetForm} className="btn btn-secondary">
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Chart */}
      {comparison && comparison.budgets.length > 0 && (
        <div className="card">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Budget vs Actual</h2>
          <div className="chart-container">
            <ReactECharts option={chartOption!} style={{ height: '100%' }} />
          </div>
        </div>
      )}

      {/* Budget List */}
      <div className="card">
        <h2 className="text-lg font-semibold text-gray-900 mb-4">Budget Details</h2>
        {isLoading ? (
          <div className="flex items-center justify-center h-32">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600"></div>
          </div>
        ) : !comparison || comparison.budgets.length === 0 ? (
          <div className="text-center py-8 text-gray-500">
            <p>No budgets set for this month.</p>
            <p className="text-sm mt-1">Add budgets to track your spending by category.</p>
          </div>
        ) : (
          <div className="space-y-4">
            {comparison.budgets.map((budget) => (
              <div key={budget.budgetId} className="border border-gray-200 rounded-lg p-4">
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <div
                      className="w-3 h-3 rounded-full"
                      style={{ backgroundColor: budget.categoryColor }}
                    />
                    <span className="font-medium text-gray-900">{budget.categoryName}</span>
                  </div>
                  <div className="flex items-center gap-4">
                    <div className="text-right">
                      <div className={`font-semibold ${budget.isOverBudget ? 'text-red-600' : 'text-gray-900'}`}>
                        {formatCurrency(budget.actualAmount)} / {formatCurrency(budget.plannedAmount)}
                      </div>
                      <div className={`text-sm ${budget.remaining >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                        {budget.remaining >= 0 
                          ? `${formatCurrency(budget.remaining)} remaining`
                          : `${formatCurrency(Math.abs(budget.remaining))} over budget`}
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <button
                        onClick={() => handleEdit(budget)}
                        className="text-gray-400 hover:text-gray-600"
                      >
                        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} 
                                d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                        </svg>
                      </button>
                      <button
                        onClick={() => handleDelete(budget.budgetId)}
                        className="text-gray-400 hover:text-red-600"
                      >
                        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} 
                                d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                        </svg>
                      </button>
                    </div>
                  </div>
                </div>
                
                {/* Progress bar */}
                <div className="w-full bg-gray-200 rounded-full h-3">
                  <div
                    className={`h-3 rounded-full transition-all ${
                      budget.isOverBudget ? 'bg-red-500' : budget.percentUsed > 80 ? 'bg-amber-500' : 'bg-green-500'
                    }`}
                    style={{ width: `${Math.min(100, budget.percentUsed)}%` }}
                  />
                </div>
                <div className="mt-1 text-sm text-gray-500 text-right">
                  {budget.percentUsed}% used
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
