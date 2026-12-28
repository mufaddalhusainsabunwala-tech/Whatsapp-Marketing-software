import { useState, useMemo } from 'react';
import { RefreshCw, Download, ChevronRight, X } from 'lucide-react';
import type { Campaign, CampaignRecipient, MessageLog } from '../types';
import { formatRelativeDate, sanitizeCsvCell } from '../utils/phone';
import { StatusText } from './StatusText';

interface ReportsViewProps {
  campaigns: Campaign[];
  messageLogs: MessageLog[];
  onLoadRecipients: (campaignId: string) => Promise<CampaignRecipient[]>;
  onSyncWebhooks: () => Promise<number>;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
}

export function ReportsView({
  campaigns,
  messageLogs,
  onLoadRecipients,
  onSyncWebhooks,
  onNotify,
}: ReportsViewProps) {
  const [activeTab, setActiveTab] = useState<'campaigns' | 'logs'>('campaigns');
  const [selectedCampaign, setSelectedCampaign] = useState<Campaign | null>(null);
  const [recipients, setRecipients] = useState<CampaignRecipient[]>([]);
  const [loadingRecipients, setLoadingRecipients] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [recipientFilter, setRecipientFilter] = useState('all');

  async function openCampaignReport(campaign: Campaign) {
    setSelectedCampaign(campaign);
    setRecipientFilter('all');
    setLoadingRecipients(true);
    try {
      const rows = await onLoadRecipients(campaign.id);
      setRecipients(rows);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to load recipients.');
    } finally {
      setLoadingRecipients(false);
    }
  }

  async function handleSync() {
    setSyncing(true);
    try {
      const count = await onSyncWebhooks();
      onNotify(
        count > 0 ? 'success' : 'info',
        count > 0
          ? `Applied ${count} webhook delivery/read updates.`
          : 'No new webhook status updates queued.'
      );
      if (selectedCampaign) {
        const refreshed = await onLoadRecipients(selectedCampaign.id);
        setRecipients(refreshed);
      }
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Webhook sync failed.');
    } finally {
      setSyncing(false);
    }
  }

  const filteredRecipients = useMemo(
    () =>
      recipients.filter((r) =>
        recipientFilter === 'all' ? true : r.status === recipientFilter
      ),
    [recipients, recipientFilter]
  );

  function exportRecipientsCsv() {
    if (!selectedCampaign) return;
    const header = ['Contact Name', 'Phone', 'Status', 'Message ID', 'Attempts', 'Error Code', 'Error Message'].join(',');
    const lines = filteredRecipients.map((r) =>
      [
        sanitizeCsvCell(r.contactName),
        sanitizeCsvCell(r.phone),
        sanitizeCsvCell(r.status),
        sanitizeCsvCell(r.wamid),
        sanitizeCsvCell(String(r.attempts)),
        sanitizeCsvCell(r.errorCode),
        sanitizeCsvCell(r.errorMessage),
      ].join(',')
    );
    const blob = new Blob([[header, ...lines].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${selectedCampaign.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-report.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Campaign Reports
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Inspect campaign performance, recipient-level delivery states, and webhook events.
          </p>
        </div>

        <button
          type="button"
          disabled={syncing}
          onClick={() => void handleSync()}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-60 cursor-pointer whitespace-nowrap"
        >
          <RefreshCw className={`w-4 h-4 ${syncing ? 'animate-spin' : ''}`} />
          Sync Webhook Updates
        </button>
      </div>

      <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
        <button
          type="button"
          onClick={() => setActiveTab('campaigns')}
          className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
            activeTab === 'campaigns'
              ? 'bg-white text-slate-900 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Campaign Summary
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('logs')}
          className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
            activeTab === 'logs'
              ? 'bg-white text-slate-900 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Message Logs
        </button>
      </div>

      {activeTab === 'campaigns' ? (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[12px] font-medium text-slate-500">
                  <th className="py-3 px-6">Campaign Name</th>
                  <th className="py-3 px-4">Template</th>
                  <th className="py-3 px-4 text-right">Recipients</th>
                  <th className="py-3 px-4 text-right">Sent</th>
                  <th className="py-3 px-4 text-right">Delivered</th>
                  <th className="py-3 px-4 text-right">Read</th>
                  <th className="py-3 px-4 text-right">Failed</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-6 text-right">Date</th>
                  <th className="py-3 px-4" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {campaigns.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="py-12 text-center text-sm text-slate-500">
                      No campaigns recorded yet.
                    </td>
                  </tr>
                ) : (
                  campaigns.map((c) => (
                    <tr
                      key={c.id}
                      onClick={() => void openCampaignReport(c)}
                      className="hover:bg-slate-50 cursor-pointer transition-colors"
                    >
                      <td className="py-3.5 px-6 font-medium text-slate-900 whitespace-nowrap">
                        {c.name}
                      </td>
                      <td className="py-3.5 px-4 text-slate-600 whitespace-nowrap">
                        {c.templateName}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-700">
                        {c.totalRecipients}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-blue-700">
                        {c.sentCount}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-emerald-700">
                        {c.deliveredCount}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-violet-700">
                        {c.readCount}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-red-700">
                        {c.failedCount}
                      </td>
                      <td className="py-3.5 px-4">
                        <StatusText status={c.status} />
                      </td>
                      <td className="py-3.5 px-6 text-right text-xs text-slate-500 whitespace-nowrap tabular-nums">
                        {formatRelativeDate(c.createdAt)}
                      </td>
                      <td className="py-3.5 px-4 text-slate-400">
                        <ChevronRight className="w-4 h-4" />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[12px] font-medium text-slate-500">
                  <th className="py-3 px-6">Phone</th>
                  <th className="py-3 px-4">Campaign</th>
                  <th className="py-3 px-4">Event</th>
                  <th className="py-3 px-4">Detail</th>
                  <th className="py-3 px-6 text-right">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {messageLogs.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-12 text-center text-sm text-slate-500">
                      No dispatch or webhook events logged yet.
                    </td>
                  </tr>
                ) : (
                  messageLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-6 font-mono text-xs text-slate-700 whitespace-nowrap">
                        {log.phone}
                      </td>
                      <td className="py-3 px-4 text-slate-700 whitespace-nowrap">
                        {log.campaignName || '—'}
                      </td>
                      <td className="py-3 px-4">
                        <StatusText status={log.event} />
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 max-w-md truncate">
                        {log.detail}
                      </td>
                      <td className="py-3 px-6 text-right text-xs text-slate-500 whitespace-nowrap tabular-nums">
                        {formatRelativeDate(log.createdAt)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Recipient Detail Slide-Over / Modal */}
      {selectedCampaign && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 flex justify-end"
          onClick={() => setSelectedCampaign(null)}
        >
          <div
            className="bg-white w-full max-w-3xl h-full flex flex-col shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-5 border-b border-slate-200 flex items-start justify-between gap-4">
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900">
                  {selectedCampaign.name}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                  {selectedCampaign.templateName} · {selectedCampaign.totalRecipients} recipients ·{' '}
                  {formatRelativeDate(selectedCampaign.createdAt)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCampaign(null)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="px-6 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
                {['all', 'sent', 'delivered', 'read', 'failed', 'skipped_opt_out', 'demo_simulated'].map(
                  (st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setRecipientFilter(st)}
                      className={`px-2.5 py-1 text-xs font-medium rounded-md capitalize whitespace-nowrap cursor-pointer ${
                        recipientFilter === st
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {st.replace(/_/g, ' ')}
                    </button>
                  )
                )}
              </div>

              <button
                type="button"
                onClick={exportRecipientsCsv}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Export CSV
              </button>
            </div>

            <div className="flex-1 overflow-y-auto">
              {loadingRecipients ? (
                <div className="p-10 text-center text-sm text-slate-500">
                  Loading recipient statuses...
                </div>
              ) : filteredRecipients.length === 0 ? (
                <div className="p-10 text-center text-sm text-slate-500">
                  No recipients match this status filter.
                </div>
              ) : (
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70 text-[12px] font-medium text-slate-500 sticky top-0">
                      <th className="py-2.5 px-6">Recipient</th>
                      <th className="py-2.5 px-4">Status</th>
                      <th className="py-2.5 px-4">Message ID</th>
                      <th className="py-2.5 px-6">Error / Notes</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {filteredRecipients.map((r) => (
                      <tr key={r.id}>
                        <td className="py-3 px-6">
                          <p className="font-medium text-slate-900">{r.contactName || '—'}</p>
                          <p className="font-mono text-xs text-slate-500">{r.phone}</p>
                        </td>
                        <td className="py-3 px-4">
                          <StatusText status={r.status} />
                        </td>
                        <td className="py-3 px-4 font-mono text-[11px] text-slate-500 max-w-[160px] truncate">
                          {r.wamid || '—'}
                        </td>
                        <td className="py-3 px-6 text-xs text-red-700 max-w-[200px] break-words">
                          {r.errorMessage ? `${r.errorCode ? `${r.errorCode}: ` : ''}${r.errorMessage}` : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
