'use client';

import { useState, useEffect, useCallback } from 'react';
import { formatCurrency, formatDate } from '@/lib/utils';

interface RecurringBill {
  id: string;
  name: string;
  amount: number;
  frequency: string;
  dueDay: number | null;
  categoryId: string | null;
  merchantId: string | null;
  isAutoPay: boolean;
  reminderDays: number;
  isActive: boolean;
  lastPaidAt: string | null;
  nextDueAt: string | null;
  notes: string | null;
  daysUntilDue: number | null;
  status: 'overdue' | 'due-soon' | 'upcoming' | 'paid';
}

interface Summary {
  total: number;
  monthlyTotal: number;
  overdue: number;
  dueSoon: number;
}

export default function BillsPage() {
  const [bills, setBills] = useState<RecurringBill[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingBill, setEditingBill] = useState<RecurringBill | null>(null);

  // Form state
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [frequency, setFrequency] = useState('monthly');
  const [dueDay, setDueDay] = useState('');
  const [isAutoPay, setIsAutoPay] = useState(false);
  const [reminderDays, setReminderDays] = useState('3');
  const [notes, setNotes] = useState('');

  const fetchBills = useCallback(async () => {
    try {
      const res = await fetch('/api/recurring-bills');
      const data = await res.json();
      setBills(data.bills || []);
      setSummary(data.summary || null);
    } catch (error) {
      console.error('Failed to fetch bills:', error);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchBills();
  }, [fetchBills]);

  const resetForm = () => {
    setName('');
    setAmount('');
    setFrequency('monthly');
    setDueDay('');
    setIsAutoPay(false);
    setReminderDays('3');
    setNotes('');
    setEditingBill(null);
    setShowForm(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    try {
      const method = editingBill ? 'PATCH' : 'POST';
      const body = editingBill
        ? {
            id: editingBill.id,
            name,
            amount: parseFloat(amount),
            frequency,
            dueDay: dueDay ? parseInt(dueDay) : null,
            isAutoPay,
            reminderDays: parseInt(reminderDays),
            notes: notes || null,
          }
        : {
            name,
            amount: parseFloat(amount),
            frequency,
            dueDay: dueDay ? parseInt(dueDay) : null,
            isAutoPay,
            reminderDays: parseInt(reminderDays),
            notes: notes || null,
          };

      const res = await fetch('/api/recurring-bills', {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      if (res.ok) {
        resetForm();
        fetchBills();
      } else {
        const data = await res.json();
        alert(data.error || 'Failed to save bill');
      }
    } catch (error) {
      console.error('Failed to save bill:', error);
    }
  };

  const handleEdit = (bill: RecurringBill) => {
    setEditingBill(bill);
    setName(bill.name);
    setAmount(bill.amount.toString());
    setFrequency(bill.frequency);
    setDueDay(bill.dueDay?.toString() || '');
    setIsAutoPay(bill.isAutoPay);
    setReminderDays(bill.reminderDays.toString());
    setNotes(bill.notes || '');
    setShowForm(true);
  };

  const handleMarkPaid = async (id: string) => {
    try {
      const res = await fetch('/api/recurring-bills', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, markPaid: true }),
      });

      if (res.ok) {
        fetchBills();
      }
    } catch (error) {
      console.error('Failed to mark bill as paid:', error);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Delete this recurring bill?')) return;

    try {
      const res = await fetch(`/api/recurring-bills?id=${id}`, { method: 'DELETE' });
      if (res.ok) {
        fetchBills();
      }
    } catch (error) {
      console.error('Failed to delete bill:', error);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'overdue':
        return <span className="badge badge-red">Overdue</span>;
      case 'due-soon':
        return <span className="badge badge-blue">Due Soon</span>;
      case 'upcoming':
        return <span className="badge badge-gray">Upcoming</span>;
      default:
        return <span className="badge badge-green">Paid</span>;
    }
  };

  const getFrequencyLabel = (freq: string) => {
    switch (freq) {
      case 'weekly': return 'Weekly';
      case 'bi-weekly': return 'Bi-weekly';
      case 'monthly': return 'Monthly';
      case 'quarterly': return 'Quarterly';
      case 'yearly': return 'Yearly';
      default: return freq;
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Recurring Bills</h1>
          <p className="text-sm text-gray-500 mt-1">
            Track your regular expenses and never miss a payment
          </p>
        </div>
        <button onClick={() => setShowForm(true)} className="btn btn-primary">
          Add Bill
        </button>
      </div>

      {/* Summary Cards */}
      {summary && (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div className="card">
            <div className="text-sm text-gray-500">Monthly Total</div>
            <div className="text-2xl font-bold text-gray-900">
              {formatCurrency(summary.monthlyTotal)}
            </div>
          </div>
          <div className="card">
            <div className="text-sm text-gray-500">Active Bills</div>
            <div className="text-2xl font-bold text-primary-600">{summary.total}</div>
          </div>
          <div className="card bg-red-50 border-red-200">
            <div className="text-sm text-red-600">Overdue</div>
            <div className="text-2xl font-bold text-red-600">{summary.overdue}</div>
          </div>
          <div className="card bg-blue-50 border-blue-200">
            <div className="text-sm text-blue-600">Due Soon</div>
            <div className="text-2xl font-bold text-blue-600">{summary.dueSoon}</div>
          </div>
        </div>
      )}

      {/* Add/Edit Form */}
      {showForm && (
        <div className="card">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">
            {editingBill ? 'Edit Bill' : 'Add New Bill'}
          </h2>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="label">Bill Name</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="input"
                  placeholder="e.g., Netflix"
                  required
                />
              </div>
              <div>
                <label className="label">Amount</label>
                <input
                  type="number"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="input"
                  placeholder="15.99"
                  step="0.01"
                  min="0"
                  required
                />
              </div>
              <div>
                <label className="label">Frequency</label>
                <select
                  value={frequency}
                  onChange={(e) => setFrequency(e.target.value)}
                  className="input"
                >
                  <option value="weekly">Weekly</option>
                  <option value="bi-weekly">Bi-weekly</option>
                  <option value="monthly">Monthly</option>
                  <option value="quarterly">Quarterly</option>
                  <option value="yearly">Yearly</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="label">
                  {frequency === 'weekly' ? 'Day of Week (1=Mon, 7=Sun)' : 'Day of Month'}
                </label>
                <input
                  type="number"
                  value={dueDay}
                  onChange={(e) => setDueDay(e.target.value)}
                  className="input"
                  placeholder={frequency === 'weekly' ? '1-7' : '1-31'}
                  min="1"
                  max={frequency === 'weekly' ? '7' : '31'}
                />
              </div>
              <div>
                <label className="label">Remind Me (days before)</label>
                <input
                  type="number"
                  value={reminderDays}
                  onChange={(e) => setReminderDays(e.target.value)}
                  className="input"
                  min="0"
                  max="30"
                />
              </div>
              <div className="flex items-end">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={isAutoPay}
                    onChange={(e) => setIsAutoPay(e.target.checked)}
                    className="rounded border-gray-300"
                  />
                  <span className="text-sm text-gray-700">Auto-pay enabled</span>
                </label>
              </div>
            </div>

            <div>
              <label className="label">Notes (Optional)</label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="input"
                placeholder="Any additional notes..."
              />
            </div>

            <div className="flex gap-2">
              <button type="submit" className="btn btn-primary">
                {editingBill ? 'Update Bill' : 'Add Bill'}
              </button>
              <button type="button" onClick={resetForm} className="btn btn-secondary">
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Bills List */}
      {isLoading ? (
        <div className="flex items-center justify-center h-64">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600"></div>
        </div>
      ) : bills.length === 0 ? (
        <div className="card text-center py-12">
          <div className="text-4xl mb-4">📋</div>
          <h3 className="text-lg font-medium text-gray-900">No recurring bills</h3>
          <p className="text-gray-500 mt-1">Add your first bill to start tracking</p>
        </div>
      ) : (
        <div className="card p-0">
          <div className="table-container">
            <table className="table">
              <thead>
                <tr>
                  <th>Bill</th>
                  <th>Amount</th>
                  <th>Frequency</th>
                  <th>Next Due</th>
                  <th>Status</th>
                  <th></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {bills.map((bill) => (
                  <tr key={bill.id} className={bill.status === 'overdue' ? 'bg-red-50' : ''}>
                    <td>
                      <div className="font-medium text-gray-900">{bill.name}</div>
                      {bill.isAutoPay && (
                        <span className="text-xs text-green-600">Auto-pay</span>
                      )}
                    </td>
                    <td className="font-medium">{formatCurrency(bill.amount)}</td>
                    <td>{getFrequencyLabel(bill.frequency)}</td>
                    <td>
                      {bill.nextDueAt ? (
                        <div>
                          <div>{formatDate(bill.nextDueAt)}</div>
                          {bill.daysUntilDue !== null && (
                            <div className={`text-xs ${
                              bill.daysUntilDue < 0 ? 'text-red-600' :
                              bill.daysUntilDue <= bill.reminderDays ? 'text-blue-600' : 
                              'text-gray-500'
                            }`}>
                              {bill.daysUntilDue < 0 
                                ? `${Math.abs(bill.daysUntilDue)} days overdue`
                                : bill.daysUntilDue === 0
                                ? 'Due today'
                                : `in ${bill.daysUntilDue} days`
                              }
                            </div>
                          )}
                        </div>
                      ) : (
                        <span className="text-gray-400">—</span>
                      )}
                    </td>
                    <td>{getStatusBadge(bill.status)}</td>
                    <td>
                      <div className="flex items-center gap-2">
                        {bill.status !== 'paid' && (
                          <button
                            onClick={() => handleMarkPaid(bill.id)}
                            className="text-green-600 hover:text-green-800 text-sm"
                            title="Mark as paid"
                          >
                            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} 
                                    d="M5 13l4 4L19 7" />
                            </svg>
                          </button>
                        )}
                        <button
                          onClick={() => handleEdit(bill)}
                          className="text-gray-400 hover:text-gray-600"
                        >
                          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} 
                                  d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                          </svg>
                        </button>
                        <button
                          onClick={() => handleDelete(bill.id)}
                          className="text-gray-400 hover:text-red-600"
                        >
                          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} 
                                  d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                          </svg>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tips */}
      <div className="card bg-blue-50 border-blue-200">
        <h3 className="font-medium text-blue-900 mb-2">💡 Tips</h3>
        <ul className="text-sm text-blue-800 space-y-1">
          <li>• Mark bills as paid to update the next due date automatically</li>
          <li>• Set reminder days to get notified before bills are due</li>
          <li>• Use auto-pay indicators to know which bills are automatic</li>
          <li>• Monthly total helps you understand your fixed expenses</li>
        </ul>
      </div>
    </div>
  );
}
