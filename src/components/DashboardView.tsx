import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import {
  FilePlus2,
  Megaphone,
  ArrowRight,
  Sparkles,
  KeyRound,
} from 'lucide-react';
import type { Campaign, Contact, NavSection, WhatsappTemplate } from '../types';
import { StatusText } from './StatusText';
import { formatRelativeDate } from '../utils/phone';

interface DashboardViewProps {
  templates: WhatsappTemplate[];
  campaigns: Campaign[];
  contacts: Contact[];
  apiMode: 'live' | 'demo';
  onNavigate: (section: NavSection) => void;
  onLoadStarterData: () => Promise<void>;
  seeding: boolean;
}

export function DashboardView({
  templates,
  campaigns,
  contacts,
  apiMode,
  onNavigate,
  onLoadStarterData,
  seeding,
}: DashboardViewProps) {
  const totalTemplates = templates.length;
  const totalCampaigns = campaigns.length;
  const totalContacts = contacts.length;
  const messagesSent = campaigns.reduce((acc, c) => acc + (c.sentCount || 0), 0);
  const messagesDelivered = campaigns.reduce((acc, c) => acc + (c.deliveredCount || 0), 0);
  const messagesFailed = campaigns.reduce((acc, c) => acc + (c.failedCount || 0), 0);
  const messagesRead = campaigns.reduce((acc, c) => acc + (c.readCount || 0), 0);

  const optedInCount = contacts.filter((c) => c.optInStatus === 'opted_in').length;
  const approvedTemplates = templates.filter((t) => t.status === 'approved').length;

  const stats = [
    { label: 'Total Templates', value: totalTemplates, sub: `${approvedTemplates} approved` },
    { label: 'Total Campaigns', value: totalCampaigns, sub: `${campaigns.filter((c) => c.status === 'sending').length} active` },
    { label: 'Total Contacts', value: totalContacts, sub: `${optedInCount} opted in` },
    { label: 'Messages Sent', value: messagesSent, sub: apiMode === 'live' ? 'Cloud API' : 'Includes demos' },
    { label: 'Messages Delivered', value: messagesDelivered, sub: messagesSent > 0 ? `${Math.round((messagesDelivered / messagesSent) * 100)}% of sent` : 'No sends yet' },
    { label: 'Messages Read', value: messagesRead, sub: messagesDelivered > 0 ? `${Math.round((messagesRead / messagesDelivered) * 100)}% read rate` : 'Via webhooks' },
    { label: 'Messages Failed', value: messagesFailed, sub: messagesSent > 0 ? `${Math.round((messagesFailed / messagesSent) * 100)}% failure` : 'Zero failures' },
  ];

  const campaignChartData = campaigns.slice(0, 6).reverse().map((c) => ({
    name: c.name.length > 14 ? `${c.name.slice(0, 14)}…` : c.name,
    Sent: c.sentCount,
    Delivered: c.deliveredCount,
    Read: c.readCount,
    Failed: c.failedCount,
  }));

  const templateStatusData = [
    { name: 'Approved', value: templates.filter((t) => t.status === 'approved').length, color: '#059669' },
    { name: 'Pending', value: templates.filter((t) => t.status === 'pending').length, color: '#d97706' },
    { name: 'Draft', value: templates.filter((t) => t.status === 'draft').length, color: '#64748b' },
    { name: 'Rejected', value: templates.filter((t) => t.status === 'rejected').length, color: '#dc2626' },
  ].filter((d) => d.value > 0);

  return (
    <div className="space-y-8">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Dashboard
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Monitor template approvals, audience consent, and campaign delivery performance.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onNavigate('create-template')}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap cursor-pointer"
          >
            <FilePlus2 className="w-4 h-4" />
            Create Template
          </button>
          <button
            type="button"
            onClick={() => onNavigate('campaigns')}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-violet-700 hover:bg-violet-800 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <Megaphone className="w-4 h-4" />
            New Campaign
          </button>
        </div>
      </div>

      {/* API Mode Notice Banner */}
      {apiMode === 'demo' && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <KeyRound className="w-5 h-5 text-violet-700 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-slate-900">
                Demo Mode is active until Meta API credentials are configured
              </p>
              <p className="text-sm text-slate-600 mt-0.5">
                Build templates, manage contacts, and preview campaigns safely. Live WhatsApp sends
                require your WhatsApp Business Account ID, Phone Number ID, and Permanent Access Token.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('whatsapp-settings')}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-violet-700 border border-violet-200 bg-violet-50/50 hover:bg-violet-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Configure API
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Empty Starter Callout */}
      {totalTemplates === 0 && totalContacts === 0 && (
        <div className="bg-white border border-slate-200 rounded-xl p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900">
              Start with curated sample templates and contacts
            </h2>
            <p className="text-sm text-slate-600 mt-1 max-w-2xl">
              Load four ready-made templates (Wool and Care, Special Offer, New Collection, and
              Welcome Message) plus five sample contacts so you can explore the full builder and
              campaign workflow immediately.
            </p>
          </div>
          <button
            type="button"
            disabled={seeding}
            onClick={() => void onLoadStarterData()}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Sparkles className="w-4 h-4" />
            {seeding ? 'Loading Examples...' : 'Load Sample Workspace'}
          </button>
        </div>
      )}

      {/* 7 Requested KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {stats.map((stat) => (
          <div
            key={stat.label}
            className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between"
          >
            <p className="text-xs font-medium text-slate-500">{stat.label}</p>
            <p className="font-mono text-3xl font-semibold text-slate-900 tabular-nums mt-3">
              {stat.value.toLocaleString()}
            </p>
            <p className="text-xs text-slate-500 mt-2">{stat.sub}</p>
          </div>
        ))}
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-6 flex flex-col">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Campaign Delivery Breakdown
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Sent, delivered, read, and failed counts across recent campaigns
              </p>
            </div>
          </div>
          {campaignChartData.length > 0 ? (
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={campaignChartData} barGap={4}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} allowDecimals={false} />
                  <Tooltip
                    contentStyle={{
                      borderRadius: '8px',
                      border: '1px solid #e2e8f0',
                      boxShadow: '0 4px 12px rgba(15,23,42,0.06)',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="Sent" fill="#2563eb" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Delivered" fill="#059669" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Read" fill="#6d28d9" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Failed" fill="#dc2626" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-72 flex flex-col items-center justify-center text-center border border-dashed border-slate-200 rounded-lg">
              <p className="text-sm font-medium text-slate-700">No campaign metrics yet</p>
              <p className="text-xs text-slate-500 mt-1 mb-4">
                Launch a campaign to visualize sent, delivered, read, and failed counts.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('campaigns')}
                className="px-4 py-2 text-xs font-medium text-white bg-violet-700 rounded-lg hover:bg-violet-800 cursor-pointer"
              >
                Create First Campaign
              </button>
            </div>
          )}
        </div>

        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-6 flex flex-col">
          <h2 className="font-display text-base font-semibold text-slate-900">
            Template Approval Mix
          </h2>
          <p className="text-xs text-slate-500 mt-0.5 mb-4">
            Status distribution across your template library
          </p>

          {templateStatusData.length > 0 ? (
            <div className="flex-1 flex flex-col justify-between">
              <div className="h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={templateStatusData}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={52}
                      outerRadius={78}
                      paddingAngle={3}
                    >
                      {templateStatusData.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        borderRadius: '8px',
                        border: '1px solid #e2e8f0',
                        fontSize: '12px',
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="grid grid-cols-2 gap-3 pt-4 border-t border-slate-100">
                {templateStatusData.map((item) => (
                  <div key={item.name} className="flex items-center justify-between text-xs">
                    <span className="text-slate-600">{item.name}</span>
                    <span className="font-mono font-semibold text-slate-900 tabular-nums">
                      {item.value}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-center border border-dashed border-slate-200 rounded-lg min-h-[200px]">
              <p className="text-sm font-medium text-slate-700">No templates created</p>
              <p className="text-xs text-slate-500 mt-1">
                Create your first WhatsApp template to track approvals here.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Recent Campaigns Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              Recent Campaigns
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Latest broadcasts and simulated preview runs
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('reports')}
            className="text-xs font-medium text-violet-700 hover:text-violet-800 whitespace-nowrap cursor-pointer"
          >
            View all reports
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-100 text-[12px] font-medium text-slate-500 bg-slate-50/70">
                <th className="py-3 px-6">Campaign</th>
                <th className="py-3 px-4">Template</th>
                <th className="py-3 px-4 text-right">Recipients</th>
                <th className="py-3 px-4 text-right">Sent</th>
                <th className="py-3 px-4 text-right">Delivered</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-6 text-right">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {campaigns.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-sm text-slate-500">
                    No campaigns have been sent yet.
                  </td>
                </tr>
              ) : (
                campaigns.slice(0, 6).map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3.5 px-6 font-medium text-slate-900 whitespace-nowrap">
                      {c.name}
                    </td>
                    <td className="py-3.5 px-4 text-slate-600 whitespace-nowrap">
                      {c.templateName}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-700">
                      {c.totalRecipients}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-700">
                      {c.sentCount}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-700">
                      {c.deliveredCount}
                    </td>
                    <td className="py-3.5 px-4">
                      <StatusText status={c.status} />
                    </td>
                    <td className="py-3.5 px-6 text-right text-xs text-slate-500 whitespace-nowrap tabular-nums">
                      {formatRelativeDate(c.createdAt)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
