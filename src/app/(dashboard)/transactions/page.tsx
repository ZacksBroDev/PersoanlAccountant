'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { formatCurrency, formatDate } from '@/lib/utils';

interface Transaction {
  id: string;
  date: string;
  amount: number;
  direction: string;
  rawDescription: string;
  normalizedDescription: string;
  merchant: { id: string; name: string } | null;
  category: { id: string; name: string; color: string } | null;
}

interface Category {
  id: string;
  name: string;
  color: string;
}

interface Merchant {
  id: string;
  name: string;
}

interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export default function TransactionsPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [merchants, setMerchants] = useState<Merchant[]>([]);
  const [pagination, setPagination] = useState<Pagination | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [editingId, setEditingId] = useState<string | null>(null);
  
  // Filters
  const [search, setSearch] = useState(searchParams.get('search') || '');
  const [direction, setDirection] = useState(searchParams.get('direction') || '');
  const [categoryId, setCategoryId] = useState(searchParams.get('categoryId') || '');
  const [uncategorized, setUncategorized] = useState(searchParams.get('uncategorized') === 'true');
  const [page, setPage] = useState(parseInt(searchParams.get('page') || '1', 10));

  const fetchTransactions = useCallback(async () => {
    setIsLoading(true);
    
    const params = new URLSearchParams();
    params.set('page', page.toString());
    params.set('limit', '50');
    if (search) params.set('search', search);
    if (direction) params.set('direction', direction);
    if (categoryId) params.set('categoryId', categoryId);
    if (uncategorized) params.set('uncategorized', 'true');

    try {
      const res = await fetch(`/api/transactions?${params.toString()}`);
      const data = await res.json();
      setTransactions(data.transactions || []);
      setPagination(data.pagination);
    } catch (error) {
      console.error('Failed to fetch transactions:', error);
    } finally {
      setIsLoading(false);
    }
  }, [page, search, direction, categoryId, uncategorized]);

  const fetchOptions = useCallback(async () => {
    try {
      const [catRes, merchRes] = await Promise.all([
        fetch('/api/categories'),
        fetch('/api/merchants'),
      ]);
      const [catData, merchData] = await Promise.all([
        catRes.json(),
        merchRes.json(),
      ]);
      setCategories(catData.categories || []);
      setMerchants(merchData.merchants || []);
    } catch (error) {
      console.error('Failed to fetch options:', error);
    }
  }, []);

  useEffect(() => {
    fetchTransactions();
    fetchOptions();
  }, [fetchTransactions, fetchOptions]);

  const handleUpdateTransaction = async (id: string, updates: Partial<Transaction>) => {
    try {
      const res = await fetch('/api/transactions', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, ...updates }),
      });

      if (res.ok) {
        const data = await res.json();
        setTransactions((prev) =>
          prev.map((t) => (t.id === id ? data.transaction : t))
        );
        setEditingId(null);
      }
    } catch (error) {
      console.error('Failed to update transaction:', error);
    }
  };

  const handleAssignMerchant = async (transactionId: string, merchantId: string, rawDescription: string) => {
    // Create alias and update transaction
    try {
      await fetch('/api/merchants/aliases', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          merchantId,
          rawDescription,
          applyToExisting: true,
        }),
      });

      // Refresh transactions
      fetchTransactions();
    } catch (error) {
      console.error('Failed to assign merchant:', error);
    }
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    fetchTransactions();
  };

  const clearFilters = () => {
    setSearch('');
    setDirection('');
    setCategoryId('');
    setUncategorized(false);
    setPage(1);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900">Transactions</h1>
        <div className="text-sm text-gray-500">
          {pagination?.total || 0} total transactions
        </div>
      </div>

      {/* Filters */}
      <div className="card">
        <form onSubmit={handleSearch} className="flex flex-wrap gap-4">
          <div className="flex-1 min-w-[200px]">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search transactions..."
              className="input"
            />
          </div>
          <select
            value={direction}
            onChange={(e) => {
              setDirection(e.target.value);
              setPage(1);
            }}
            className="input w-auto"
          >
            <option value="">All Types</option>
            <option value="expense">Expenses</option>
            <option value="income">Income</option>
          </select>
          <select
            value={categoryId}
            onChange={(e) => {
              setCategoryId(e.target.value);
              setPage(1);
            }}
            className="input w-auto"
          >
            <option value="">All Categories</option>
            {categories.map((cat) => (
              <option key={cat.id} value={cat.id}>{cat.name}</option>
            ))}
          </select>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={uncategorized}
              onChange={(e) => {
                setUncategorized(e.target.checked);
                setCategoryId('');
                setPage(1);
              }}
              className="rounded border-gray-300"
            />
            <span className="text-sm text-gray-700">Uncategorized only</span>
          </label>
          <button type="submit" className="btn btn-primary">Search</button>
          <button type="button" onClick={clearFilters} className="btn btn-secondary">Clear</button>
        </form>
      </div>

      {/* Transactions Table */}
      <div className="card p-0">
        {isLoading ? (
          <div className="flex items-center justify-center h-64">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600"></div>
          </div>
        ) : transactions.length === 0 ? (
          <div className="text-center py-12 text-gray-500">
            <p>No transactions found.</p>
            <p className="text-sm mt-1">Import a CSV file to get started.</p>
          </div>
        ) : (
          <div className="table-container">
            <table className="table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Description</th>
                  <th>Merchant</th>
                  <th>Category</th>
                  <th className="text-right">Amount</th>
                  <th></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {transactions.map((txn) => (
                  <tr key={txn.id}>
                    <td className="whitespace-nowrap">
                      {formatDate(txn.date)}
                    </td>
                    <td className="max-w-xs truncate" title={txn.rawDescription}>
                      {txn.rawDescription}
                    </td>
                    <td>
                      {editingId === txn.id ? (
                        <select
                          value={txn.merchant?.id || ''}
                          onChange={(e) => {
                            if (e.target.value) {
                              handleAssignMerchant(txn.id, e.target.value, txn.rawDescription);
                            }
                          }}
                          className="input py-1 text-sm"
                          autoFocus
                          onBlur={() => setEditingId(null)}
                        >
                          <option value="">Select merchant...</option>
                          {merchants.map((m) => (
                            <option key={m.id} value={m.id}>{m.name}</option>
                          ))}
                        </select>
                      ) : (
                        <button
                          onClick={() => setEditingId(txn.id)}
                          className={`text-sm ${txn.merchant ? 'text-gray-900' : 'text-gray-400 italic'}`}
                        >
                          {txn.merchant?.name || 'Click to assign'}
                        </button>
                      )}
                    </td>
                    <td>
                      <select
                        value={txn.category?.id || ''}
                        onChange={(e) => handleUpdateTransaction(txn.id, { categoryId: e.target.value || null } as any)}
                        className="text-sm border-0 bg-transparent focus:ring-0 cursor-pointer"
                      >
                        <option value="">Uncategorized</option>
                        {categories.map((cat) => (
                          <option key={cat.id} value={cat.id}>{cat.name}</option>
                        ))}
                      </select>
                    </td>
                    <td className={`text-right font-medium ${txn.direction === 'income' ? 'text-green-600' : 'text-red-600'}`}>
                      {txn.direction === 'income' ? '+' : '-'}{formatCurrency(Math.abs(txn.amount))}
                    </td>
                    <td>
                      <button
                        onClick={() => setEditingId(editingId === txn.id ? null : txn.id)}
                        className="text-gray-400 hover:text-gray-600"
                      >
                        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} 
                                d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                        </svg>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {pagination && pagination.totalPages > 1 && (
          <div className="flex items-center justify-between px-4 py-3 border-t border-gray-200">
            <div className="text-sm text-gray-500">
              Showing {(page - 1) * pagination.limit + 1} to {Math.min(page * pagination.limit, pagination.total)} of {pagination.total}
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page === 1}
                className="btn btn-secondary text-sm py-1"
              >
                Previous
              </button>
              <button
                onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
                disabled={page === pagination.totalPages}
                className="btn btn-secondary text-sm py-1"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
