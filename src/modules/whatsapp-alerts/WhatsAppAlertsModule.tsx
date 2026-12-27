/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * MOD-21: WhatsApp Alerts Hub (Visible to ALL roles)
 */

import React, { useCallback, useEffect, useState } from 'react';
import { Copy, ExternalLink, MessageCircle, Send } from 'lucide-react';
import { useM2Core } from '../../hooks/useM2Core';
import { buildWhatsAppHref, opsRequest } from '../../lib/ops-api';

interface WhatsAppLog {
  id: string;
  reference: string;
  recipientName: string;
  recipientPhone: string;
  recipientRole: string;
  category: string;
  message: string;
  sentByName: string;
  sentByRole: string;
  createdAt: string;
}

const TEMPLATES: Array<{ label: string; category: string; text: (school: string) => string }> = [
  {
    label: 'Absence Alert',
    category: 'Absence Alert',
    text: (s) => `Assalamu Alaikum / Hello from ${s}. We noticed your child was absent today. Please contact the school office if assistance is needed.`,
  },
  {
    label: 'Fee Reminder',
    category: 'Fee Reminder',
    text: (s) => `Friendly reminder from ${s}: Term school fees balance is due. Please complete payment and keep your M2 receipt.`,
  },
  {
    label: 'Result Published',
    category: 'Result Published',
    text: (s) => `Good news from ${s}! Term examination results have been published. Please check the M2 Schools portal.`,
  },
  {
    label: 'Announcement',
    category: 'Announcement',
    text: (s) => `Official notice from ${s}: Please note there is an important school update. Check your dashboard for full details.`,
  },
];

export const WhatsAppAlertsModule: React.FC = () => {
  const { activeTenant, userSession } = useM2Core();
  const [logs, setLogs] = useState<WhatsAppLog[]>([]);
  const [schoolPhone, setSchoolPhone] = useState('');
  const [schoolName, setSchoolName] = useState(activeTenant.name);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [recipientName, setRecipientName] = useState('');
  const [recipientPhone, setRecipientPhone] = useState('');
  const [recipientRole, setRecipientRole] = useState(
    userSession?.role === 'student' ? 'School Office' : 'Parent / Guardian'
  );
  const [category, setCategory] = useState('Announcement');
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await opsRequest<{ logs: WhatsAppLog[]; schoolPhone: string; schoolName: string }>(
        `/api/ops/whatsapp?tenantId=${encodeURIComponent(activeTenant.id)}`
      );
      setLogs(data.logs || []);
      setSchoolPhone(data.schoolPhone || '');
      setSchoolName(data.schoolName || activeTenant.name);
      if (userSession?.role === 'student' && data.schoolPhone && !recipientPhone) {
        setRecipientName(data.schoolName || activeTenant.name);
        setRecipientPhone(data.schoolPhone);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load WhatsApp alerts.');
    } finally {
      setLoading(false);
    }
  }, [activeTenant.id, activeTenant.name, userSession?.role]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const res = await opsRequest<{ log: WhatsAppLog }>('/api/ops/whatsapp', {
        method: 'POST',
        body: {
          tenantId: activeTenant.id,
          recipientName,
          recipientPhone,
          recipientRole,
          category,
          message,
        },
      });
      setLogs((prev) => [res.log, ...prev]);
      setMessage('');
    } catch (err: any) {
      setError(err.message || 'Failed to prepare alert.');
    } finally {
      setSaving(false);
    }
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1500);
    } catch {
      // ignore clipboard errors
    }
  };

  const previewHref = buildWhatsAppHref(recipientPhone, message);

  return (
    <div className="space-y-4">
      <div className="m2-glass-card rounded-2xl p-4 sm:p-5 border border-emerald-500/30 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <MessageCircle className="w-5 h-5 text-emerald-400" />
            WhatsApp Alerts Hub
          </h2>
          <p className="text-xs text-slate-300 mt-0.5">
            Prepare, log, and send instant WhatsApp alerts using templates across all roles for {schoolName}.
          </p>
        </div>
        {schoolPhone && (
          <a
            href={buildWhatsAppHref(schoolPhone, `Hello ${schoolName}, inquiry from ${userSession?.fullName || 'user'}.`)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-600 border-2 border-emerald-300/70 text-white text-xs font-bold shrink-0"
          >
            <ExternalLink className="w-3.5 h-3.5" /> Open School WhatsApp
          </a>
        )}
      </div>

      {error && (
        <div className="rounded-xl bg-rose-950/70 border border-rose-500/50 px-4 py-2.5 text-xs text-rose-200">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <form onSubmit={handleSave} className="m2-glass-card rounded-2xl p-4 border border-slate-700/70 space-y-3">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Send className="w-4 h-4 text-emerald-400" /> Compose WhatsApp Alert
          </h3>
          <div className="flex flex-wrap gap-1.5">
            {TEMPLATES.map((tpl) => (
              <button
                key={tpl.label}
                type="button"
                onClick={() => {
                  setCategory(tpl.category);
                  setMessage(tpl.text(schoolName));
                }}
                className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-emerald-500/40 text-emerald-200 text-[11px] cursor-pointer"
              >
                {tpl.label}
              </button>
            ))}
          </div>
          <input
            required
            placeholder="Recipient Name"
            value={recipientName}
            onChange={(e) => setRecipientName(e.target.value)}
            className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              placeholder="Phone (e.g. 08012345678)"
              value={recipientPhone}
              onChange={(e) => setRecipientPhone(e.target.value)}
              className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
            />
            <select
              value={recipientRole}
              onChange={(e) => setRecipientRole(e.target.value)}
              className="px-2.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
            >
              <option>Parent / Guardian</option>
              <option>All Students</option>
              <option>Teachers</option>
              <option>School Office</option>
            </select>
          </div>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="w-full px-2.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
          >
            <option>Absence Alert</option>
            <option>Fee Reminder</option>
            <option>Result Published</option>
            <option>Announcement</option>
            <option>Hostel Receipt</option>
            <option>General</option>
          </select>
          <textarea
            required
            rows={4}
            placeholder="Type your WhatsApp alert message..."
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
          />
          <div className="grid grid-cols-2 gap-2">
            <button
              type="submit"
              disabled={saving}
              className="py-2 rounded-xl bg-blue-600 hover:bg-blue-500 border-2 border-blue-300/70 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
            >
              {saving ? 'Saving...' : 'Save Alert'}
            </button>
            <a
              href={previewHref}
              target="_blank"
              rel="noopener noreferrer"
              className="py-2 rounded-xl bg-emerald-700 hover:bg-emerald-600 border-2 border-emerald-300/70 text-white text-xs font-bold text-center inline-flex items-center justify-center gap-1"
            >
              <ExternalLink className="w-3.5 h-3.5" /> Send Now
            </a>
          </div>
        </form>

        <div className="lg:col-span-2 m2-glass-card rounded-2xl p-4 border border-slate-700/70 space-y-3">
          <h3 className="text-sm font-bold text-white">Alert Dispatch Log ({logs.length})</h3>
          {loading ? (
            <div className="py-10 text-center text-xs text-slate-400">Loading WhatsApp logs...</div>
          ) : logs.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-400">
              No WhatsApp alerts logged yet. Choose a template and compose your first message.
            </div>
          ) : (
            <div className="space-y-2.5">
              {logs.map((log) => (
                <div key={log.id} className="rounded-xl bg-slate-950/75 border border-slate-700/80 p-3.5 space-y-2">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="text-xs font-bold text-white">
                        {log.recipientName} <span className="text-emerald-300">· {log.category}</span>
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {log.reference} · {log.recipientPhone || 'No phone'} · By {log.sentByName}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleCopy(log.id, log.message)}
                        className="px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-600 text-[11px] text-slate-200 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Copy className="w-3 h-3" /> {copiedId === log.id ? 'Copied' : 'Copy'}
                      </button>
                      <a
                        href={buildWhatsAppHref(log.recipientPhone, log.message)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2.5 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-600 border border-emerald-400/60 text-[11px] text-white font-semibold"
                      >
                        WhatsApp
                      </a>
                    </div>
                  </div>
                  <p className="text-xs text-slate-200 whitespace-pre-wrap">{log.message}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
