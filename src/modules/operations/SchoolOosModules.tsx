/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Standalone Active School OOS Modules (MOD-24 to MOD-29)
 * - MOD-24: Stock Management (stock IN/OUT ledger, vouchers, reorder alerts)
 * - MOD-25: Request Management (requisitions sent straight to School Admin)
 * - MOD-26: Procurement Management (purchase orders with approval & receiving)
 * - MOD-27: Maintenance Management (work orders requiring School Admin approval before completion)
 * - MOD-28: School Activities (event logistics & School Admin sign-off)
 * - MOD-29: Operations Reports (consolidated metrics, submit report to School Admin, download/share/print)
 */

import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  ArrowDownCircle,
  ArrowUpCircle,
  CheckCircle2,
  ClipboardList,
  Download,
  FileBarChart2,
  Package,
  Printer,
  RefreshCw,
  Send,
  Share2,
  ShoppingCart,
  Wrench,
} from 'lucide-react';
import { useM2Core } from '../../hooks/useM2Core';
import {
  buildWhatsAppHref,
  downloadCsvFile,
  downloadTextFile,
  formatMoney,
  opsRequest,
  shareRecordText,
} from '../../lib/ops-api';

function approvalBadge(status: string): string {
  if (status === 'rejected' || status === 'cancelled') {
    return 'bg-rose-950/80 border-rose-500/50 text-rose-300';
  }
  if (['approved', 'fulfilled', 'ordered', 'received', 'completed'].includes(status)) {
    return 'bg-emerald-950/80 border-emerald-500/50 text-emerald-300';
  }
  return 'bg-amber-950/80 border-amber-500/50 text-amber-300';
}

// ============================================================================
// MOD-24: Stock Management
// ============================================================================
interface InventoryItemLite {
  id: string;
  reference: string;
  name: string;
  category: string;
  quantity: number;
  minStock: number;
  unitValue: number;
  location: string;
}

interface StockLogItem {
  id: string;
  itemId: string;
  itemName: string;
  action: 'created' | 'in' | 'out' | 'updated';
  quantityDelta: number;
  resultingQuantity: number;
  reason: string;
  onBehalfOfName?: string;
  department?: string;
  actorName: string;
  createdAt: string;
}

export const StockManagementModule: React.FC = () => {
  const { activeTenant } = useM2Core();
  const [items, setItems] = useState<InventoryItemLite[]>([]);
  const [logs, setLogs] = useState<StockLogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [form, setForm] = useState({
    itemId: '',
    action: 'in' as 'in' | 'out',
    quantity: '1',
    reason: '',
    onBehalfOfName: '',
    department: '',
  });

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await opsRequest<{ items: InventoryItemLite[]; logs: StockLogItem[] }>(
        `/api/ops/inventory?tenantId=${encodeURIComponent(activeTenant.id)}`
      );
      setItems(res.items || []);
      setLogs(res.logs || []);
      if (!form.itemId && res.items?.[0]) {
        setForm((p) => ({ ...p, itemId: res.items[0].id }));
      }
    } catch (err: any) {
      setError(err.message || 'Unable to load stock ledger.');
    } finally {
      setLoading(false);
    }
  }, [activeTenant.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    void load();
  }, [load]);

  const handleAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.itemId) {
      setError('Please select a stock item.');
      return;
    }
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const res = await opsRequest<{ item: InventoryItemLite; log: StockLogItem }>(
        `/api/ops/inventory/${form.itemId}/adjust`,
        {
          method: 'POST',
          body: {
            tenantId: activeTenant.id,
            action: form.action,
            quantity: Number(form.quantity),
            reason: form.reason || (form.action === 'in' ? 'Stock receipt voucher' : 'Department stock issue'),
            onBehalfOfName: form.onBehalfOfName,
            department: form.department,
          },
        }
      );
      setNotice(`Stock ${form.action.toUpperCase()} recorded for ${res.item.name}. Balance: ${res.item.quantity}.`);
      setForm((p) => ({ ...p, quantity: '1', reason: '', onBehalfOfName: '', department: '' }));
      await load();
    } catch (err: any) {
      setError(err.message || 'Failed to record stock movement.');
    } finally {
      setSaving(false);
    }
  };

  const lowStockItems = items.filter((i) => i.quantity <= i.minStock);

  const exportCsv = () => {
    downloadCsvFile(`${activeTenant.code || 'school'}-stock-ledger.csv`, [
      ['Date', 'Item', 'Action', 'Delta', 'Balance', 'Reason', 'On Behalf Of', 'Department', 'Recorded By'],
      ...logs.map((l) => [
        new Date(l.createdAt).toLocaleString(),
        l.itemName,
        l.action.toUpperCase(),
        l.quantityDelta,
        l.resultingQuantity,
        l.reason,
        l.onBehalfOfName || '',
        l.department || '',
        l.actorName,
      ]),
    ]);
  };

  return (
    <div className="space-y-4">
      <div className="m2-glass-card rounded-2xl p-5 border border-cyan-500/35 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <Package className="w-5 h-5 text-cyan-400" /> Stock Management
          </h2>
          <p className="text-xs text-slate-300 mt-0.5">
            Record stock IN/OUT vouchers, monitor reorder thresholds, and export movement ledgers for {activeTenant.name}.
          </p>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={() => void load()} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-700 text-xs text-slate-200 cursor-pointer">
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
          <button type="button" onClick={exportCsv} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-cyan-700 hover:bg-cyan-600 border border-cyan-300/60 text-xs font-semibold text-white cursor-pointer">
            <Download className="w-3.5 h-3.5" /> Export Ledger CSV
          </button>
        </div>
      </div>

      {error && <div className="rounded-xl bg-rose-950/75 border border-rose-500/50 px-4 py-2 text-xs text-rose-200">{error}</div>}
      {notice && <div className="rounded-xl bg-emerald-950/75 border border-emerald-500/50 px-4 py-2 text-xs text-emerald-200">{notice}</div>}

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
        <div className="m2-glass-card rounded-xl p-3.5 border border-slate-700">
          <div className="text-slate-400">Tracked Items</div>
          <div className="text-xl font-bold text-white">{items.length}</div>
        </div>
        <div className="m2-glass-card rounded-xl p-3.5 border border-cyan-500/35">
          <div className="text-cyan-300">Total Units</div>
          <div className="text-xl font-bold text-cyan-200">{items.reduce((s, i) => s + i.quantity, 0)}</div>
        </div>
        <div className="m2-glass-card rounded-xl p-3.5 border border-amber-500/35">
          <div className="text-amber-300">Low Stock Alerts</div>
          <div className="text-xl font-bold text-amber-200">{lowStockItems.length}</div>
        </div>
        <div className="m2-glass-card rounded-xl p-3.5 border border-emerald-500/35">
          <div className="text-emerald-300">Total Vouchers</div>
          <div className="text-xl font-bold text-emerald-200">{logs.length}</div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <form onSubmit={handleAdjust} className="m2-glass-card rounded-2xl p-4 border border-slate-700 space-y-2.5 text-xs">
          <h3 className="text-sm font-bold text-white">Issue / Receive Stock Voucher</h3>
          <select
            required
            value={form.itemId}
            onChange={(e) => setForm((p) => ({ ...p, itemId: e.target.value }))}
            className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
          >
            <option value="">Select inventory item...</option>
            {items.map((i) => (
              <option key={i.id} value={i.id}>
                {i.name} (Avail: {i.quantity})
              </option>
            ))}
          </select>
          <div className="grid grid-cols-2 gap-2">
            <select
              value={form.action}
              onChange={(e) => setForm((p) => ({ ...p, action: e.target.value as 'in' | 'out' }))}
              className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
            >
              <option value="in">Stock IN (Receive)</option>
              <option value="out">Stock OUT (Issue)</option>
            </select>
            <input
              required
              type="number"
              min={1}
              value={form.quantity}
              onChange={(e) => setForm((p) => ({ ...p, quantity: e.target.value }))}
              placeholder="Quantity"
              className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
            />
          </div>
          <input
            placeholder="Reason / voucher reference"
            value={form.reason}
            onChange={(e) => setForm((p) => ({ ...p, reason: e.target.value }))}
            className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              placeholder="On behalf of (Staff)"
              value={form.onBehalfOfName}
              onChange={(e) => setForm((p) => ({ ...p, onBehalfOfName: e.target.value }))}
              className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
            />
            <input
              placeholder="Department"
              value={form.department}
              onChange={(e) => setForm((p) => ({ ...p, department: e.target.value }))}
              className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
            />
          </div>
          <button
            type="submit"
            disabled={saving || items.length === 0}
            className="w-full py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 border border-cyan-300/70 text-white font-semibold cursor-pointer disabled:opacity-50"
          >
            {saving ? 'Recording...' : 'Record Stock Movement'}
          </button>
          {lowStockItems.length > 0 && (
            <div className="pt-2 border-t border-slate-800 space-y-1">
              <div className="text-[11px] font-bold text-amber-300">Reorder Threshold Alerts</div>
              {lowStockItems.map((i) => (
                <div key={i.id} className="text-[11px] text-amber-200 flex justify-between">
                  <span>{i.name}</span>
                  <span className="font-mono">{i.quantity} / min {i.minStock}</span>
                </div>
              ))}
            </div>
          )}
        </form>

        <div className="lg:col-span-2 m2-glass-card rounded-2xl p-4 border border-slate-700 space-y-2.5 text-xs">
          <h3 className="text-sm font-bold text-white">Stock Movement Ledger ({logs.length})</h3>
          {logs.length === 0 ? (
            <p className="text-slate-400 py-8 text-center">No stock movements recorded yet. Add items in Inventory first if needed.</p>
          ) : (
            <div className="space-y-2 max-h-[28rem] overflow-y-auto">
              {logs.map((l) => (
                <div key={l.id} className="p-3 rounded-xl bg-slate-950/75 border border-slate-800 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-start gap-2">
                    {l.action === 'in' || l.action === 'created' ? (
                      <ArrowDownCircle className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    ) : (
                      <ArrowUpCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                    )}
                    <div>
                      <div className="font-semibold text-white">{l.itemName}</div>
                      <div className="text-[11px] text-slate-400">
                        {l.reason} · By {l.actorName}
                        {l.onBehalfOfName || l.department ? ` · For: ${l.onBehalfOfName || 'N/A'} (${l.department || 'General'})` : ''}
                      </div>
                      <div className="text-[10px] text-slate-500">{new Date(l.createdAt).toLocaleString()}</div>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className={`font-mono font-bold ${l.quantityDelta >= 0 ? 'text-emerald-300' : 'text-amber-300'}`}>
                      {l.quantityDelta >= 0 ? `+${l.quantityDelta}` : l.quantityDelta}
                    </div>
                    <div className="text-[11px] text-slate-400">Bal: {l.resultingQuantity}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// MOD-25: Request Management
// ============================================================================
interface OpsRequestRecord {
  id: string;
  reference: string;
  title: string;
  requestType: string;
  priority: string;
  quantity?: number;
  estimatedCost?: number;
  description: string;
  status: string;
  onBehalfOfName: string;
  department: string;
  reviewedByName?: string;
  reviewedAt?: string;
  reviewNote?: string;
  createdAt: string;
}

export const RequestManagementModule: React.FC = () => {
  const { activeTenant } = useM2Core();
  const [requests, setRequests] = useState<OpsRequestRecord[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [form, setForm] = useState({
    title: '',
    requestType: 'Supplies',
    priority: 'Medium',
    quantity: '',
    estimatedCost: '',
    onBehalfOfName: '',
    department: '',
    description: '',
  });

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await opsRequest<{ requests: OpsRequestRecord[] }>(`/api/ops/requests?tenantId=${encodeURIComponent(activeTenant.id)}`);
      setRequests(res.requests || []);
    } catch (err: any) {
      setError(err.message || 'Failed to load requests.');
    }
  }, [activeTenant.id]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const res = await opsRequest<{ request: OpsRequestRecord }>('/api/ops/requests', {
        method: 'POST',
        body: {
          tenantId: activeTenant.id,
          ...form,
          quantity: form.quantity ? Number(form.quantity) : undefined,
          estimatedCost: form.estimatedCost ? Number(form.estimatedCost) : undefined,
          status: 'submitted',
        },
      });
      setRequests((prev) => [res.request, ...prev]);
      setForm({ title: '', requestType: 'Supplies', priority: 'Medium', quantity: '', estimatedCost: '', onBehalfOfName: '', department: '', description: '' });
      setNotice(`Request ${res.request.reference} sent directly to School Admin for approval.`);
    } catch (err: any) {
      setError(err.message || 'Failed to submit request.');
    } finally {
      setSaving(false);
    }
  };

  const handleFulfill = async (id: string) => {
    try {
      const res = await opsRequest<{ request: OpsRequestRecord }>(`/api/ops/requests/${id}`, {
        method: 'PATCH',
        body: { tenantId: activeTenant.id, status: 'fulfilled' },
      });
      setRequests((prev) => prev.map((r) => (r.id === id ? res.request : r)));
    } catch (err: any) {
      setError(err.message || 'Failed to mark fulfilled.');
    }
  };

  return (
    <div className="space-y-4">
      <div className="m2-glass-card rounded-2xl p-5 border border-cyan-500/35 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <ClipboardList className="w-5 h-5 text-cyan-400" /> Request Management
          </h2>
          <p className="text-xs text-slate-300 mt-0.5">
            All department requisitions go straight to School Admin for approval. Track review notes and download/share records.
          </p>
        </div>
        <button
          type="button"
          onClick={() =>
            downloadCsvFile(`${activeTenant.code || 'school'}-requests.csv`, [
              ['Reference', 'Title', 'Type', 'Priority', 'Est Cost', 'On Behalf Of', 'Department', 'Status', 'Reviewed By', 'Review Note'],
              ...requests.map((r) => [r.reference, r.title, r.requestType, r.priority, r.estimatedCost ?? '', r.onBehalfOfName, r.department, r.status, r.reviewedByName || '', r.reviewNote || '']),
            ])
          }
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-cyan-700 hover:bg-cyan-600 border border-cyan-300/60 text-xs font-semibold text-white cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" /> Export CSV
        </button>
      </div>

      {error && <div className="rounded-xl bg-rose-950/75 border border-rose-500/50 px-4 py-2 text-xs text-rose-200">{error}</div>}
      {notice && <div className="rounded-xl bg-emerald-950/75 border border-emerald-500/50 px-4 py-2 text-xs text-emerald-200">{notice}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <form onSubmit={handleSubmit} className="m2-glass-card rounded-2xl p-4 border border-slate-700 space-y-2.5 text-xs">
          <h3 className="text-sm font-bold text-white">Submit Request to School Admin</h3>
          <input required placeholder="Request title" value={form.title} onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))} className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white" />
          <div className="grid grid-cols-2 gap-2">
            <select value={form.requestType} onChange={(e) => setForm((p) => ({ ...p, requestType: e.target.value }))} className="px-2.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white">
              {['Supplies', 'Equipment', 'Repair', 'Logistics', 'Funding', 'Other'].map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
            <select value={form.priority} onChange={(e) => setForm((p) => ({ ...p, priority: e.target.value }))} className="px-2.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white">
              {['Low', 'Medium', 'High', 'Urgent'].map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input required placeholder="On behalf of (Staff)" value={form.onBehalfOfName} onChange={(e) => setForm((p) => ({ ...p, onBehalfOfName: e.target.value }))} className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white" />
            <input required placeholder="Department" value={form.department} onChange={(e) => setForm((p) => ({ ...p, department: e.target.value }))} className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white" />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input type="number" min={0} placeholder="Qty (optional)" value={form.quantity} onChange={(e) => setForm((p) => ({ ...p, quantity: e.target.value }))} className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white" />
            <input type="number" min={0} placeholder="Est. Cost (optional)" value={form.estimatedCost} onChange={(e) => setForm((p) => ({ ...p, estimatedCost: e.target.value }))} className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white" />
          </div>
          <textarea required rows={3} placeholder="Description / justification" value={form.description} onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))} className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white" />
          <button type="submit" disabled={saving} className="w-full py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 border border-cyan-300/70 text-white font-semibold cursor-pointer inline-flex items-center justify-center gap-1.5">
            <Send className="w-3.5 h-3.5" /> {saving ? 'Submitting...' : 'Submit to School Admin'}
          </button>
        </form>

        <div className="lg:col-span-2 m2-glass-card rounded-2xl p-4 border border-slate-700 space-y-2.5 text-xs">
          <h3 className="text-sm font-bold text-white">Requests Register ({requests.length})</h3>
          {requests.length === 0 ? (
            <p className="text-slate-400 py-8 text-center">No requests submitted yet.</p>
          ) : (
            <div className="space-y-2 max-h-[30rem] overflow-y-auto">
              {requests.map((r) => (
                <div key={r.id} className="p-3 rounded-xl bg-slate-950/75 border border-slate-800 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-mono text-cyan-300 mr-2">{r.reference}</span>
                      <span className="font-bold text-white">{r.title}</span>
                    </div>
                    <span className={`px-2 py-0.5 rounded-full border text-[10px] font-bold capitalize ${approvalBadge(r.status)}`}>{r.status.replace('_', ' ')}</span>
                  </div>
                  <p className="text-slate-300">{r.description}</p>
                  <div className="text-[11px] text-slate-400">
                    For: {r.onBehalfOfName} ({r.department}) · {r.requestType} · Priority: {r.priority}
                    {r.estimatedCost ? ` · Est: ${formatMoney(r.estimatedCost)}` : ''}
                  </div>
                  {(r.reviewedByName || r.reviewNote) && (
                    <div className="rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-[11px] text-slate-200">
                      <span className="text-cyan-300 font-semibold">Admin ({r.reviewedByName || 'Reviewer'}):</span> {r.reviewNote || r.status}
                    </div>
                  )}
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {r.status === 'approved' && (
                      <button type="button" onClick={() => void handleFulfill(r.id)} className="px-2.5 py-1 rounded-lg bg-cyan-950 border border-cyan-500/50 text-cyan-300 cursor-pointer">
                        Mark Fulfilled
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void shareRecordText(r.reference, `${r.title} (${r.status})\n${r.description}`)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700 text-slate-200 cursor-pointer"
                    >
                      <Share2 className="w-3 h-3" /> Share
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// MOD-26: Procurement Management
// ============================================================================
interface ProcurementRecord {
  id: string;
  reference: string;
  itemName: string;
  vendor: string;
  quantity: number;
  unitCost: number;
  totalCost: number;
  status: string;
  notes?: string;
  onBehalfOfName?: string;
  department?: string;
  reviewedByName?: string;
  reviewNote?: string;
  createdAt: string;
}

export const ProcurementManagementModule: React.FC = () => {
  const { activeTenant } = useM2Core();
  const [orders, setOrders] = useState<ProcurementRecord[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [form, setForm] = useState({
    itemName: '',
    vendor: '',
    quantity: '1',
    unitCost: '',
    onBehalfOfName: '',
    department: '',
    notes: '',
  });

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await opsRequest<{ orders: ProcurementRecord[] }>(`/api/ops/procurement?tenantId=${encodeURIComponent(activeTenant.id)}`);
      setOrders(res.orders || []);
    } catch (err: any) {
      setError(err.message || 'Failed to load procurement orders.');
    }
  }, [activeTenant.id]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const res = await opsRequest<{ order: ProcurementRecord }>('/api/ops/procurement', {
        method: 'POST',
        body: {
          tenantId: activeTenant.id,
          ...form,
          quantity: Number(form.quantity) || 1,
          unitCost: Number(form.unitCost) || 0,
          status: 'pending_approval',
        },
      });
      setOrders((prev) => [res.order, ...prev]);
      setForm({ itemName: '', vendor: '', quantity: '1', unitCost: '', onBehalfOfName: '', department: '', notes: '' });
      setNotice(`Purchase order ${res.order.reference} submitted to School Admin for approval.`);
    } catch (err: any) {
      setError(err.message || 'Failed to create purchase order.');
    } finally {
      setSaving(false);
    }
  };

  const handleProgress = async (id: string, status: 'ordered' | 'received') => {
    try {
      const res = await opsRequest<{ order: ProcurementRecord }>(`/api/ops/procurement/${id}`, {
        method: 'PATCH',
        body: { tenantId: activeTenant.id, status },
      });
      setOrders((prev) => prev.map((o) => (o.id === id ? res.order : o)));
    } catch (err: any) {
      setError(err.message || 'Failed to update purchase order.');
    }
  };

  return (
    <div className="space-y-4">
      <div className="m2-glass-card rounded-2xl p-5 border border-cyan-500/35 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <ShoppingCart className="w-5 h-5 text-cyan-400" /> Procurement Management
          </h2>
          <p className="text-xs text-slate-300 mt-0.5">
            Submit vendor purchase orders directly to School Admin. Mark orders as Ordered/Received after approval.
          </p>
        </div>
        <button
          type="button"
          onClick={() =>
            downloadCsvFile(`${activeTenant.code || 'school'}-procurement.csv`, [
              ['Reference', 'Item', 'Vendor', 'Qty', 'Unit Cost', 'Total Cost', 'Status', 'Reviewed By', 'Review Note'],
              ...orders.map((o) => [o.reference, o.itemName, o.vendor, o.quantity, o.unitCost, o.totalCost, o.status, o.reviewedByName || '', o.reviewNote || '']),
            ])
          }
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-cyan-700 hover:bg-cyan-600 border border-cyan-300/60 text-xs font-semibold text-white cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" /> Export CSV
        </button>
      </div>

      {error && <div className="rounded-xl bg-rose-950/75 border border-rose-500/50 px-4 py-2 text-xs text-rose-200">{error}</div>}
      {notice && <div className="rounded-xl bg-emerald-950/75 border border-emerald-500/50 px-4 py-2 text-xs text-emerald-200">{notice}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <form onSubmit={handleSubmit} className="m2-glass-card rounded-2xl p-4 border border-slate-700 space-y-2.5 text-xs">
          <h3 className="text-sm font-bold text-white">New Purchase Order</h3>
          <input required placeholder="Item / material name" value={form.itemName} onChange={(e) => setForm((p) => ({ ...p, itemName: e.target.value }))} className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white" />
          <input required placeholder="Vendor / supplier" value={form.vendor} onChange={(e) => setForm((p) => ({ ...p, vendor: e.target.value }))} className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white" />
          <div className="grid grid-cols-2 gap-2">
            <input required type="number" min={1} placeholder="Quantity" value={form.quantity} onChange={(e) => setForm((p) => ({ ...p, quantity: e.target.value }))} className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white" />
            <input required type="number" min={0} step="any" placeholder="Unit cost" value={form.unitCost} onChange={(e) => setForm((p) => ({ ...p, unitCost: e.target.value }))} className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white" />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input placeholder="On behalf of (Staff)" value={form.onBehalfOfName} onChange={(e) => setForm((p) => ({ ...p, onBehalfOfName: e.target.value }))} className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white" />
            <input placeholder="Department" value={form.department} onChange={(e) => setForm((p) => ({ ...p, department: e.target.value }))} className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white" />
          </div>
          <textarea rows={2} placeholder="Specifications / quotation notes" value={form.notes} onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))} className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white" />
          <button type="submit" disabled={saving} className="w-full py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 border border-cyan-300/70 text-white font-semibold cursor-pointer inline-flex items-center justify-center gap-1.5">
            <Send className="w-3.5 h-3.5" /> {saving ? 'Submitting...' : 'Submit for Approval'}
          </button>
        </form>

        <div className="lg:col-span-2 m2-glass-card rounded-2xl p-4 border border-slate-700 space-y-2.5 text-xs">
          <h3 className="text-sm font-bold text-white">Purchase Orders ({orders.length})</h3>
          {orders.length === 0 ? (
            <p className="text-slate-400 py-8 text-center">No procurement orders submitted yet.</p>
          ) : (
            <div className="space-y-2 max-h-[30rem] overflow-y-auto">
              {orders.map((o) => (
                <div key={o.id} className="p-3 rounded-xl bg-slate-950/75 border border-slate-800 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-mono text-cyan-300 mr-2">{o.reference}</span>
                      <span className="font-bold text-white">{o.itemName}</span>
                      <span className="text-slate-400 ml-1.5">×{o.quantity}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-emerald-300">{formatMoney(o.totalCost)}</span>
                      <span className={`px-2 py-0.5 rounded-full border text-[10px] font-bold capitalize ${approvalBadge(o.status)}`}>{o.status.replace('_', ' ')}</span>
                    </div>
                  </div>
                  <div className="text-[11px] text-slate-400">
                    Vendor: {o.vendor} · Unit: {formatMoney(o.unitCost)}
                    {o.onBehalfOfName || o.department ? ` · For: ${o.onBehalfOfName || 'N/A'} (${o.department || 'General'})` : ''}
                  </div>
                  {(o.reviewedByName || o.reviewNote) && (
                    <div className="rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-[11px] text-slate-200">
                      <span className="text-cyan-300 font-semibold">Admin ({o.reviewedByName || 'Reviewer'}):</span> {o.reviewNote || o.status}
                    </div>
                  )}
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {o.status === 'approved' && (
                      <button type="button" onClick={() => void handleProgress(o.id, 'ordered')} className="px-2.5 py-1 rounded-lg bg-blue-950 border border-blue-500/50 text-blue-300 cursor-pointer">Mark Ordered</button>
                    )}
                    {o.status === 'ordered' && (
                      <button type="button" onClick={() => void handleProgress(o.id, 'received')} className="px-2.5 py-1 rounded-lg bg-cyan-950 border border-cyan-500/50 text-cyan-300 cursor-pointer">Mark Received</button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// MOD-27: Maintenance Management
// ============================================================================
interface MaintenanceRecord {
  id: string;
  reference: string;
  title: string;
  location: string;
  category: string;
  priority: string;
  estimatedCost?: number;
  assignedTo?: string;
  status: string;
  description: string;
  onBehalfOfName?: string;
  department?: string;
  reviewedByName?: string;
  reviewNote?: string;
  createdAt: string;
}

export const MaintenanceManagementModule: React.FC = () => {
  const { activeTenant } = useM2Core();
  const [tickets, setTickets] = useState<MaintenanceRecord[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [form, setForm] = useState({
    title: '',
    location: '',
    category: 'Building',
    priority: 'Medium',
    estimatedCost: '',
    assignedTo: '',
    onBehalfOfName: '',
    department: '',
    description: '',
  });

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await opsRequest<{ tickets: MaintenanceRecord[] }>(`/api/ops/maintenance?tenantId=${encodeURIComponent(activeTenant.id)}`);
      setTickets(res.tickets || []);
    } catch (err: any) {
      setError(err.message || 'Failed to load maintenance tickets.');
    }
  }, [activeTenant.id]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const res = await opsRequest<{ ticket: MaintenanceRecord }>('/api/ops/maintenance', {
        method: 'POST',
        body: {
          tenantId: activeTenant.id,
          ...form,
          estimatedCost: form.estimatedCost ? Number(form.estimatedCost) : undefined,
        },
      });
      setTickets((prev) => [res.ticket, ...prev]);
      setForm({ title: '', location: '', category: 'Building', priority: 'Medium', estimatedCost: '', assignedTo: '', onBehalfOfName: '', department: '', description: '' });
      setNotice(`Maintenance ticket ${res.ticket.reference} submitted to School Admin for approval.`);
    } catch (err: any) {
      setError(err.message || 'Failed to record maintenance ticket.');
    } finally {
      setSaving(false);
    }
  };

  const handleStatus = async (id: string, status: 'in_progress' | 'completed') => {
    setError(null);
    try {
      const res = await opsRequest<{ ticket: MaintenanceRecord }>(`/api/ops/maintenance/${id}`, {
        method: 'PATCH',
        body: { tenantId: activeTenant.id, status },
      });
      setTickets((prev) => prev.map((t) => (t.id === id ? res.ticket : t)));
    } catch (err: any) {
      setError(err.message || 'Failed to update ticket status.');
    }
  };

  return (
    <div className="space-y-4">
      <div className="m2-glass-card rounded-2xl p-5 border border-cyan-500/35 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <Wrench className="w-5 h-5 text-cyan-400" /> Maintenance Management
          </h2>
          <p className="text-xs text-slate-300 mt-0.5">
            Log facility work orders for School Admin approval. Completion is unlocked once approved.
          </p>
        </div>
        <button
          type="button"
          onClick={() =>
            downloadCsvFile(`${activeTenant.code || 'school'}-maintenance.csv`, [
              ['Reference', 'Title', 'Location', 'Category', 'Priority', 'Est Cost', 'Status', 'Reviewed By', 'Review Note'],
              ...tickets.map((t) => [t.reference, t.title, t.location, t.category, t.priority, t.estimatedCost ?? '', t.status, t.reviewedByName || '', t.reviewNote || '']),
            ])
          }
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-cyan-700 hover:bg-cyan-600 border border-cyan-300/60 text-xs font-semibold text-white cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" /> Export CSV
        </button>
      </div>

      {error && <div className="rounded-xl bg-rose-950/75 border border-rose-500/50 px-4 py-2 text-xs text-rose-200">{error}</div>}
      {notice && <div className="rounded-xl bg-emerald-950/75 border border-emerald-500/50 px-4 py-2 text-xs text-emerald-200">{notice}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <form onSubmit={handleSubmit} className="m2-glass-card rounded-2xl p-4 border border-slate-700 space-y-2.5 text-xs">
          <h3 className="text-sm font-bold text-white">Submit Maintenance Ticket</h3>
          <input required placeholder="Issue title" value={form.title} onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))} className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white" />
          <input required placeholder="Location / Room / Block" value={form.location} onChange={(e) => setForm((p) => ({ ...p, location: e.target.value }))} className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white" />
          <div className="grid grid-cols-2 gap-2">
            <select value={form.category} onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))} className="px-2.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white">
              {['Electrical', 'Plumbing', 'Furniture', 'IT / Equipment', 'Building', 'Grounds', 'Other'].map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            <select value={form.priority} onChange={(e) => setForm((p) => ({ ...p, priority: e.target.value }))} className="px-2.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white">
              {['Low', 'Medium', 'High', 'Critical'].map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input type="number" min={0} placeholder="Est. Cost" value={form.estimatedCost} onChange={(e) => setForm((p) => ({ ...p, estimatedCost: e.target.value }))} className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white" />
            <input placeholder="Technician" value={form.assignedTo} onChange={(e) => setForm((p) => ({ ...p, assignedTo: e.target.value }))} className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white" />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input placeholder="Reported for (Staff)" value={form.onBehalfOfName} onChange={(e) => setForm((p) => ({ ...p, onBehalfOfName: e.target.value }))} className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white" />
            <input placeholder="Department" value={form.department} onChange={(e) => setForm((p) => ({ ...p, department: e.target.value }))} className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white" />
          </div>
          <textarea rows={2} placeholder="Issue description" value={form.description} onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))} className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white" />
          <button type="submit" disabled={saving} className="w-full py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 border border-cyan-300/70 text-white font-semibold cursor-pointer inline-flex items-center justify-center gap-1.5">
            <Send className="w-3.5 h-3.5" /> {saving ? 'Submitting...' : 'Submit for Approval'}
          </button>
        </form>

        <div className="lg:col-span-2 m2-glass-card rounded-2xl p-4 border border-slate-700 space-y-2.5 text-xs">
          <h3 className="text-sm font-bold text-white">Work Orders ({tickets.length})</h3>
          {tickets.length === 0 ? (
            <p className="text-slate-400 py-8 text-center">No maintenance tickets logged yet.</p>
          ) : (
            <div className="space-y-2 max-h-[30rem] overflow-y-auto">
              {tickets.map((t) => (
                <div key={t.id} className="p-3 rounded-xl bg-slate-950/75 border border-slate-800 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-mono text-cyan-300 mr-2">{t.reference}</span>
                      <span className="font-bold text-white">{t.title}</span>
                    </div>
                    <span className={`px-2 py-0.5 rounded-full border text-[10px] font-bold capitalize ${approvalBadge(t.status)}`}>{t.status.replace('_', ' ')}</span>
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {t.location} · {t.category} · Priority: {t.priority}
                    {t.estimatedCost ? ` · Est: ${formatMoney(t.estimatedCost)}` : ''}
                  </div>
                  {(t.reviewedByName || t.reviewNote) && (
                    <div className="rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-[11px] text-slate-200">
                      <span className="text-cyan-300 font-semibold">Admin ({t.reviewedByName || 'Reviewer'}):</span> {t.reviewNote || t.status}
                    </div>
                  )}
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {t.status === 'approved' && (
                      <button type="button" onClick={() => void handleStatus(t.id, 'in_progress')} className="px-2.5 py-1 rounded-lg bg-blue-950 border border-blue-500/50 text-blue-300 cursor-pointer">Start Work</button>
                    )}
                    {(t.status === 'approved' || t.status === 'in_progress') && (
                      <button type="button" onClick={() => void handleStatus(t.id, 'completed')} className="px-2.5 py-1 rounded-lg bg-emerald-950 border border-emerald-500/50 text-emerald-300 cursor-pointer">Mark Completed</button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// MOD-28: School Activities
// ============================================================================
interface ActivityRecord {
  id: string;
  reference: string;
  title: string;
  category: string;
  activityDate: string;
  venue: string;
  status: string;
  estimatedBudget?: number;
  onBehalfOfName?: string;
  department?: string;
  reviewedByName?: string;
  reviewNote?: string;
}

export const SchoolActivitiesModule: React.FC = () => {
  const { activeTenant } = useM2Core();
  const [activities, setActivities] = useState<ActivityRecord[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [form, setForm] = useState({
    title: '',
    category: 'Assembly',
    activityDate: new Date().toISOString().slice(0, 10),
    venue: '',
    estimatedBudget: '',
    onBehalfOfName: '',
    department: '',
    notes: '',
  });

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await opsRequest<{ activities: ActivityRecord[] }>(`/api/ops/activities?tenantId=${encodeURIComponent(activeTenant.id)}`);
      setActivities(res.activities || []);
    } catch (err: any) {
      setError(err.message || 'Failed to load activities.');
    }
  }, [activeTenant.id]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const res = await opsRequest<{ activity: ActivityRecord }>('/api/ops/activities', {
        method: 'POST',
        body: {
          tenantId: activeTenant.id,
          ...form,
          estimatedBudget: form.estimatedBudget ? Number(form.estimatedBudget) : undefined,
        },
      });
      setActivities((prev) => [res.activity, ...prev]);
      setForm({ title: '', category: 'Assembly', activityDate: new Date().toISOString().slice(0, 10), venue: '', estimatedBudget: '', onBehalfOfName: '', department: '', notes: '' });
      setNotice(`Activity ${res.activity.reference} submitted to School Admin for approval.`);
    } catch (err: any) {
      setError(err.message || 'Failed to submit activity.');
    } finally {
      setSaving(false);
    }
  };

  const handleStatus = async (id: string, status: 'in_progress' | 'completed') => {
    try {
      const res = await opsRequest<{ activity: ActivityRecord }>(`/api/ops/activities/${id}`, {
        method: 'PATCH',
        body: { tenantId: activeTenant.id, status },
      });
      setActivities((prev) => prev.map((a) => (a.id === id ? res.activity : a)));
    } catch (err: any) {
      setError(err.message || 'Failed to update activity.');
    }
  };

  return (
    <div className="space-y-4">
      <div className="m2-glass-card rounded-2xl p-5 border border-cyan-500/35 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <Activity className="w-5 h-5 text-cyan-400" /> School Activities
          </h2>
          <p className="text-xs text-slate-300 mt-0.5">
            Plan assemblies, exams, sports, and school events and send straight to School Admin for approval.
          </p>
        </div>
        <button
          type="button"
          onClick={() =>
            downloadCsvFile(`${activeTenant.code || 'school'}-activities.csv`, [
              ['Reference', 'Title', 'Category', 'Date', 'Venue', 'Budget', 'Status', 'Reviewed By', 'Review Note'],
              ...activities.map((a) => [a.reference, a.title, a.category, a.activityDate, a.venue, a.estimatedBudget ?? '', a.status, a.reviewedByName || '', a.reviewNote || '']),
            ])
          }
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-cyan-700 hover:bg-cyan-600 border border-cyan-300/60 text-xs font-semibold text-white cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" /> Export CSV
        </button>
      </div>

      {error && <div className="rounded-xl bg-rose-950/75 border border-rose-500/50 px-4 py-2 text-xs text-rose-200">{error}</div>}
      {notice && <div className="rounded-xl bg-emerald-950/75 border border-emerald-500/50 px-4 py-2 text-xs text-emerald-200">{notice}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <form onSubmit={handleSubmit} className="m2-glass-card rounded-2xl p-4 border border-slate-700 space-y-2.5 text-xs">
          <h3 className="text-sm font-bold text-white">Submit School Activity</h3>
          <input required placeholder="Activity title" value={form.title} onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))} className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white" />
          <div className="grid grid-cols-2 gap-2">
            <select value={form.category} onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))} className="px-2.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white">
              {['Assembly', 'Sports', 'Exam Logistics', 'PTA / Meeting', 'Ceremony', 'Facility', 'Other'].map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            <input required type="date" value={form.activityDate} onChange={(e) => setForm((p) => ({ ...p, activityDate: e.target.value }))} className="px-2.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white" />
          </div>
          <input placeholder="Venue" value={form.venue} onChange={(e) => setForm((p) => ({ ...p, venue: e.target.value }))} className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white" />
          <div className="grid grid-cols-2 gap-2">
            <input placeholder="Organizer (Staff)" value={form.onBehalfOfName} onChange={(e) => setForm((p) => ({ ...p, onBehalfOfName: e.target.value }))} className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white" />
            <input placeholder="Department" value={form.department} onChange={(e) => setForm((p) => ({ ...p, department: e.target.value }))} className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white" />
          </div>
          <input type="number" min={0} placeholder="Estimated budget (optional)" value={form.estimatedBudget} onChange={(e) => setForm((p) => ({ ...p, estimatedBudget: e.target.value }))} className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white" />
          <textarea rows={2} placeholder="Logistics notes" value={form.notes} onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))} className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white" />
          <button type="submit" disabled={saving} className="w-full py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 border border-cyan-300/70 text-white font-semibold cursor-pointer inline-flex items-center justify-center gap-1.5">
            <Send className="w-3.5 h-3.5" /> {saving ? 'Submitting...' : 'Submit for Approval'}
          </button>
        </form>

        <div className="lg:col-span-2 m2-glass-card rounded-2xl p-4 border border-slate-700 space-y-2.5 text-xs">
          <h3 className="text-sm font-bold text-white">Activities Register ({activities.length})</h3>
          {activities.length === 0 ? (
            <p className="text-slate-400 py-8 text-center">No school activities recorded yet.</p>
          ) : (
            <div className="space-y-2 max-h-[30rem] overflow-y-auto">
              {activities.map((a) => (
                <div key={a.id} className="p-3 rounded-xl bg-slate-950/75 border border-slate-800 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-mono text-cyan-300 mr-2">{a.reference}</span>
                      <span className="font-bold text-white">{a.title}</span>
                    </div>
                    <span className={`px-2 py-0.5 rounded-full border text-[10px] font-bold capitalize ${approvalBadge(a.status)}`}>{a.status.replace('_', ' ')}</span>
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {a.activityDate} · {a.venue} · {a.category}
                    {a.estimatedBudget ? ` · Budget: ${formatMoney(a.estimatedBudget)}` : ''}
                  </div>
                  {(a.reviewedByName || a.reviewNote) && (
                    <div className="rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-[11px] text-slate-200">
                      <span className="text-cyan-300 font-semibold">Admin ({a.reviewedByName || 'Reviewer'}):</span> {a.reviewNote || a.status}
                    </div>
                  )}
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {a.status === 'approved' && (
                      <button type="button" onClick={() => void handleStatus(a.id, 'in_progress')} className="px-2.5 py-1 rounded-lg bg-blue-950 border border-blue-500/50 text-blue-300 cursor-pointer">Start</button>
                    )}
                    {(a.status === 'approved' || a.status === 'in_progress') && (
                      <button type="button" onClick={() => void handleStatus(a.id, 'completed')} className="px-2.5 py-1 rounded-lg bg-emerald-950 border border-emerald-500/50 text-emerald-300 cursor-pointer">Complete</button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// MOD-29: Operations Reports
// ============================================================================
interface OpsReportSummary {
  generatedAt: string;
  schoolName: string;
  generatedBy: string;
  inventory: { totalItems: number; totalUnits: number; totalValue: number; lowStockItems: number };
  stockMovements: { totalLogs: number; stockIn: number; stockOut: number };
  requests: { total: number; submitted: number; approved: number; fulfilled: number };
  procurement: { totalOrders: number; pendingApproval: number; totalCommittedCost: number };
  expenses: { totalRecords: number; approvedTotal: number; pendingTotal: number; monthlyBudget: number };
  maintenance: { totalTickets: number; open: number; completed: number };
  activities: { total: number; upcoming: number; completed: number };
  hostel?: { totalRooms: number; totalCapacity: number; confirmedBookings: number; revenueCollected: number };
}

interface SubmittedReportRecord {
  id: string;
  reference: string;
  title: string;
  periodLabel: string;
  notes?: string;
  status: string;
  recordedByName: string;
  reviewedByName?: string;
  reviewedAt?: string;
  reviewNote?: string;
  createdAt: string;
}

export const OperationsReportsModule: React.FC = () => {
  const { activeTenant } = useM2Core();
  const [report, setReport] = useState<OpsReportSummary | null>(null);
  const [submittedReports, setSubmittedReports] = useState<SubmittedReportRecord[]>([]);
  const [title, setTitle] = useState('Monthly Operations Summary Report');
  const [periodLabel, setPeriodLabel] = useState(() =>
    new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
  );
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await opsRequest<{ report: OpsReportSummary; submittedReports: SubmittedReportRecord[] }>(
        `/api/ops/reports?tenantId=${encodeURIComponent(activeTenant.id)}`
      );
      setReport(res.report || null);
      setSubmittedReports(res.submittedReports || []);
    } catch (err: any) {
      setError(err.message || 'Unable to generate operations report.');
    } finally {
      setLoading(false);
    }
  }, [activeTenant.id]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setNotice(null);
    try {
      const res = await opsRequest<{ submittedReport: SubmittedReportRecord }>('/api/ops/reports/submit', {
        method: 'POST',
        body: { tenantId: activeTenant.id, title, periodLabel, notes },
      });
      setSubmittedReports((prev) => [res.submittedReport, ...prev]);
      setNotes('');
      setNotice(`Report ${res.submittedReport.reference} submitted directly to School Admin for review and approval.`);
    } catch (err: any) {
      setError(err.message || 'Failed to submit operations report.');
    } finally {
      setSubmitting(false);
    }
  };

  const buildReportText = () => {
    if (!report) return '';
    return [
      `${report.schoolName} — Operations Report`,
      `Generated: ${new Date(report.generatedAt).toLocaleString()}`,
      `By: ${report.generatedBy}`,
      `Inventory: ${report.inventory.totalItems} items, ${report.inventory.totalUnits} units, Value ${formatMoney(report.inventory.totalValue)} (${report.inventory.lowStockItems} low stock)`,
      `Stock Movements: +${report.stockMovements.stockIn} IN / -${report.stockMovements.stockOut} OUT`,
      `Requests: ${report.requests.total} total (${report.requests.submitted} pending, ${report.requests.approved} approved)`,
      `Procurement: ${report.procurement.totalOrders} orders (${formatMoney(report.procurement.totalCommittedCost)})`,
      `Expenses: Approved ${formatMoney(report.expenses.approvedTotal)} | Pending ${formatMoney(report.expenses.pendingTotal)}`,
      `Maintenance: ${report.maintenance.open} open / ${report.maintenance.completed} completed`,
      `Activities: ${report.activities.upcoming} upcoming / ${report.activities.completed} completed`,
      report.hostel ? `Hostel: ${report.hostel.confirmedBookings} confirmed bookings (${formatMoney(report.hostel.revenueCollected)} revenue)` : '',
    ].filter(Boolean).join('\n');
  };

  const handleDownloadCsv = () => {
    if (!report) return;
    downloadCsvFile(`${activeTenant.code || 'school'}-operations-report.csv`, [
      ['Metric', 'Value'],
      ['School', report.schoolName],
      ['Generated At', report.generatedAt],
      ['Inventory Items', report.inventory.totalItems],
      ['Inventory Units', report.inventory.totalUnits],
      ['Inventory Value', report.inventory.totalValue],
      ['Low Stock Alerts', report.inventory.lowStockItems],
      ['Stock IN', report.stockMovements.stockIn],
      ['Stock OUT', report.stockMovements.stockOut],
      ['Requests Total', report.requests.total],
      ['Requests Pending', report.requests.submitted],
      ['Procurement Orders', report.procurement.totalOrders],
      ['Procurement Total Cost', report.procurement.totalCommittedCost],
      ['Expenses Approved', report.expenses.approvedTotal],
      ['Expenses Pending', report.expenses.pendingTotal],
      ['Maintenance Open', report.maintenance.open],
      ['Activities Upcoming', report.activities.upcoming],
      ['Hostel Bookings', report.hostel?.confirmedBookings ?? 0],
      ['Hostel Revenue', report.hostel?.revenueCollected ?? 0],
    ]);
  };

  return (
    <div className="space-y-4">
      <div className="m2-glass-card rounded-2xl p-5 border border-cyan-500/35 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <FileBarChart2 className="w-5 h-5 text-cyan-400" /> Operations Reports
          </h2>
          <p className="text-xs text-slate-300 mt-0.5">
            Consolidated operational summary across Inventory, Stock, Hostel, Requests, Procurement, Expenses, Maintenance, and Activities.
          </p>
        </div>
        <div className="flex flex-wrap gap-2 no-print">
          <button type="button" onClick={handleDownloadCsv} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-cyan-700 hover:bg-cyan-600 border border-cyan-300/60 text-xs font-semibold text-white cursor-pointer">
            <Download className="w-3.5 h-3.5" /> CSV
          </button>
          <button type="button" onClick={() => downloadTextFile(`${activeTenant.code || 'school'}-operations-report.txt`, buildReportText())} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-700 text-xs text-slate-200 cursor-pointer">
            <Download className="w-3.5 h-3.5" /> Text
          </button>
          <button type="button" onClick={() => void shareRecordText(`${activeTenant.name} Operations Report`, buildReportText())} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-700 text-xs text-slate-200 cursor-pointer">
            <Share2 className="w-3.5 h-3.5" /> Share
          </button>
          <a href={buildWhatsAppHref('', buildReportText())} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-950 border border-emerald-500/45 text-xs text-emerald-300 font-semibold">
            WhatsApp
          </a>
          <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-700 text-xs text-slate-200 cursor-pointer">
            <Printer className="w-3.5 h-3.5" /> Print
          </button>
        </div>
      </div>

      {error && <div className="rounded-xl bg-rose-950/75 border border-rose-500/50 px-4 py-2 text-xs text-rose-200">{error}</div>}
      {notice && <div className="rounded-xl bg-emerald-950/75 border border-emerald-500/50 px-4 py-2 text-xs text-emerald-200">{notice}</div>}

      {loading || !report ? (
        <div className="m2-glass-card rounded-2xl p-8 text-center text-xs text-slate-400">Generating report...</div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div className="m2-glass-card rounded-xl p-3.5 border border-slate-700">
            <div className="text-slate-400">Inventory Value</div>
            <div className="text-lg font-bold text-white">{formatMoney(report.inventory.totalValue)}</div>
            <div className="text-[11px] text-slate-400">{report.inventory.totalItems} items · {report.inventory.lowStockItems} low</div>
          </div>
          <div className="m2-glass-card rounded-xl p-3.5 border border-slate-700">
            <div className="text-slate-400">Stock Movements</div>
            <div className="text-lg font-bold text-cyan-300">+{report.stockMovements.stockIn} / -{report.stockMovements.stockOut}</div>
            <div className="text-[11px] text-slate-400">{report.stockMovements.totalLogs} logs</div>
          </div>
          <div className="m2-glass-card rounded-xl p-3.5 border border-slate-700">
            <div className="text-slate-400">Expenses (Approved)</div>
            <div className="text-lg font-bold text-emerald-300">{formatMoney(report.expenses.approvedTotal)}</div>
            <div className="text-[11px] text-amber-300">Pending: {formatMoney(report.expenses.pendingTotal)}</div>
          </div>
          <div className="m2-glass-card rounded-xl p-3.5 border border-slate-700">
            <div className="text-slate-400">Hostel Revenue</div>
            <div className="text-lg font-bold text-sky-300">{formatMoney(report.hostel?.revenueCollected ?? 0)}</div>
            <div className="text-[11px] text-slate-400">{report.hostel?.confirmedBookings ?? 0} confirmed bookings</div>
          </div>
          <div className="m2-glass-card rounded-xl p-3.5 border border-slate-700">
            <div className="text-slate-400">Requests</div>
            <div className="text-lg font-bold text-white">{report.requests.total}</div>
            <div className="text-[11px] text-amber-300">{report.requests.submitted} pending</div>
          </div>
          <div className="m2-glass-card rounded-xl p-3.5 border border-slate-700">
            <div className="text-slate-400">Procurement</div>
            <div className="text-lg font-bold text-violet-300">{formatMoney(report.procurement.totalCommittedCost)}</div>
            <div className="text-[11px] text-slate-400">{report.procurement.totalOrders} orders</div>
          </div>
          <div className="m2-glass-card rounded-xl p-3.5 border border-slate-700">
            <div className="text-slate-400">Maintenance</div>
            <div className="text-lg font-bold text-orange-300">{report.maintenance.open} open</div>
            <div className="text-[11px] text-slate-400">{report.maintenance.completed} completed</div>
          </div>
          <div className="m2-glass-card rounded-xl p-3.5 border border-slate-700">
            <div className="text-slate-400">School Activities</div>
            <div className="text-lg font-bold text-emerald-300">{report.activities.upcoming} upcoming</div>
            <div className="text-[11px] text-slate-400">{report.activities.completed} completed</div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 no-print">
        <form onSubmit={handleSubmitReport} className="m2-glass-card rounded-2xl p-4 border border-cyan-500/30 space-y-2.5 text-xs">
          <h3 className="text-sm font-bold text-white">Submit Official Report to School Admin</h3>
          <input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Report title" className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white" />
          <input required value={periodLabel} onChange={(e) => setPeriodLabel(e.target.value)} placeholder="Reporting period" className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white" />
          <textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Executive remarks for School Admin..." className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white" />
          <button type="submit" disabled={submitting} className="w-full py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 border border-cyan-300/70 text-white font-semibold cursor-pointer inline-flex items-center justify-center gap-1.5">
            <Send className="w-3.5 h-3.5" /> {submitting ? 'Submitting...' : 'Submit Report to School Admin'}
          </button>
        </form>

        <div className="lg:col-span-2 m2-glass-card rounded-2xl p-4 border border-slate-700 space-y-2.5 text-xs">
          <h3 className="text-sm font-bold text-white">Submitted Reports History ({submittedReports.length})</h3>
          {submittedReports.length === 0 ? (
            <p className="text-slate-400 py-8 text-center">No formal reports submitted to School Admin yet.</p>
          ) : (
            <div className="space-y-2 max-h-80 overflow-y-auto">
              {submittedReports.map((rp) => (
                <div key={rp.id} className="p-3 rounded-xl bg-slate-950/75 border border-slate-800 space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-mono text-cyan-300 mr-2">{rp.reference}</span>
                      <span className="font-bold text-white">{rp.title}</span>
                    </div>
                    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-bold capitalize ${approvalBadge(rp.status)}`}>
                      <CheckCircle2 className="w-3 h-3" /> {rp.status}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-400">
                    Period: {rp.periodLabel} · Submitted {new Date(rp.createdAt).toLocaleString()}
                  </div>
                  {(rp.reviewedByName || rp.reviewNote) && (
                    <div className="rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-[11px] text-slate-200">
                      <span className="text-cyan-300 font-semibold">Admin ({rp.reviewedByName || 'Reviewer'}):</span> {rp.reviewNote || rp.status}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
