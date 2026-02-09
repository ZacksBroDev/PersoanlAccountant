'use client';

import { useState, useEffect, useCallback } from 'react';
import type { RuleCondition, RuleAction } from '@/lib/validations';

interface Rule {
  id: string;
  name: string;
  priority: number;
  enabled: boolean;
  conditionsJson: RuleCondition[];
  actionsJson: RuleAction[];
  _count: { ruleRuns: number };
}

interface Category {
  id: string;
  name: string;
}

interface Merchant {
  id: string;
  name: string;
}

export default function RulesPage() {
  const [rules, setRules] = useState<Rule[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [merchants, setMerchants] = useState<Merchant[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRunning, setIsRunning] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editingRule, setEditingRule] = useState<Rule | null>(null);
  
  // Form state
  const [name, setName] = useState('');
  const [priority, setPriority] = useState(0);
  const [enabled, setEnabled] = useState(true);
  const [conditions, setConditions] = useState<RuleCondition[]>([]);
  const [actions, setActions] = useState<RuleAction[]>([]);

  const fetchData = useCallback(async () => {
    try {
      const [rulesRes, catRes, merchRes] = await Promise.all([
        fetch('/api/rules'),
        fetch('/api/categories'),
        fetch('/api/merchants'),
      ]);

      const [rulesData, catData, merchData] = await Promise.all([
        rulesRes.json(),
        catRes.json(),
        merchRes.json(),
      ]);

      setRules(rulesData.rules || []);
      setCategories(catData.categories || []);
      setMerchants(merchData.merchants || []);
    } catch (error) {
      console.error('Failed to fetch data:', error);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const resetForm = () => {
    setName('');
    setPriority(0);
    setEnabled(true);
    setConditions([]);
    setActions([]);
    setEditingRule(null);
    setShowForm(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (conditions.length === 0) {
      alert('Add at least one condition');
      return;
    }
    if (actions.length === 0) {
      alert('Add at least one action');
      return;
    }

    try {
      const method = editingRule ? 'PATCH' : 'POST';
      const body = editingRule
        ? { id: editingRule.id, name, priority, enabled, conditions, actions }
        : { name, priority, enabled, conditions, actions };

      const res = await fetch('/api/rules', {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      if (res.ok) {
        resetForm();
        fetchData();
      } else {
        const data = await res.json();
        alert(data.error || 'Failed to save rule');
      }
    } catch (error) {
      console.error('Failed to save rule:', error);
    }
  };

  const handleEdit = (rule: Rule) => {
    setEditingRule(rule);
    setName(rule.name);
    setPriority(rule.priority);
    setEnabled(rule.enabled);
    setConditions(rule.conditionsJson);
    setActions(rule.actionsJson);
    setShowForm(true);
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Delete this rule?')) return;

    try {
      const res = await fetch(`/api/rules?id=${id}`, { method: 'DELETE' });
      if (res.ok) {
        fetchData();
      }
    } catch (error) {
      console.error('Failed to delete rule:', error);
    }
  };

  const handleToggleEnabled = async (rule: Rule) => {
    try {
      await fetch('/api/rules', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: rule.id, enabled: !rule.enabled }),
      });
      fetchData();
    } catch (error) {
      console.error('Failed to toggle rule:', error);
    }
  };

  const handleRunAllRules = async (onlyUnmatched: boolean = false) => {
    if (!confirm(`Run all enabled rules on ${onlyUnmatched ? 'unmatched' : 'all'} transactions?`)) return;

    setIsRunning(true);
    try {
      const res = await fetch('/api/rules/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ onlyUnmatched }),
      });

      const data = await res.json();
      if (res.ok) {
        alert(`Processed ${data.transactionsProcessed} transactions, applied ${data.rulesApplied} rules.`);
        fetchData();
      } else {
        alert(data.error || 'Failed to run rules');
      }
    } catch (error) {
      console.error('Failed to run rules:', error);
    } finally {
      setIsRunning(false);
    }
  };

  // Condition helpers
  const addCondition = (type: RuleCondition['type']) => {
    let newCondition: RuleCondition;
    switch (type) {
      case 'description_contains':
        newCondition = { type: 'description_contains', value: '', caseSensitive: false };
        break;
      case 'description_regex':
        newCondition = { type: 'description_regex', value: '' };
        break;
      case 'amount_range':
        newCondition = { type: 'amount_range' };
        break;
      case 'direction':
        newCondition = { type: 'direction', value: 'expense' };
        break;
      case 'category_is_null':
        newCondition = { type: 'category_is_null' };
        break;
      case 'merchant_is_null':
        newCondition = { type: 'merchant_is_null' };
        break;
      default:
        return;
    }
    setConditions([...conditions, newCondition]);
  };

  const updateCondition = (index: number, updates: Partial<RuleCondition>) => {
    const newConditions = [...conditions];
    newConditions[index] = { ...newConditions[index], ...updates } as RuleCondition;
    setConditions(newConditions);
  };

  const removeCondition = (index: number) => {
    setConditions(conditions.filter((_, i) => i !== index));
  };

  // Action helpers
  const addAction = (type: RuleAction['type']) => {
    let newAction: RuleAction;
    switch (type) {
      case 'set_merchant':
        newAction = { type: 'set_merchant', merchantId: '' };
        break;
      case 'set_category':
        newAction = { type: 'set_category', categoryId: '' };
        break;
      case 'add_tag':
        newAction = { type: 'add_tag', tagId: '' };
        break;
      default:
        return;
    }
    setActions([...actions, newAction]);
  };

  const updateAction = (index: number, updates: Partial<RuleAction>) => {
    const newActions = [...actions];
    newActions[index] = { ...newActions[index], ...updates } as RuleAction;
    setActions(newActions);
  };

  const removeAction = (index: number) => {
    setActions(actions.filter((_, i) => i !== index));
  };

  const getConditionLabel = (condition: RuleCondition): string => {
    switch (condition.type) {
      case 'description_contains':
        return `Description contains "${condition.value}"`;
      case 'description_regex':
        return `Description matches /${condition.value}/`;
      case 'amount_range':
        if (condition.min !== undefined && condition.max !== undefined) {
          return `Amount between $${condition.min} and $${condition.max}`;
        } else if (condition.min !== undefined) {
          return `Amount >= $${condition.min}`;
        } else if (condition.max !== undefined) {
          return `Amount <= $${condition.max}`;
        }
        return 'Amount (any)';
      case 'direction':
        return `Transaction is ${condition.value}`;
      case 'category_is_null':
        return 'Category is not set';
      case 'merchant_is_null':
        return 'Merchant is not set';
      default:
        return 'Unknown condition';
    }
  };

  const getActionLabel = (action: RuleAction): string => {
    switch (action.type) {
      case 'set_merchant':
        const merchant = merchants.find((m) => m.id === action.merchantId);
        return `Set merchant to "${merchant?.name || action.merchantId}"`;
      case 'set_category':
        const category = categories.find((c) => c.id === action.categoryId);
        return `Set category to "${category?.name || action.categoryId}"`;
      case 'add_tag':
        return `Add tag "${action.tagId}"`;
      default:
        return 'Unknown action';
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <h1 className="text-2xl font-bold text-gray-900">Rules Engine</h1>
        <div className="flex gap-2">
          <button
            onClick={() => handleRunAllRules(true)}
            disabled={isRunning}
            className="btn btn-secondary"
          >
            {isRunning ? 'Running...' : 'Run on Unmatched'}
          </button>
          <button
            onClick={() => handleRunAllRules(false)}
            disabled={isRunning}
            className="btn btn-secondary"
          >
            {isRunning ? 'Running...' : 'Re-run All'}
          </button>
          <button onClick={() => setShowForm(true)} className="btn btn-primary">
            New Rule
          </button>
        </div>
      </div>

      {/* Add/Edit Form */}
      {showForm && (
        <div className="card">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">
            {editingRule ? 'Edit Rule' : 'New Rule'}
          </h2>
          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Basic Info */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="label">Rule Name</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="input"
                  placeholder="e.g., Categorize groceries"
                  required
                />
              </div>
              <div>
                <label className="label">Priority (lower = higher priority)</label>
                <input
                  type="number"
                  value={priority}
                  onChange={(e) => setPriority(parseInt(e.target.value) || 0)}
                  className="input"
                  min="0"
                  max="1000"
                />
              </div>
              <div className="flex items-end">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={enabled}
                    onChange={(e) => setEnabled(e.target.checked)}
                    className="rounded border-gray-300"
                  />
                  <span className="text-sm text-gray-700">Enabled</span>
                </label>
              </div>
            </div>

            {/* Conditions */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="label mb-0">Conditions (ALL must match)</label>
                <select
                  onChange={(e) => {
                    if (e.target.value) {
                      addCondition(e.target.value as RuleCondition['type']);
                      e.target.value = '';
                    }
                  }}
                  className="input w-auto py-1 text-sm"
                  value=""
                >
                  <option value="">+ Add condition...</option>
                  <option value="description_contains">Description contains</option>
                  <option value="description_regex">Description matches regex</option>
                  <option value="amount_range">Amount range</option>
                  <option value="direction">Transaction type</option>
                  <option value="category_is_null">Category not set</option>
                  <option value="merchant_is_null">Merchant not set</option>
                </select>
              </div>
              
              <div className="space-y-2">
                {conditions.length === 0 ? (
                  <div className="text-sm text-gray-500 italic">No conditions added</div>
                ) : (
                  conditions.map((condition, index) => (
                    <div key={index} className="flex items-center gap-2 bg-gray-50 rounded-lg p-3">
                      {condition.type === 'description_contains' && (
                        <input
                          type="text"
                          value={condition.value}
                          onChange={(e) => updateCondition(index, { value: e.target.value })}
                          className="input flex-1"
                          placeholder="Description contains..."
                        />
                      )}
                      {condition.type === 'description_regex' && (
                        <input
                          type="text"
                          value={condition.value}
                          onChange={(e) => updateCondition(index, { value: e.target.value })}
                          className="input flex-1"
                          placeholder="Regex pattern..."
                        />
                      )}
                      {condition.type === 'amount_range' && (
                        <>
                          <input
                            type="number"
                            value={condition.min ?? ''}
                            onChange={(e) => updateCondition(index, { 
                              min: e.target.value ? parseFloat(e.target.value) : undefined 
                            })}
                            className="input w-24"
                            placeholder="Min"
                          />
                          <span>to</span>
                          <input
                            type="number"
                            value={condition.max ?? ''}
                            onChange={(e) => updateCondition(index, { 
                              max: e.target.value ? parseFloat(e.target.value) : undefined 
                            })}
                            className="input w-24"
                            placeholder="Max"
                          />
                        </>
                      )}
                      {condition.type === 'direction' && (
                        <select
                          value={condition.value}
                          onChange={(e) => updateCondition(index, { 
                            value: e.target.value as 'income' | 'expense' 
                          })}
                          className="input w-auto"
                        >
                          <option value="expense">Expense</option>
                          <option value="income">Income</option>
                        </select>
                      )}
                      {(condition.type === 'category_is_null' || condition.type === 'merchant_is_null') && (
                        <span className="text-gray-600">
                          {condition.type === 'category_is_null' ? 'Category not set' : 'Merchant not set'}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => removeCondition(index)}
                        className="text-red-500 hover:text-red-700"
                      >
                        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                        </svg>
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Actions */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="label mb-0">Actions</label>
                <select
                  onChange={(e) => {
                    if (e.target.value) {
                      addAction(e.target.value as RuleAction['type']);
                      e.target.value = '';
                    }
                  }}
                  className="input w-auto py-1 text-sm"
                  value=""
                >
                  <option value="">+ Add action...</option>
                  <option value="set_category">Set category</option>
                  <option value="set_merchant">Set merchant</option>
                </select>
              </div>
              
              <div className="space-y-2">
                {actions.length === 0 ? (
                  <div className="text-sm text-gray-500 italic">No actions added</div>
                ) : (
                  actions.map((action, index) => (
                    <div key={index} className="flex items-center gap-2 bg-blue-50 rounded-lg p-3">
                      {action.type === 'set_category' && (
                        <select
                          value={action.categoryId}
                          onChange={(e) => updateAction(index, { categoryId: e.target.value })}
                          className="input flex-1"
                          required
                        >
                          <option value="">Select category...</option>
                          {categories.map((cat) => (
                            <option key={cat.id} value={cat.id}>{cat.name}</option>
                          ))}
                        </select>
                      )}
                      {action.type === 'set_merchant' && (
                        <select
                          value={action.merchantId}
                          onChange={(e) => updateAction(index, { merchantId: e.target.value })}
                          className="input flex-1"
                          required
                        >
                          <option value="">Select merchant...</option>
                          {merchants.map((m) => (
                            <option key={m.id} value={m.id}>{m.name}</option>
                          ))}
                        </select>
                      )}
                      <button
                        type="button"
                        onClick={() => removeAction(index)}
                        className="text-red-500 hover:text-red-700"
                      >
                        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                        </svg>
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="flex gap-2">
              <button type="submit" className="btn btn-primary">
                {editingRule ? 'Update Rule' : 'Create Rule'}
              </button>
              <button type="button" onClick={resetForm} className="btn btn-secondary">
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Rules List */}
      <div className="card">
        <h2 className="text-lg font-semibold text-gray-900 mb-4">All Rules</h2>
        {isLoading ? (
          <div className="flex items-center justify-center h-32">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600"></div>
          </div>
        ) : rules.length === 0 ? (
          <div className="text-center py-8 text-gray-500">
            <p>No rules created yet.</p>
            <p className="text-sm mt-1">Create rules to automatically categorize and organize transactions.</p>
          </div>
        ) : (
          <div className="space-y-4">
            {rules.map((rule) => (
              <div
                key={rule.id}
                className={`border rounded-lg p-4 ${
                  rule.enabled ? 'border-gray-200' : 'border-gray-100 bg-gray-50 opacity-60'
                }`}
              >
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <h3 className="font-medium text-gray-900">{rule.name}</h3>
                      <span className="badge badge-gray text-xs">Priority: {rule.priority}</span>
                      {!rule.enabled && <span className="badge badge-red text-xs">Disabled</span>}
                      <span className="text-xs text-gray-500">
                        Applied {rule._count.ruleRuns} times
                      </span>
                    </div>
                    
                    <div className="mt-2 space-y-1">
                      <div className="text-sm text-gray-600">
                        <span className="font-medium">When:</span>{' '}
                        {rule.conditionsJson.map((c, i) => (
                          <span key={i}>
                            {i > 0 && ' AND '}
                            {getConditionLabel(c)}
                          </span>
                        ))}
                      </div>
                      <div className="text-sm text-blue-600">
                        <span className="font-medium">Then:</span>{' '}
                        {rule.actionsJson.map((a, i) => (
                          <span key={i}>
                            {i > 0 && ', '}
                            {getActionLabel(a)}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                  
                  <div className="flex items-center gap-2 ml-4">
                    <button
                      onClick={() => handleToggleEnabled(rule)}
                      className={`p-2 rounded ${
                        rule.enabled 
                          ? 'text-green-600 hover:bg-green-50' 
                          : 'text-gray-400 hover:bg-gray-100'
                      }`}
                      title={rule.enabled ? 'Disable' : 'Enable'}
                    >
                      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        {rule.enabled ? (
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} 
                                d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                        ) : (
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} 
                                d="M10 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2m7-2a9 9 0 11-18 0 9 9 0 0118 0z" />
                        )}
                      </svg>
                    </button>
                    <button
                      onClick={() => handleEdit(rule)}
                      className="text-gray-400 hover:text-gray-600"
                    >
                      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} 
                              d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                      </svg>
                    </button>
                    <button
                      onClick={() => handleDelete(rule.id)}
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
            ))}
          </div>
        )}
      </div>

      {/* Rules Engine Info */}
      <div className="card bg-blue-50 border-blue-200">
        <h3 className="font-medium text-blue-900 mb-2">How Rules Work</h3>
        <ul className="text-sm text-blue-800 space-y-1">
          <li>• Rules run automatically on new imports</li>
          <li>• Lower priority numbers run first</li>
          <li>• All conditions must match for a rule to apply</li>
          <li>• Multiple rules can apply to the same transaction</li>
          <li>• Use "Re-run All" to apply rules to existing transactions</li>
        </ul>
      </div>
    </div>
  );
}
