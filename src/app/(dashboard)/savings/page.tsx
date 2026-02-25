"use client";

import { useState, useEffect, useCallback } from "react";
import { formatCurrency } from "@/lib/utils";

interface SavingsGoal {
  id: string;
  name: string;
  targetAmount: number;
  currentAmount: number;
  percentComplete: number;
  deadline: string | null;
  color: string;
  icon: string | null;
  isCompleted: boolean;
  completedAt: string | null;
  notes: string | null;
  contributions: Array<{
    id: string;
    amount: number;
    note: string | null;
    contributedAt: string;
  }>;
  _count: { contributions: number };
}

export default function SavingsGoalsPage() {
  const [goals, setGoals] = useState<SavingsGoal[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [showContribution, setShowContribution] = useState<string | null>(null);
  const [includeCompleted, setIncludeCompleted] = useState(false);

  // Form state
  const [name, setName] = useState("");
  const [targetAmount, setTargetAmount] = useState("");
  const [currentAmount, setCurrentAmount] = useState("");
  const [deadline, setDeadline] = useState("");
  const [color, setColor] = useState("#10b981");
  const [icon, setIcon] = useState("");
  const [notes, setNotes] = useState("");

  // Contribution state
  const [contributionAmount, setContributionAmount] = useState("");
  const [contributionNote, setContributionNote] = useState("");

  const fetchGoals = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (includeCompleted) params.set("includeCompleted", "true");

      const res = await fetch(`/api/savings-goals?${params.toString()}`);
      const data = await res.json();
      setGoals(data.goals || []);
    } catch (error) {
      console.error("Failed to fetch goals:", error);
    } finally {
      setIsLoading(false);
    }
  }, [includeCompleted]);

  useEffect(() => {
    fetchGoals();
  }, [fetchGoals]);

  const resetForm = () => {
    setName("");
    setTargetAmount("");
    setCurrentAmount("");
    setDeadline("");
    setColor("#10b981");
    setIcon("");
    setNotes("");
    setShowForm(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    try {
      const res = await fetch("/api/savings-goals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          targetAmount: parseFloat(targetAmount),
          currentAmount: currentAmount ? parseFloat(currentAmount) : 0,
          deadline: deadline || null,
          color,
          icon: icon || null,
          notes: notes || null,
        }),
      });

      if (res.ok) {
        resetForm();
        fetchGoals();
      } else {
        const data = await res.json();
        alert(data.error || "Failed to create goal");
      }
    } catch (error) {
      console.error("Failed to create goal:", error);
    }
  };

  const handleContribution = async (goalId: string) => {
    if (!contributionAmount) return;

    try {
      const res = await fetch("/api/savings-goals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          goalId,
          amount: parseFloat(contributionAmount),
          note: contributionNote || null,
        }),
      });

      if (res.ok) {
        setShowContribution(null);
        setContributionAmount("");
        setContributionNote("");
        fetchGoals();
      } else {
        const data = await res.json();
        alert(data.error || "Failed to add contribution");
      }
    } catch (error) {
      console.error("Failed to add contribution:", error);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Delete this savings goal?")) return;

    try {
      const res = await fetch(`/api/savings-goals?id=${id}`, {
        method: "DELETE",
      });
      if (res.ok) {
        fetchGoals();
      }
    } catch (error) {
      console.error("Failed to delete goal:", error);
    }
  };

  const getProgressColor = (percent: number, baseColor: string) => {
    if (percent >= 100) return "bg-green-500";
    if (percent >= 75) return "bg-green-400";
    if (percent >= 50) return "bg-yellow-400";
    if (percent >= 25) return "bg-orange-400";
    return `bg-[${baseColor}]`;
  };

  const getDaysRemaining = (deadline: string | null) => {
    if (!deadline) return null;
    return Math.ceil(
      (new Date(deadline).getTime() - Date.now()) / (1000 * 60 * 60 * 24),
    );
  };

  const totalSaved = goals.reduce((sum, g) => sum + g.currentAmount, 0);
  const totalTarget = goals.reduce((sum, g) => sum + g.targetAmount, 0);

  const colorOptions = [
    "#10b981", // emerald
    "#3b82f6", // blue
    "#8b5cf6", // purple
    "#f59e0b", // amber
    "#ef4444", // red
    "#ec4899", // pink
    "#14b8a6", // teal
    "#6366f1", // indigo
  ];

  const iconOptions = [
    "🎯",
    "🏠",
    "✈️",
    "🚗",
    "💰",
    "🎓",
    "💍",
    "🏥",
    "📱",
    "🎁",
  ];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Savings Goals</h1>
          <p className="text-sm text-gray-500 mt-1">
            Track progress toward your financial targets
          </p>
        </div>
        <button onClick={() => setShowForm(true)} className="btn btn-primary">
          New Goal
        </button>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="card">
          <div className="text-sm text-gray-500">Total Saved</div>
          <div className="text-2xl font-bold text-green-600">
            {formatCurrency(totalSaved)}
          </div>
        </div>
        <div className="card">
          <div className="text-sm text-gray-500">Total Target</div>
          <div className="text-2xl font-bold text-gray-900">
            {formatCurrency(totalTarget)}
          </div>
        </div>
        <div className="card">
          <div className="text-sm text-gray-500">Overall Progress</div>
          <div className="text-2xl font-bold text-primary-600">
            {totalTarget > 0 ? Math.round((totalSaved / totalTarget) * 100) : 0}
            %
          </div>
        </div>
      </div>

      {/* New Goal Form */}
      {showForm && (
        <div className="card">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">
            Create New Goal
          </h2>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="label">Goal Name</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="input"
                  placeholder="e.g., Emergency Fund"
                  required
                />
              </div>
              <div>
                <label className="label">Target Amount</label>
                <input
                  type="number"
                  value={targetAmount}
                  onChange={(e) => setTargetAmount(e.target.value)}
                  className="input"
                  placeholder="10000"
                  step="0.01"
                  min="0"
                  required
                />
              </div>
              <div>
                <label className="label">Current Amount (Optional)</label>
                <input
                  type="number"
                  value={currentAmount}
                  onChange={(e) => setCurrentAmount(e.target.value)}
                  className="input"
                  placeholder="0"
                  step="0.01"
                  min="0"
                />
              </div>
              <div>
                <label className="label">Target Date (Optional)</label>
                <input
                  type="date"
                  value={deadline}
                  onChange={(e) => setDeadline(e.target.value)}
                  className="input"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="label">Color</label>
                <div className="flex gap-2 flex-wrap">
                  {colorOptions.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setColor(c)}
                      className={`w-8 h-8 rounded-full border-2 ${
                        color === c
                          ? "border-gray-900 ring-2 ring-offset-2"
                          : "border-transparent"
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>
              <div>
                <label className="label">Icon (Optional)</label>
                <div className="flex gap-2 flex-wrap">
                  {iconOptions.map((i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => setIcon(icon === i ? "" : i)}
                      className={`w-8 h-8 rounded border text-lg ${
                        icon === i
                          ? "border-primary-500 bg-primary-50"
                          : "border-gray-200"
                      }`}
                    >
                      {i}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div>
              <label className="label">Notes (Optional)</label>
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="input"
                rows={2}
                placeholder="Any additional notes..."
              />
            </div>

            <div className="flex gap-2">
              <button type="submit" className="btn btn-primary">
                Create Goal
              </button>
              <button
                type="button"
                onClick={resetForm}
                className="btn btn-secondary"
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Filter */}
      <div className="flex items-center gap-4">
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={includeCompleted}
            onChange={(e) => setIncludeCompleted(e.target.checked)}
            className="rounded border-gray-300"
          />
          <span className="text-sm text-gray-700">Show completed goals</span>
        </label>
      </div>

      {/* Goals List */}
      {isLoading ? (
        <div className="flex items-center justify-center h-64">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600"></div>
        </div>
      ) : goals.length === 0 ? (
        <div className="card text-center py-12">
          <div className="text-4xl mb-4">🎯</div>
          <h3 className="text-lg font-medium text-gray-900">
            No savings goals yet
          </h3>
          <p className="text-gray-500 mt-1">
            Create your first goal to start tracking your progress
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {goals.map((goal) => {
            const daysRemaining = getDaysRemaining(goal.deadline);

            return (
              <div
                key={goal.id}
                className={`card ${goal.isCompleted ? "bg-green-50 border-green-200" : ""}`}
              >
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    {goal.icon && <span className="text-2xl">{goal.icon}</span>}
                    <div>
                      <h3 className="font-semibold text-gray-900">
                        {goal.name}
                      </h3>
                      {goal.isCompleted && (
                        <span className="badge badge-green text-xs">
                          Completed!
                        </span>
                      )}
                    </div>
                  </div>
                  <button
                    onClick={() => handleDelete(goal.id)}
                    className="text-gray-400 hover:text-red-600"
                  >
                    <svg
                      className="w-5 h-5"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                      />
                    </svg>
                  </button>
                </div>

                {/* Progress Bar */}
                <div className="mt-4">
                  <div className="flex justify-between text-sm mb-1">
                    <span className="font-medium">
                      {formatCurrency(goal.currentAmount)}
                    </span>
                    <span className="text-gray-500">
                      of {formatCurrency(goal.targetAmount)}
                    </span>
                  </div>
                  <div className="w-full bg-gray-200 rounded-full h-3">
                    <div
                      className={`h-3 rounded-full transition-all duration-300 ${
                        goal.percentComplete >= 100 ? "bg-green-500" : ""
                      }`}
                      style={{
                        width: `${Math.min(100, goal.percentComplete)}%`,
                        backgroundColor:
                          goal.percentComplete < 100 ? goal.color : undefined,
                      }}
                    />
                  </div>
                  <div className="flex justify-between text-sm mt-1">
                    <span className="font-bold text-primary-600">
                      {goal.percentComplete}%
                    </span>
                    {daysRemaining !== null && (
                      <span
                        className={`${daysRemaining < 0 ? "text-red-600" : "text-gray-500"}`}
                      >
                        {daysRemaining < 0
                          ? `${Math.abs(daysRemaining)} days overdue`
                          : `${daysRemaining} days left`}
                      </span>
                    )}
                  </div>
                </div>

                {/* Amount Remaining */}
                <div className="mt-3 text-sm text-gray-600">
                  {goal.percentComplete < 100 ? (
                    <>
                      <span className="font-medium">
                        {formatCurrency(goal.targetAmount - goal.currentAmount)}
                      </span>{" "}
                      remaining to reach your goal
                    </>
                  ) : (
                    <span className="text-green-600 font-medium">
                      🎉 Goal achieved!
                    </span>
                  )}
                </div>

                {/* Recent Contributions */}
                {goal.contributions.length > 0 && (
                  <div className="mt-3 pt-3 border-t border-gray-100">
                    <div className="text-xs text-gray-500 mb-1">
                      Recent contributions:
                    </div>
                    <div className="space-y-1">
                      {goal.contributions.slice(0, 3).map((c) => (
                        <div
                          key={c.id}
                          className="flex justify-between text-xs"
                        >
                          <span className="text-gray-600">
                            {new Date(c.contributedAt).toLocaleDateString()}
                            {c.note && ` - ${c.note}`}
                          </span>
                          <span className="text-green-600 font-medium">
                            +{formatCurrency(c.amount)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Add Contribution */}
                {!goal.isCompleted && (
                  <div className="mt-4">
                    {showContribution === goal.id ? (
                      <div className="space-y-2">
                        <div className="flex gap-2">
                          <input
                            type="number"
                            value={contributionAmount}
                            onChange={(e) =>
                              setContributionAmount(e.target.value)
                            }
                            className="input flex-1"
                            placeholder="Amount"
                            step="0.01"
                            min="0"
                          />
                          <input
                            type="text"
                            value={contributionNote}
                            onChange={(e) =>
                              setContributionNote(e.target.value)
                            }
                            className="input flex-1"
                            placeholder="Note (optional)"
                          />
                        </div>
                        <div className="flex gap-2">
                          <button
                            onClick={() => handleContribution(goal.id)}
                            className="btn btn-success text-sm py-1"
                          >
                            Add
                          </button>
                          <button
                            onClick={() => {
                              setShowContribution(null);
                              setContributionAmount("");
                              setContributionNote("");
                            }}
                            className="btn btn-secondary text-sm py-1"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button
                        onClick={() => setShowContribution(goal.id)}
                        className="btn btn-primary text-sm py-1 w-full"
                      >
                        + Add Contribution
                      </button>
                    )}
                  </div>
                )}

                {goal.notes && (
                  <div className="mt-3 text-xs text-gray-500 italic">
                    {goal.notes}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
