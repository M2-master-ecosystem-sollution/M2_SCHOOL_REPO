/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * MOD-22: Inventory & School Store (Reassigned to SCHOOL_OOS; Delete oversight reserved for School Admin)
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, ArrowDownCircle, ArrowUpCircle, Package, Plus, Trash2 } from 'lucide-react';
import { useM2Core } from '../../hooks/useM2Core';
import { formatMoney, opsRequest } from '../../lib/ops-api';

interface InventoryItem {
  id: string;
  reference: string;
  name: string;
  category: string;
  quantity: number;
  minStock: number;
  unitValue: number;
  condition: string;
  location: string;
  onBehalfOfName?: string;
  department?: string;
  updatedAt: string;
}

interface InventoryLog {
  id: string;
  itemName: string;
  action: 'in' | 'out' | 'created';
  quantityDelta: number;
  resultingQuantity: number;
  reason: string;
  onBehalfOfName?: string;
  department?: string;
  actorName: string;
  createdAt: string;
}

const CATEGORIES = ['Furniture', 'Electronics', 'Lab Equipment', 'Textbooks', 'Uniforms', 'Sports', 'Stationery', 'Other'];
const CONDITIONS = ['New', 'Good', 'Fair', 'Needs Repair'];

export const InventoryModule: React.FC = () => {
  const { activeTenant, userSession } = useM2Core();
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [logs, setLogs] = useState<InventoryLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [name, setName] = useState('');
  const [category, setCategory] = useState('Furniture');
  const [quantity, setQuantity] = useState('10');
  const [minStock, setMinStock] = useState('5');
  const [unitValue, setUnitValue] = useState('');
  const [condition, setCondition] = useState('Good');
  const [location, setLocation] = useState('Main Store');
  const [onBehalfOfName, setOnBehalfOfName] = useState('');
  const [department, setDepartment] = useState('');
  const isSchoolAdmin = userSession?.role === 'school_admin';

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await opsRequest<{ items: InventoryItem[]; logs: InventoryLog[] }>(
        `/api/ops/inventory?tenantId=${encodeURIComponent(activeTenant.id)}`
      );
      setItems(data.items || []);
      setLogs(data.logs || []);
    } catch (err: any) {
      setError(err.message || 'Failed to load inventory.');
    } finally {
      setLoading(false);
    }
  }, [activeTenant.id]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const lowStockCount = useMemo(() => items.filter((i) => i.quantity <= i.minStock).length, [items]);
  const totalValue = useMemo(() => items.reduce((s, i) => s + i.quantity * i.unitValue, 0), [items]);
  const totalUnits = useMemo(() => items.reduce((s, i) => s + i.quantity, 0), [items]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const res = await opsRequest<{ item: InventoryItem }>('/api/ops/inventory', {
        method: 'POST',
        body: {
          tenantId: activeTenant.id,
          name,
          category,
          quantity: Number(quantity),
          minStock: Number(minStock),
          unitValue: Number(unitValue) || 0,
          condition,
          location,
          onBehalfOfName: onBehalfOfName.trim() || undefined,
          department: department.trim() || undefined,
        },
      });
      setItems((prev) => [res.item, ...prev]);
      setName('');
      setUnitValue('');
      setOnBehalfOfName('');
      setDepartment('');
      void loadData();
    } catch (err: any) {
      setError(err.message || 'Failed to register item.');
    } finally {
      setSaving(false);
    }
  };

  const handleAdjust = async (item: InventoryItem, action: 'in' | 'out') => {
    try {
      const res = await opsRequest<{ item: InventoryItem; log: InventoryLog }>(
        `/api/ops/inventory/${item.id}/adjust`,
        {
          method: 'POST',
          body: {
            tenantId: activeTenant.id,
            action,
            quantity: 1,
            reason: action === 'in' ? 'Restocked' : 'Issued from store',
            onBehalfOfName: onBehalfOfName.trim() || undefined,
            department: department.trim() || undefined,
          },
        }
      );
      setItems((prev) => prev.map((i) => (i.id === item.id ? res.item : i)));
      setLogs((prev) => [res.log, ...prev]);
    } catch (err: any) {
      setError(err.message || 'Failed to adjust stock.');
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await opsRequest(`/api/ops/inventory/${id}?tenantId=${encodeURIComponent(activeTenant.id)}`, {
        method: 'DELETE',
      });
      setItems((prev) => prev.filter((i) => i.id !== id));
    } catch (err: any) {
      setError(err.message || 'Failed to delete item.');
    }
  };

  if (userSession?.role !== 'school_admin' && userSession?.role !== 'school_oos') {
    return (
      <div className="m2-glass-card rounded-2xl p-6 text-center text-rose-300 border border-rose-500/40">
        Access Restricted: Inventory &amp; School Store is restricted to School Admin and School OOS.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="m2-glass-card rounded-2xl p-4 sm:p-5 border border-blue-500/30">
        <h2 className="text-lg font-bold text-white flex items-center gap-2">
          <Package className="w-5 h-5 text-cyan-400" />
          Inventory &amp; School Store
        </h2>
        <p className="text-xs text-slate-300 mt-0.5">
          Track furniture, computers, lab tools, textbooks, uniforms, and stock alerts for {activeTenant.name}.
        </p>
      </div>

      {error && (
        <div className="rounded-xl bg-rose-950/70 border border-rose-500/50 px-4 py-2.5 text-xs text-rose-200">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="m2-glass-card rounded-2xl p-4 border border-cyan-500/30">
          <div className="text-xs text-slate-400">Total Stock Units</div>
          <div className="text-xl font-bold text-cyan-300 mt-1">{totalUnits.toLocaleString()}</div>
          <div className="text-[11px] text-slate-400">{items.length} unique items</div>
        </div>
        <div className="m2-glass-card rounded-2xl p-4 border border-emerald-500/30">
          <div className="text-xs text-slate-400">Estimated Asset Value</div>
          <div className="text-xl font-bold text-emerald-300 mt-1">{formatMoney(totalValue)}</div>
        </div>
        <div className="m2-glass-card rounded-2xl p-4 border border-amber-500/30">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Low-Stock Alerts</span>
            <AlertTriangle className="w-4 h-4 text-amber-400" />
          </div>
          <div className="text-xl font-bold text-amber-300 mt-1">{lowStockCount}</div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <form onSubmit={handleAdd} className="m2-glass-card rounded-2xl p-4 border border-slate-700/70 space-y-3">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Plus className="w-4 h-4 text-cyan-400" /> Add Store Item
          </h3>
          <input
            required
            placeholder="Item name (e.g. Student Desk)"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full px-3 py-2 rounded-xl bg-slate-950/80 border border-slate-700 text-xs text-white"
          />
          <div className="grid grid-cols-2 gap-2">
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="px-2.5 py-2 rounded-xl bg-slate-950/80 border border-slate-700 text-xs text-white"
            >
              {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            <select
              value={condition}
              onChange={(e) => setCondition(e.target.value)}
              className="px-2.5 py-2 rounded-xl bg-slate-950/80 border border-slate-700 text-xs text-white"
            >
              {CONDITIONS.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input
              type="number"
              min={0}
              placeholder="Quantity"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              className="px-3 py-2 rounded-xl bg-slate-950/80 border border-slate-700 text-xs text-white"
            />
            <input
              type="number"
              min={0}
              placeholder="Alert Min Stock"
              value={minStock}
              onChange={(e) => setMinStock(e.target.value)}
              className="px-3 py-2 rounded-xl bg-slate-950/80 border border-slate-700 text-xs text-white"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input
              type="number"
              min={0}
              placeholder="Unit Value"
              value={unitValue}
              onChange={(e) => setUnitValue(e.target.value)}
              className="px-3 py-2 rounded-xl bg-slate-950/80 border border-slate-700 text-xs text-white"
            />
            <input
              placeholder="Location"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              className="px-3 py-2 rounded-xl bg-slate-950/80 border border-slate-700 text-xs text-white"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input
              placeholder="On behalf of (Staff)"
              value={onBehalfOfName}
              onChange={(e) => setOnBehalfOfName(e.target.value)}
              className="px-3 py-2 rounded-xl bg-slate-950/80 border border-slate-700 text-xs text-white"
            />
            <input
              placeholder="Department"
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              className="px-3 py-2 rounded-xl bg-slate-950/80 border border-slate-700 text-xs text-white"
            />
          </div>
          <button
            type="submit"
            disabled={saving}
            className="w-full py-2 rounded-xl bg-blue-600 hover:bg-blue-500 border-2 border-blue-300/70 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
          >
            {saving ? 'Adding...' : 'Register Inventory Item'}
          </button>
        </form>

        <div className="lg:col-span-2 space-y-4">
          <div className="m2-glass-card rounded-2xl p-4 border border-slate-700/70 space-y-3">
            <h3 className="text-sm font-bold text-white">Store Stock List ({items.length})</h3>
            {loading ? (
              <div className="py-8 text-center text-xs text-slate-400">Loading store records...</div>
            ) : items.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400">No inventory items registered yet.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="text-slate-400 border-b border-slate-800">
                    <tr>
                      <th className="py-2 pr-3">Item</th>
                      <th className="py-2 pr-3">Location</th>
                      <th className="py-2 pr-3">Qty</th>
                      <th className="py-2 pr-3 text-right">Value</th>
                      <th className="py-2 text-right">Stock Move</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {items.map((item) => {
                      const isLow = item.quantity <= item.minStock;
                      return (
                        <tr key={item.id} className="hover:bg-slate-900/40">
                          <td className="py-2.5 pr-3">
                            <div className="font-semibold text-white">{item.name}</div>
                            <div className="text-[11px] text-slate-400">
                              {item.reference} · {item.category} · {item.condition}
                            </div>
                          </td>
                          <td className="py-2.5 pr-3 text-slate-300">{item.location}</td>
                          <td className={`py-2.5 pr-3 font-bold ${isLow ? 'text-amber-300' : 'text-emerald-300'}`}>
                            {item.quantity} {isLow ? '(Low)' : ''}
                          </td>
                          <td className="py-2.5 pr-3 text-right text-slate-200 whitespace-nowrap">
                            {formatMoney(item.quantity * item.unitValue)}
                          </td>
                          <td className="py-2.5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleAdjust(item, 'in')}
                                title="Stock In (+1)"
                                className="p-1.5 rounded-lg bg-emerald-950 hover:bg-emerald-900 border border-emerald-500/50 text-emerald-300 cursor-pointer"
                              >
                                <ArrowUpCircle className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleAdjust(item, 'out')}
                                title="Stock Out (-1)"
                                className="p-1.5 rounded-lg bg-amber-950 hover:bg-amber-900 border border-amber-500/50 text-amber-300 cursor-pointer"
                              >
                                <ArrowDownCircle className="w-3.5 h-3.5" />
                              </button>
                              {isSchoolAdmin && (
                                <button
                                  type="button"
                                  onClick={() => handleDelete(item.id)}
                                  title="Remove Item"
                                  className="p-1.5 rounded-lg bg-slate-900 hover:bg-rose-950 border border-slate-700 text-slate-300 hover:text-rose-300 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {logs.length > 0 && (
            <div className="m2-glass-card rounded-2xl p-4 border border-slate-700/70 space-y-2">
              <h3 className="text-xs font-bold text-slate-300 uppercase tracking-wide">Recent Stock Movements</h3>
              <div className="space-y-1.5 max-h-44 overflow-y-auto">
                {logs.slice(0, 12).map((l) => (
                  <div key={l.id} className="flex items-center justify-between text-xs px-3 py-1.5 rounded-lg bg-slate-950/60 border border-slate-800">
                    <span className="text-slate-200 truncate">
                      <span className={l.quantityDelta >= 0 ? 'text-emerald-300 font-bold' : 'text-amber-300 font-bold'}>
                        {l.quantityDelta >= 0 ? `+${l.quantityDelta}` : l.quantityDelta}
                      </span>{' '}
                      {l.itemName} · <span className="text-slate-400">{l.reason}</span>
                      {l.onBehalfOfName || l.department ? (
                        <span className="text-cyan-300/90"> ({l.onBehalfOfName || 'N/A'}{l.department ? ` / ${l.department}` : ''})</span>
                      ) : null}
                    </span>
                    <span className="text-[11px] text-slate-400 shrink-0 ml-2">Bal: {l.resultingQuantity}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
