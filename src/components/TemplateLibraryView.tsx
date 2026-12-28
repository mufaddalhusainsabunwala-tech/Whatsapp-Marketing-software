import { useState, useMemo } from 'react';
import {
  Search,
  Eye,
  Pencil,
  Copy,
  Trash2,
  Send,
  RefreshCw,
  FilePlus2,
  Image as ImageIcon,
  X,
} from 'lucide-react';
import type { WhatsappTemplate, TemplateStatus } from '../types';
import { formatRelativeDate, isSafeDisplayUrl } from '../utils/phone';
import { StatusText } from './StatusText';
import { WhatsAppPreview } from './WhatsAppPreview';

interface TemplateLibraryViewProps {
  templates: WhatsappTemplate[];
  businessName: string;
  apiMode: 'live' | 'demo';
  onCreateNew: () => void;
  onEdit: (template: WhatsappTemplate) => void;
  onDuplicate: (template: WhatsappTemplate) => Promise<void>;
  onDelete: (templateId: string) => Promise<void>;
  onUseInCampaign: (template: WhatsappTemplate) => void;
  onSyncFromMeta: () => Promise<void>;
  syncing: boolean;
}

export function TemplateLibraryView({
  templates,
  businessName,
  apiMode,
  onCreateNew,
  onEdit,
  onDuplicate,
  onDelete,
  onUseInCampaign,
  onSyncFromMeta,
  syncing,
}: TemplateLibraryViewProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | TemplateStatus>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | string>('all');
  const [previewTemplate, setPreviewTemplate] = useState<WhatsappTemplate | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return templates.filter((tpl) => {
      if (statusFilter !== 'all' && tpl.status !== statusFilter) return false;
      if (categoryFilter !== 'all' && tpl.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        tpl.name.toLowerCase().includes(q) ||
        tpl.metaName.toLowerCase().includes(q) ||
        tpl.bodyText.toLowerCase().includes(q)
      );
    });
  }, [templates, search, statusFilter, categoryFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Template Library
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Browse, duplicate, edit, and launch approved WhatsApp message templates.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={syncing}
            onClick={() => void onSyncFromMeta()}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-60 cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className={`w-4 h-4 ${syncing ? 'animate-spin' : ''}`} />
            {apiMode === 'live' ? 'Sync Approvals' : 'Sync (Needs API)'}
          </button>
          <button
            type="button"
            onClick={onCreateNew}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-violet-700 hover:bg-violet-800 rounded-lg cursor-pointer whitespace-nowrap"
          >
            <FilePlus2 className="w-4 h-4" />
            New Template
          </button>
        </div>
      </div>

      {/* Filters Toolbar */}
      <div className="flex flex-col lg:flex-row gap-3 lg:items-center justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search templates by name or message text..."
            className="w-full pl-10 pr-4 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-600/20 focus:border-violet-600"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(['all', 'approved', 'pending', 'draft', 'rejected'] as const).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize transition-colors cursor-pointer whitespace-nowrap ${
                  statusFilter === status
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {status}
              </button>
            ))}
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Filter by category"
            className="px-3 py-2 text-xs font-medium bg-white border border-slate-200 rounded-lg text-slate-700 focus:outline-none focus:border-violet-600"
          >
            <option value="all">All Categories</option>
            <option value="MARKETING">Marketing</option>
            <option value="UTILITY">Utility</option>
            <option value="AUTHENTICATION">Authentication</option>
          </select>
        </div>
      </div>

      {/* Cards Grid */}
      {filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
          <p className="font-display text-base font-semibold text-slate-900">
            No matching templates found
          </p>
          <p className="text-sm text-slate-500 mt-1 mb-5">
            Create a new WhatsApp template or clear your active filters.
          </p>
          <button
            type="button"
            onClick={onCreateNew}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-violet-700 rounded-lg hover:bg-violet-800 cursor-pointer"
          >
            <FilePlus2 className="w-4 h-4" />
            Create Template
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
          {filtered.map((tpl) => {
            const safeImg =
              tpl.headerType === 'IMAGE' && isSafeDisplayUrl(tpl.headerMediaUrl)
                ? tpl.headerMediaUrl
                : '';
            return (
              <article
                key={tpl.id}
                className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col"
              >
                {/* Media Preview */}
                {safeImg ? (
                  <img
                    src={safeImg}
                    alt={tpl.name}
                    referrerPolicy="no-referrer"
                    className="w-full h-44 object-cover bg-slate-100"
                  />
                ) : (
                  <div className="w-full h-44 bg-gradient-to-br from-slate-100 via-slate-50 to-violet-50/70 flex flex-col items-center justify-center text-slate-400">
                    <ImageIcon className="w-7 h-7 mb-1.5" />
                    <span className="text-xs font-medium">{tpl.headerType === 'NONE' ? 'Text Only Template' : `${tpl.headerType} Header`}</span>
                  </div>
                )}

                <div className="p-5 flex-1 flex flex-col">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-display text-base font-semibold text-slate-900 truncate">
                      {tpl.name}
                    </h3>
                    <StatusText status={tpl.status} />
                  </div>

                  {/* Quiet unboxed metadata */}
                  <p className="text-xs text-slate-500 mt-1.5 tabular-nums">
                    {tpl.category.charAt(0) + tpl.category.slice(1).toLowerCase()}
                    <span aria-hidden="true"> · </span>
                    {tpl.language}
                    <span aria-hidden="true"> · </span>
                    {formatRelativeDate(tpl.createdAt)}
                  </p>

                  <p className="text-sm text-slate-600 mt-3 line-clamp-3 leading-relaxed flex-1">
                    {tpl.bodyText}
                  </p>

                  {tpl.rejectionReason && tpl.status === 'rejected' && (
                    <p className="mt-3 text-xs text-red-700 bg-red-50 rounded-md px-2.5 py-1.5">
                      Reason: {tpl.rejectionReason}
                    </p>
                  )}

                  {/* Actions */}
                  <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setPreviewTemplate(tpl)}
                        title="View preview"
                        className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md cursor-pointer"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onEdit(tpl)}
                        title="Edit template"
                        className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md cursor-pointer"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void onDuplicate(tpl)}
                        title="Duplicate template"
                        className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md cursor-pointer"
                      >
                        <Copy className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void onDelete(tpl.id)}
                        title="Delete template"
                        className="p-2 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-md cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <button
                      type="button"
                      disabled={tpl.status !== 'approved'}
                      onClick={() => onUseInCampaign(tpl)}
                      title={
                        tpl.status === 'approved'
                          ? 'Use in Campaign'
                          : 'Only approved templates can be sent in campaigns'
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:bg-slate-200 disabled:text-slate-500 rounded-md transition-colors whitespace-nowrap cursor-pointer disabled:cursor-not-allowed"
                    >
                      <Send className="w-3.5 h-3.5" />
                      Use in Campaign
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* View Preview Modal */}
      {previewTemplate && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4"
          onClick={() => setPreviewTemplate(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-md w-full p-6 space-y-5 relative"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900">
                  {previewTemplate.name}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5 font-mono">
                  {previewTemplate.metaName} · {previewTemplate.language}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewTemplate(null)}
                aria-label="Close preview"
                className="text-slate-400 hover:text-slate-700 p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <WhatsAppPreview
              businessName={businessName}
              headerType={previewTemplate.headerType}
              headerText={previewTemplate.headerText}
              headerMediaUrl={previewTemplate.headerMediaUrl}
              headerMediaName={previewTemplate.headerMediaName}
              bodyText={previewTemplate.bodyText}
              footerText={previewTemplate.footerText}
              buttons={previewTemplate.buttons}
              variableValues={previewTemplate.variableSamples}
              compact
            />

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  const tpl = previewTemplate;
                  setPreviewTemplate(null);
                  onEdit(tpl);
                }}
                className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                Edit Template
              </button>
              {previewTemplate.status === 'approved' && (
                <button
                  type="button"
                  onClick={() => {
                    const tpl = previewTemplate;
                    setPreviewTemplate(null);
                    onUseInCampaign(tpl);
                  }}
                  className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 cursor-pointer"
                >
                  Use in Campaign
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
