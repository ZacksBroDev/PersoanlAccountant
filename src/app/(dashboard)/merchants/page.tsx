'use client';

import { useState, useEffect, useCallback } from 'react';
import { formatCurrency } from '@/lib/utils';

interface Merchant {
  id: string;
  name: string;
  normalizedName: string;
  isSubscription: boolean;
  defaultCategory: { id: string; name: string; color: string } | null;
  _count: { transactions: number; aliases: number };
}

interface Category {
  id: string;
  name: string;
}

interface Alias {
  id: string;
  rawDescription: string;
  normalizedDescription: string;
  merchant: { id: string; name: string };
}

export default function MerchantsPage() {
  const [merchants, setMerchants] = useState<Merchant[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [aliases, setAliases] = useState<Alias[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingMerchant, setEditingMerchant] = useState<Merchant | null>(null);
  const [selectedMerchant, setSelectedMerchant] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  
  // Form state
  const [name, setName] = useState('');
  const [defaultCategoryId, setDefaultCategoryId] = useState('');
  const [isSubscription, setIsSubscription] = useState(false);

  const fetchMerchants = useCallback(async () => {
    try {
      const params = search ? `?search=${encodeURIComponent(search)}` : '';
      const res = await fetch(`/api/merchants${params}`);
      const data = await res.json();
      setMerchants(data.merchants || []);
    } catch (error) {
      console.error('Failed to fetch merchants:', error);
    } finally {
      setIsLoading(false);
    }
  }, [search]);

  const fetchCategories = async () => {
    try {
      const res = await fetch('/api/categories');
      const data = await res.json();
      setCategories(data.categories || []);
    } catch (error) {
      console.error('Failed to fetch categories:', error);
    }
  };

  const fetchAliases = async (merchantId: string) => {
    try {
      const res = await fetch(`/api/merchants/aliases?merchantId=${merchantId}`);
      const data = await res.json();
      setAliases(data.aliases || []);
    } catch (error) {
      console.error('Failed to fetch aliases:', error);
    }
  };

  useEffect(() => {
    fetchMerchants();
    fetchCategories();
  }, [fetchMerchants]);

  useEffect(() => {
    if (selectedMerchant) {
      fetchAliases(selectedMerchant);
    }
  }, [selectedMerchant]);

  const resetForm = () => {
    setName('');
    setDefaultCategoryId('');
    setIsSubscription(false);
    setEditingMerchant(null);
    setShowForm(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    try {
      const method = editingMerchant ? 'PATCH' : 'POST';
      const body = editingMerchant
        ? { id: editingMerchant.id, name, defaultCategoryId: defaultCategoryId || null, isSubscription }
        : { name, defaultCategoryId: defaultCategoryId || null, isSubscription };

      const res = await fetch('/api/merchants', {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      if (res.ok) {
        resetForm();
        fetchMerchants();
      } else {
        const data = await res.json();
        alert(data.error || 'Failed to save merchant');
      }
    } catch (error) {
      console.error('Failed to save merchant:', error);
    }
  };

  const handleEdit = (merchant: Merchant) => {
    setEditingMerchant(merchant);
    setName(merchant.name);
    setDefaultCategoryId(merchant.defaultCategory?.id || '');
    setIsSubscription(merchant.isSubscription);
    setShowForm(true);
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Are you sure you want to delete this merchant? Associated transactions will be unlinked.')) return;

    try {
      const res = await fetch(`/api/merchants?id=${id}`, { method: 'DELETE' });
      if (res.ok) {
        fetchMerchants();
        if (selectedMerchant === id) {
          setSelectedMerchant(null);
        }
      } else {
        const data = await res.json();
        alert(data.error || 'Failed to delete merchant');
      }
    } catch (error) {
      console.error('Failed to delete merchant:', error);
    }
  };

  const handleDeleteAlias = async (id: string) => {
    if (!confirm('Delete this alias?')) return;

    try {
      const res = await fetch(`/api/merchants/aliases?id=${id}`, { method: 'DELETE' });
      if (res.ok && selectedMerchant) {
        fetchAliases(selectedMerchant);
      }
    } catch (error) {
      console.error('Failed to delete alias:', error);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900">Merchants</h1>
        <button
          onClick={() => setShowForm(true)}
          className="btn btn-primary"
        >
          Add Merchant
        </button>
      </div>

      {/* Search */}
      <div className="card">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search merchants..."
          className="input"
        />
      </div>

      {/* Add/Edit Form */}
      {showForm && (
        <div className="card">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">
            {editingMerchant ? 'Edit Merchant' : 'New Merchant'}
          </h2>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="label">Name</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="input"
                  required
                />
              </div>
              <div>
                <label className="label">Default Category</label>
                <select
                  value={defaultCategoryId}
                  onChange={(e) => setDefaultCategoryId(e.target.value)}
                  className="input"
                >
                  <option value="">None</option>
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>{cat.name}</option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={isSubscription}
                  onChange={(e) => setIsSubscription(e.target.checked)}
                  className="rounded border-gray-300"
                />
                <span className="text-sm text-gray-700">This is a subscription service</span>
              </label>
            </div>

            <div className="flex gap-2">
              <button type="submit" className="btn btn-primary">
                {editingMerchant ? 'Update' : 'Create'}
              </button>
              <button type="button" onClick={resetForm} className="btn btn-secondary">
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Merchants Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Merchants List */}
        <div className="card">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">All Merchants</h2>
          {isLoading ? (
            <div className="flex items-center justify-center h-32">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600"></div>
            </div>
          ) : merchants.length === 0 ? (
            <div className="text-center py-8 text-gray-500">
              <p>No merchants yet.</p>
              <p className="text-sm mt-1">Merchants are created when you assign descriptions to them.</p>
            </div>
          ) : (
            <div className="space-y-2 max-h-[600px] overflow-y-auto">
              {merchants.map((merchant) => (
                <div
                  key={merchant.id}
                  onClick={() => setSelectedMerchant(merchant.id)}
                  className={`flex items-center justify-between p-3 rounded-lg cursor-pointer transition-colors
                             ${selectedMerchant === merchant.id 
                               ? 'bg-primary-50 border border-primary-200' 
                               : 'bg-gray-50 hover:bg-gray-100'}`}
                >
                  <div>
                    <div className="font-medium text-gray-900 flex items-center gap-2">
                      {merchant.name}
                      {merchant.isSubscription && (
                        <span className="badge badge-blue text-xs">Subscription</span>
                      )}
                    </div>
                    <div className="text-sm text-gray-500">
                      {merchant._count.transactions} transactions • {merchant._count.aliases} aliases
                    </div>
                    {merchant.defaultCategory && (
                      <div className="flex items-center gap-1 mt-1">
                        <div
                          className="w-2 h-2 rounded-full"
                          style={{ backgroundColor: merchant.defaultCategory.color }}
                        />
                        <span className="text-xs text-gray-500">{merchant.defaultCategory.name}</span>
                      </div>
                    )}
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={(e) => { e.stopPropagation(); handleEdit(merchant); }}
                      className="text-gray-400 hover:text-gray-600"
                    >
                      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} 
                              d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                      </svg>
                    </button>
                    <button
                      onClick={(e) => { e.stopPropagation(); handleDelete(merchant.id); }}
                      className="text-gray-400 hover:text-red-600"
                    >
                      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} 
                              d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                      </svg>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Aliases Panel */}
        <div className="card">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">
            {selectedMerchant 
              ? `Aliases for ${merchants.find((m) => m.id === selectedMerchant)?.name}`
              : 'Select a merchant to view aliases'}
          </h2>
          {selectedMerchant ? (
            aliases.length === 0 ? (
              <div className="text-center py-8 text-gray-500">
                <p>No aliases yet.</p>
                <p className="text-sm mt-1">
                  Aliases are created when you assign transaction descriptions to this merchant.
                </p>
              </div>
            ) : (
              <div className="space-y-2 max-h-[600px] overflow-y-auto">
                {aliases.map((alias) => (
                  <div
                    key={alias.id}
                    className="flex items-center justify-between p-3 bg-gray-50 rounded-lg"
                  >
                    <div className="truncate flex-1 mr-4">
                      <div className="text-sm font-medium text-gray-900 truncate">
                        {alias.rawDescription}
                      </div>
                      <div className="text-xs text-gray-500 truncate">
                        → {alias.normalizedDescription}
                      </div>
                    </div>
                    <button
                      onClick={() => handleDeleteAlias(alias.id)}
                      className="text-gray-400 hover:text-red-600 flex-shrink-0"
                    >
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} 
                              d="M6 18L18 6M6 6l12 12" />
                      </svg>
                    </button>
                  </div>
                ))}
              </div>
            )
          ) : (
            <div className="text-center py-8 text-gray-400">
              <svg className="w-12 h-12 mx-auto mb-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} 
                      d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
              </svg>
              <p>Click on a merchant to view its aliases</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
