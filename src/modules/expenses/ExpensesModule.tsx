/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * MOD-16: Expenses & Budgeting Ledger (Reassigned to SCHOOL_OOS; Approval oversight reserved for School Admin)
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Plus,
  Printer,
  Trash2,
  TrendingDown,
  TrendingUp,
  Wallet,
  XCircle,
} from 'lucide-react';
import { useM2Core } from '../../hooks/useM2Core';
import { formatMoney, opsRequest } from '../../lib/ops-api';

interface ExpenseRecord {
  id: string;
  reference: string;
  title: string;
  category: string;
  amount: number;
  vendor: string;
  date: string;
  status: 'approved' | 'pending' | 'rejected';
  paymentMethod: string;
  notes?: string;
  recordedBy: string;
  recordedById?: string;
  recordedByRole?: string;
  onBehalfOfName?: string;
  department?: string;
  createdAt: string;
}

const CATEGORIES = ['Utilities', 'Maintenance', 'Supplies', 'Salaries', 'Academic', 'Events', 'Other'];
const METHODS = ['Bank Transfer', 'Cash', 'POS', 'Mobile Money'];

export const ExpensesModule: React.FC = () => {
  const { activeTenant, userSession, studentEngine } = useM2Core();
  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);
  const [totalFeesIncome, setTotalFeesIncome] = useState(0);
  const [monthlyBudget, setMonthlyBudget] = useState(500000);
  const [budgetDraft, setBudgetDraft] = useState('500000');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filterCat, setFilterCat] = useState('All');
  const [saving, setSaving] = useState(false);

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Utilities');
  const [amount, setAmount] = useState('');
  const [vendor, setVendor] = useState('');
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [paymentMethod, setPaymentMethod] = useState('Bank Transfer');
  const [status, setStatus] = useState<'approved' | 'pending'>('approved');
  const [onBehalfOfName, setOnBehalfOfName] = useState('');
  const [department, setDepartment] = useState('');
  const [notes, setNotes] = useState('');
  const isSchoolAdmin = userSession?.role === 'school_admin';
  const isSchoolOos = userSession?.role === 'school_oos';

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await opsRequest<{ expenses: ExpenseRecord[]; expenseBudgetMonthly: number }>(
        `/api/ops/expenses?tenantId=${encodeURIComponent(activeTenant.id)}`
      );
      setExpenses(data.expenses || []);
      setMonthlyBudget(data.expenseBudgetMonthly ?? 500000);
      setBudgetDraft(String(data.expenseBudgetMonthly ?? 500000));
      try {
        const stuList = await studentEngine.getStudents(activeTenant.id);
        const collected = (stuList || []).reduce((sum, s) => sum + (Number(s.totalTuitionPaid) || 0), 0);
        setTotalFeesIncome(collected);
      } catch {
        setTotalFeesIncome(0);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load expenses.');
    } finally {
      setLoading(false);
    }
  }, [activeTenant.id, studentEngine]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const approvedTotal = useMemo(
    () => expenses.filter((e) => e.status === 'approved').reduce((s, e) => s + e.amount, 0),
    [expenses]
  );

  const pendingTotal = useMemo(
    () => expenses.filter((e) => e.status === 'pending').reduce((s, e) => s + e.amount, 0),
    [expenses]
  );

  const budgetUsedPct = monthlyBudget > 0 ? Math.min(100, Math.round((approvedTotal / monthlyBudget) * 100)) : 0;
  const netBalance = totalFeesIncome - approvedTotal;

  const filtered = useMemo(
    () => (filterCat === 'All' ? expenses : expenses.filter((e) => e.category === filterCat)),
    [expenses, filterCat]
  );

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const res = await opsRequest<{ expense: ExpenseRecord }>('/api/ops/expenses', {
        method: 'POST',
        body: {
          tenantId: activeTenant.id,
          title,
          category,
          amount: Number(amount),
          vendor,
          date,
          paymentMethod,
          status: isSchoolOos ? 'pending' : status,
          onBehalfOfName: onBehalfOfName.trim() || undefined,
          department: department.trim() || undefined,
          notes,
        },
      });
      setExpenses((prev) => [res.expense, ...prev]);
      setTitle('');
      setAmount('');
      setVendor('');
      setOnBehalfOfName('');
      setDepartment('');
      setNotes('');
    } catch (err: any) {
      setError(err.message || 'Failed to save expense.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveBudget = async () => {
    const val = Number(budgetDraft);
    if (!Number.isFinite(val) || val < 0) return;
    try {
      await opsRequest('/api/ops/expenses/budget', {
        method: 'PUT',
        body: { tenantId: activeTenant.id, expenseBudgetMonthly: val },
      });
      setMonthlyBudget(val);
    } catch (err: any) {
      setError(err.message || 'Failed to update budget.');
    }
  };

  const handleStatus = async (id: string, nextStatus: 'approved' | 'rejected') => {
    try {
      const res = await opsRequest<{ expense: ExpenseRecord }>(`/api/ops/expenses/${id}/status`, {
        method: 'PATCH',
        body: { tenantId: activeTenant.id, status: nextStatus },
      });
      setExpenses((prev) => prev.map((e) => (e.id === id ? res.expense : e)));
    } catch (err: any) {
      setError(err.message || 'Failed to update status.');
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await opsRequest(`/api/ops/expenses/${id}?tenantId=${encodeURIComponent(activeTenant.id)}`, {
        method: 'DELETE',
      });
      setExpenses((prev) => prev.filter((e) => e.id !== id));
    } catch (err: any) {
      setError(err.message || 'Failed to delete expense.');
    }
  };

  if (userSession?.role !== 'school_admin' && userSession?.role !== 'school_oos') {
    return (
      <div className="m2-glass-card rounded-2xl p-6 text-center text-rose-300 border border-rose-500/40">
        Access Restricted: Expenses &amp; Budgeting is restricted to School Admin and School OOS.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="m2-glass-card rounded-2xl p-4 sm:p-5 border border-blue-500/30 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <Wallet className="w-5 h-5 text-cyan-400" />
            Expenses &amp; Budgeting Ledger
          </h2>
          <p className="text-xs text-slate-300 mt-0.5">
            Track school spending, monthly budget utilization, and net balance for {activeTenant.name}.
          </p>
        </div>
        <button
          type="button"
          onClick={() => window.print()}
          className="no-print inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border-2 border-cyan-400/60 text-cyan-100 text-xs font-semibold cursor-pointer shrink-0"
        >
          <Printer className="w-4 h-4" /> Print Report
        </button>
      </div>

      {error && (
        <div className="rounded-xl bg-rose-950/70 border border-rose-500/50 px-4 py-2.5 text-xs text-rose-200">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="m2-glass-card rounded-2xl p-4 border border-emerald-500/30">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Fees Collected</span>
            <TrendingUp className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-xl font-bold text-emerald-300 mt-1">{formatMoney(totalFeesIncome)}</div>
        </div>
        <div className="m2-glass-card rounded-2xl p-4 border border-rose-500/30">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Approved Expenses</span>
            <TrendingDown className="w-4 h-4 text-rose-400" />
          </div>
          <div className="text-xl font-bold text-rose-300 mt-1">{formatMoney(approvedTotal)}</div>
          <div className="text-[11px] text-slate-400 mt-1">Pending: {formatMoney(pendingTotal)}</div>
        </div>
        <div className="m2-glass-card rounded-2xl p-4 border border-blue-500/30">
          <div className="text-xs text-slate-400">Net Balance (Fees − Exp.)</div>
          <div className={`text-xl font-bold mt-1 ${netBalance >= 0 ? 'text-cyan-300' : 'text-rose-400'}`}>
            {formatMoney(netBalance)}
          </div>
        </div>
        <div className="m2-glass-card rounded-2xl p-4 border border-amber-500/30 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Monthly Budget</span>
            <span className="font-semibold text-amber-300">{budgetUsedPct}% used</span>
          </div>
          <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
            <div
              className={`h-full transition-all ${budgetUsedPct >= 90 ? 'bg-rose-500' : 'bg-cyan-400'}`}
              style={{ width: `${budgetUsedPct}%` }}
            />
          </div>
          {isSchoolAdmin && (
            <div className="flex items-center gap-1.5 no-print">
              <input
                type="number"
                min={0}
                value={budgetDraft}
                onChange={(e) => setBudgetDraft(e.target.value)}
                className="w-full px-2 py-1 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white"
              />
              <button
                type="button"
                onClick={handleSaveBudget}
                className="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-500 border-2 border-blue-300/70 text-white text-[11px] font-semibold cursor-pointer shrink-0"
              >
                Set
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <form onSubmit={handleCreate} className="no-print m2-glass-card rounded-2xl p-4 border border-slate-700/70 space-y-3">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Plus className="w-4 h-4 text-cyan-400" /> Record New Expense
          </h3>
          <input
            required
            placeholder="Expense title (e.g. Diesel for Generator)"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full px-3 py-2 rounded-xl bg-slate-950/80 border border-slate-700 text-xs text-white"
          />
          <div className="grid grid-cols-2 gap-2">
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="px-2.5 py-2 rounded-xl bg-slate-950/80 border border-slate-700 text-xs text-white"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <input
              required
              type="number"
              min={1}
              step="any"
              placeholder="Amount"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="px-3 py-2 rounded-xl bg-slate-950/80 border border-slate-700 text-xs text-white"
            />
          </div>
          <input
            placeholder="Vendor / Paid to"
            value={vendor}
            onChange={(e) => setVendor(e.target.value)}
            className="w-full px-3 py-2 rounded-xl bg-slate-950/80 border border-slate-700 text-xs text-white"
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="px-2.5 py-2 rounded-xl bg-slate-950/80 border border-slate-700 text-xs text-white"
            />
            <select
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value)}
              className="px-2.5 py-2 rounded-xl bg-slate-950/80 border border-slate-700 text-xs text-white"
            >
              {METHODS.map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input
              placeholder="On behalf of (Staff)"
              value={onBehalfOfName}
              onChange={(e) => setOnBehalfOfName(e.target.value)}
              className="px-2.5 py-2 rounded-xl bg-slate-950/80 border border-slate-700 text-xs text-white"
            />
            <input
              placeholder="Department"
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              className="px-2.5 py-2 rounded-xl bg-slate-950/80 border border-slate-700 text-xs text-white"
            />
          </div>
          {isSchoolAdmin ? (
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as 'approved' | 'pending')}
              className="w-full px-2.5 py-2 rounded-xl bg-slate-950/80 border border-slate-700 text-xs text-white"
            >
              <option value="approved">Approved (Paid)</option>
              <option value="pending">Pending Approval</option>
            </select>
          ) : (
            <div className="px-3 py-2 rounded-xl bg-amber-950/40 border border-amber-500/40 text-[11px] text-amber-200">
              Submitted as <span className="font-semibold">Pending Approval</span> (School Admin approves; self-approval disabled).
            </div>
          )}
          <textarea
            rows={2}
            placeholder="Optional notes..."
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full px-3 py-2 rounded-xl bg-slate-950/80 border border-slate-700 text-xs text-white"
          />
          <button
            type="submit"
            disabled={saving}
            className="w-full py-2 rounded-xl bg-blue-600 hover:bg-blue-500 border-2 border-blue-300/70 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
          >
            {saving ? 'Saving...' : isSchoolOos ? 'Submit Expense for Approval' : 'Record Expense'}
          </button>
        </form>

        <div className="lg:col-span-2 m2-glass-card rounded-2xl p-4 border border-slate-700/70 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-white">Expenditure Register ({filtered.length})</h3>
            <select
              value={filterCat}
              onChange={(e) => setFilterCat(e.target.value)}
              className="no-print px-2.5 py-1.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
            >
              <option value="All">All Categories</option>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>

          {loading ? (
            <div className="py-10 text-center text-xs text-slate-400">Loading expense ledger...</div>
          ) : filtered.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-400">
              No expense entries recorded yet. Use the form to record your first expenditure.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="text-slate-400 border-b border-slate-800">
                  <tr>
                    <th className="py-2 pr-3">Ref</th>
                    <th className="py-2 pr-3">Title &amp; Vendor</th>
                    <th className="py-2 pr-3">Category</th>
                    <th className="py-2 pr-3">Date</th>
                    <th className="py-2 pr-3 text-right">Amount</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2 no-print text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {filtered.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-900/40">
                      <td className="py-2.5 pr-3 font-mono text-[11px] text-cyan-300 whitespace-nowrap">{item.reference}</td>
                      <td className="py-2.5 pr-3">
                        <div className="font-semibold text-white">{item.title}</div>
                        <div className="text-[11px] text-slate-400">{item.vendor} · {item.paymentMethod}</div>
                        {(item.onBehalfOfName || item.department) && (
                          <div className="text-[10px] text-cyan-300/90">
                            On behalf of: {item.onBehalfOfName || 'N/A'}{item.department ? ` (${item.department})` : ''}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 pr-3 text-slate-300">{item.category}</td>
                      <td className="py-2.5 pr-3 text-slate-400 whitespace-nowrap">{item.date}</td>
                      <td className="py-2.5 pr-3 text-right font-semibold text-white whitespace-nowrap">
                        {formatMoney(item.amount)}
                      </td>
                      <td className="py-2.5 pr-3">
                        <span
                          className={`text-[11px] font-semibold capitalize ${
                            item.status === 'approved'
                              ? 'text-emerald-300'
                              : item.status === 'pending'
                              ? 'text-amber-300'
                              : 'text-rose-300'
                          }`}
                        >
                          {item.status}
                        </span>
                      </td>
                      <td className="py-2.5 no-print text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {isSchoolAdmin && item.status === 'pending' && (
                            <>
                              <button
                                type="button"
                                disabled={item.recordedById === userSession?.id}
                                onClick={() => handleStatus(item.id, 'approved')}
                                title={item.recordedById === userSession?.id ? 'Self-approval blocked' : 'Approve'}
                                className="p-1.5 rounded-lg bg-emerald-950 hover:bg-emerald-900 border border-emerald-500/50 text-emerald-300 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleStatus(item.id, 'rejected')}
                                title="Reject"
                                className="p-1.5 rounded-lg bg-rose-950 hover:bg-rose-900 border border-rose-500/50 text-rose-300 cursor-pointer"
                              >
                                <XCircle className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                          {isSchoolAdmin && (
                            <button
                              type="button"
                              onClick={() => handleDelete(item.id)}
                              title="Delete"
                              className="p-1.5 rounded-lg bg-slate-900 hover:bg-rose-950 border border-slate-700 text-slate-300 hover:text-rose-300 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {isSchoolOos && (
                            <span className="text-[10px] text-slate-400 px-1.5">
                              {item.status === 'pending' ? 'Awaiting Admin' : item.status === 'approved' ? 'Locked' : 'Review'}
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
