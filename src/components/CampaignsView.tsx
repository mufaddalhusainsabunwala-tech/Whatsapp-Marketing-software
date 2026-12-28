import { useState, useMemo, useRef, useEffect } from 'react';
import Papa from 'papaparse';
import {
  Send,
  Upload,
  Users,
  AlertTriangle,
  CheckCircle2,
  FlaskConical,
  X,
  KeyRound,
} from 'lucide-react';
import type {
  Campaign,
  CampaignJobState,
  Contact,
  NavSection,
  WhatsappTemplate,
} from '../types';
import { extractVariables, parsePhoneLines, normalizePhone } from '../utils/phone';
import { apiRequest } from '../lib/api';
import { WhatsAppPreview } from './WhatsAppPreview';
import { StatusText } from './StatusText';

interface CampaignsViewProps {
  templates: WhatsappTemplate[];
  contacts: Contact[];
  preselectedTemplateId: string | null;
  businessName: string;
  apiMode: 'live' | 'demo';
  onCreateCampaignRecord: (
    campaign: Omit<Campaign, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
    recipients: Array<{
      id: string;
      contactName: string;
      phone: string;
      variables: string[];
      status: 'queued' | 'skipped_opt_out' | 'invalid';
    }>
  ) => Promise<string>;
  onUpdateCampaignProgress: (
    campaignId: string,
    job: CampaignJobState
  ) => Promise<void>;
  onNavigate: (section: NavSection) => void;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
}

export function CampaignsView({
  templates,
  contacts,
  preselectedTemplateId,
  businessName,
  apiMode,
  onCreateCampaignRecord,
  onUpdateCampaignProgress,
  onNavigate,
  onNotify,
}: CampaignsViewProps) {
  const approvedTemplates = useMemo(
    () => templates.filter((t) => t.status === 'approved'),
    [templates]
  );

  const [campaignName, setCampaignName] = useState('');
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>(
    preselectedTemplateId && approvedTemplates.some((t) => t.id === preselectedTemplateId)
      ? preselectedTemplateId
      : approvedTemplates[0]?.id || ''
  );
  const [defaultCountryCode, setDefaultCountryCode] = useState('+91');
  const [rawNumbers, setRawNumbers] = useState('');
  const [csvVariablesByPhone, setCsvVariablesByPhone] = useState<Record<string, string[]>>({});
  const [csvNamesByPhone, setCsvNamesByPhone] = useState<Record<string, string>>({});
  const [selectedContactIds, setSelectedContactIds] = useState<Set<string>>(new Set());
  const [showContactPicker, setShowContactPicker] = useState(false);
  const [variableValues, setVariableValues] = useState<string[]>([]);
  const [showConfirm, setShowConfirm] = useState(false);
  const [dispatching, setDispatching] = useState(false);
  const [activeJob, setActiveJob] = useState<CampaignJobState | null>(null);
  const [activeCampaignId, setActiveCampaignId] = useState<string>('');
  const csvRef = useRef<HTMLInputElement | null>(null);
  const pollTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (
      preselectedTemplateId &&
      approvedTemplates.some((t) => t.id === preselectedTemplateId)
    ) {
      setSelectedTemplateId(preselectedTemplateId);
    } else if (!selectedTemplateId && approvedTemplates.length > 0) {
      setSelectedTemplateId(approvedTemplates[0].id);
    }
  }, [preselectedTemplateId, approvedTemplates, selectedTemplateId]);

  useEffect(() => {
    return () => {
      if (pollTimerRef.current) window.clearTimeout(pollTimerRef.current);
    };
  }, []);

  const selectedTemplate = useMemo(
    () => approvedTemplates.find((t) => t.id === selectedTemplateId) || null,
    [approvedTemplates, selectedTemplateId]
  );

  const detectedVars = useMemo(
    () => (selectedTemplate ? extractVariables(selectedTemplate.bodyText) : []),
    [selectedTemplate]
  );

  useEffect(() => {
    if (selectedTemplate) {
      setVariableValues(
        extractVariables(selectedTemplate.bodyText).map(
          (idx) => selectedTemplate.variableSamples[idx - 1] || ''
        )
      );
    }
  }, [selectedTemplate]);

  const parsedNumbers = useMemo(
    () => parsePhoneLines(rawNumbers, defaultCountryCode),
    [rawNumbers, defaultCountryCode]
  );

  const optedOutPhoneSet = useMemo(
    () => new Set(contacts.filter((c) => c.optInStatus === 'opted_out').map((c) => c.phone)),
    [contacts]
  );

  const contactByPhone = useMemo(() => {
    const map = new Map<string, Contact>();
    contacts.forEach((c) => map.set(c.phone, c));
    return map;
  }, [contacts]);

  const eligiblePhones = useMemo(
    () => parsedNumbers.valid.filter((p) => !optedOutPhoneSet.has(p)),
    [parsedNumbers.valid, optedOutPhoneSet]
  );

  const skippedOptOutPhones = useMemo(
    () => parsedNumbers.valid.filter((p) => optedOutPhoneSet.has(p)),
    [parsedNumbers.valid, optedOutPhoneSet]
  );

  function handleCsvUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    Papa.parse<Record<string, string>>(file, {
      header: true,
      skipEmptyLines: true,
      complete: (results) => {
        const lines: string[] = [];
        const varsMap: Record<string, string[]> = { ...csvVariablesByPhone };
        const namesMap: Record<string, string> = { ...csvNamesByPhone };

        for (const row of results.data) {
          const keys = Object.keys(row);
          const phoneKey = keys.find((k) => /phone|mobile|whatsapp|number/i.test(k)) || keys[0];
          const nameKey = keys.find((k) => /name/i.test(k));
          const rawPhone = phoneKey ? String(row[phoneKey] || '').trim() : '';
          if (!rawPhone) continue;
          lines.push(rawPhone);
          const norm = normalizePhone(rawPhone, defaultCountryCode);
          if (norm) {
            if (nameKey && row[nameKey]) namesMap[norm] = String(row[nameKey]).trim();
            const mappedVars: string[] = [];
            detectedVars.forEach((vNum) => {
              const colKey = keys.find(
                (k) =>
                  k.toLowerCase() === `var${vNum}` ||
                  k.toLowerCase() === `variable_${vNum}` ||
                  k === `{{${vNum}}}` ||
                  (vNum === 1 && /name/i.test(k))
              );
              mappedVars[vNum - 1] = colKey ? String(row[colKey] || '').trim() : '';
            });
            if (mappedVars.some(Boolean)) {
              varsMap[norm] = mappedVars;
            }
          }
        }

        setCsvVariablesByPhone(varsMap);
        setCsvNamesByPhone(namesMap);
        setRawNumbers((prev) => [prev.trim(), ...lines].filter(Boolean).join('\n'));
        onNotify('success', `Loaded ${lines.length} rows from CSV.`);
        if (csvRef.current) csvRef.current.value = '';
      },
      error: () => {
        onNotify('error', 'Failed to read CSV file.');
      },
    });
  }

  function applySelectedContacts() {
    const chosen = contacts.filter((c) => selectedContactIds.has(c.id));
    const namesMap = { ...csvNamesByPhone };
    const lines = chosen.map((c) => {
      namesMap[c.phone] = c.name;
      return c.phone;
    });
    setCsvNamesByPhone(namesMap);
    setRawNumbers((prev) => {
      const merged = [prev.trim(), ...lines].filter(Boolean).join('\n');
      return merged;
    });
    setShowContactPicker(false);
    onNotify('success', `Added ${chosen.length} contacts to recipients.`);
  }

  function openConfirmation() {
    if (!campaignName.trim()) {
      onNotify('error', 'Please enter a Campaign Name.');
      return;
    }
    if (!selectedTemplate) {
      onNotify('error', 'Select an approved WhatsApp template first.');
      return;
    }
    if (eligiblePhones.length === 0) {
      onNotify('error', 'Add at least one valid opted-in recipient phone number.');
      return;
    }
    setShowConfirm(true);
  }

  async function pollJob(jobId: string, campaignId: string) {
    try {
      const job = await apiRequest<CampaignJobState>(`/api/whatsapp/campaigns/jobs/${jobId}`);
      setActiveJob(job);
      const isTerminal =
        job.status === 'completed' || job.status === 'failed' || job.status === 'demo_completed';

      if (isTerminal) {
        await onUpdateCampaignProgress(campaignId, job);
        setDispatching(false);
        onNotify(
          job.mode === 'live' ? 'success' : 'info',
          job.mode === 'live'
            ? `Campaign finished: ${job.sent} sent, ${job.failed} failed.`
            : `Demo preview completed for ${job.sent} recipients (no live WhatsApp messages sent).`
        );
        return;
      }

      pollTimerRef.current = window.setTimeout(() => {
        void pollJob(jobId, campaignId);
      }, 900);
    } catch (err) {
      setDispatching(false);
      onNotify('error', err instanceof Error ? err.message : 'Lost connection to campaign worker.');
    }
  }

  async function handleConfirmSend() {
    if (!selectedTemplate) return;
    setShowConfirm(false);
    setDispatching(true);

    try {
      const recipientsToCreate = parsedNumbers.valid.map((phone, idx) => {
        const contact = contactByPhone.get(phone);
        const contactName = csvNamesByPhone[phone] || contact?.name || '';
        const csvVars = csvVariablesByPhone[phone] || [];
        const resolvedVars = detectedVars.map(
          (vNum) =>
            csvVars[vNum - 1] ||
            (vNum === 1 && contactName ? contactName : variableValues[vNum - 1] || '')
        );
        const isOptedOut = optedOutPhoneSet.has(phone);
        return {
          id: `rcpt_${idx}_${phone.replace(/\+/g, '')}`.slice(0, 64),
          contactName,
          phone,
          variables: resolvedVars,
          status: (isOptedOut ? 'skipped_opt_out' : 'queued') as 'queued' | 'skipped_opt_out',
        };
      });

      const campaignId = await onCreateCampaignRecord(
        {
          name: campaignName.trim(),
          templateId: selectedTemplate.id,
          templateName: selectedTemplate.name,
          templateCategory: selectedTemplate.category,
          templateLanguage: selectedTemplate.language,
          mode: apiMode,
          status: 'queued',
          totalRecipients: parsedNumbers.valid.length + parsedNumbers.invalid.length,
          validCount: eligiblePhones.length,
          invalidCount: parsedNumbers.invalid.length + skippedOptOutPhones.length,
          sentCount: 0,
          deliveredCount: 0,
          readCount: 0,
          failedCount: 0,
          jobId: '',
          scheduledAt: '',
          startedAt: new Date().toISOString(),
          completedAt: '',
        },
        recipientsToCreate
      );
      setActiveCampaignId(campaignId);

      const startRes = await apiRequest<{ jobId: string; mode: 'live' | 'demo' }>(
        '/api/whatsapp/campaigns/send',
        {
          method: 'POST',
          body: JSON.stringify({
            campaignId,
            templateName: selectedTemplate.name,
            templateMetaName: selectedTemplate.metaName,
            templateLanguage: selectedTemplate.language,
            headerType: selectedTemplate.headerType,
            headerMediaUrl: selectedTemplate.headerMediaUrl,
            recipients: recipientsToCreate.map((r) => ({
              recipientId: r.id,
              phone: r.phone,
              contactName: r.contactName,
              variables: r.variables,
              optedIn: r.status !== 'skipped_opt_out',
            })),
          }),
        }
      );

      void pollJob(startRes.jobId, campaignId);
    } catch (err) {
      setDispatching(false);
      onNotify('error', err instanceof Error ? err.message : 'Unable to start campaign.');
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Create Campaign
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Send approved WhatsApp templates to opted-in contacts with automatic rate limiting and
            delivery tracking.
          </p>
        </div>

        <StatusText status={apiMode === 'live' ? 'connected' : 'demo'} />
      </div>

      {apiMode === 'demo' && (
        <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-sm text-slate-700">
            <FlaskConical className="w-4 h-4 text-violet-700 shrink-0 mt-0.5" />
            <span>
              <strong>Demo Mode:</strong> API credentials are not configured, so campaigns will run
              a realistic dry-run simulation without sending live WhatsApp messages.
            </span>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('whatsapp-settings')}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-violet-700 hover:text-violet-800 whitespace-nowrap cursor-pointer"
          >
            <KeyRound className="w-3.5 h-3.5" />
            Connect Meta API
          </button>
        </div>
      )}

      {approvedTemplates.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
          <p className="font-display text-base font-semibold text-slate-900">
            No approved templates available
          </p>
          <p className="text-sm text-slate-500 mt-1 mb-5">
            WhatsApp Business Cloud API only allows sending approved templates. Create or approve a
            template in your library first.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('template-library')}
            className="px-4 py-2 text-sm font-medium text-white bg-violet-700 rounded-lg hover:bg-violet-800 cursor-pointer"
          >
            Open Template Library
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-8 items-start">
          {/* Left Campaign Configuration */}
          <div className="xl:col-span-7 space-y-6">
            {/* A & B: Campaign Name & Template */}
            <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <h2 className="font-display text-base font-semibold text-slate-900">
                1. Campaign Details
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Campaign Name
                  </label>
                  <input
                    type="text"
                    value={campaignName}
                    onChange={(e) => setCampaignName(e.target.value)}
                    placeholder="e.g. Winter Knitwear Care Follow-Up"
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-violet-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Approved WhatsApp Template
                  </label>
                  <select
                    value={selectedTemplateId}
                    onChange={(e) => setSelectedTemplateId(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-violet-600"
                  >
                    {approvedTemplates.map((tpl) => (
                      <option key={tpl.id} value={tpl.id}>
                        {tpl.name} ({tpl.language})
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </section>

            {/* C: Recipients */}
            <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <h2 className="font-display text-base font-semibold text-slate-900">
                  2. Add WhatsApp Numbers
                </h2>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={defaultCountryCode}
                    onChange={(e) => setDefaultCountryCode(e.target.value)}
                    aria-label="Default country code"
                    className="px-2.5 py-1.5 text-xs font-mono border border-slate-200 rounded-md bg-white"
                  >
                    <option value="+91">+91 (IN)</option>
                    <option value="+1">+1 (US)</option>
                    <option value="+44">+44 (UK)</option>
                    <option value="+971">+971 (AE)</option>
                    <option value="+61">+61 (AU)</option>
                    <option value="+65">+65 (SG)</option>
                  </select>
                  <input
                    ref={csvRef}
                    type="file"
                    accept=".csv,text/csv"
                    onChange={handleCsvUpload}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => csvRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-md hover:bg-slate-100 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    Import CSV
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowContactPicker(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded-md hover:bg-blue-100 cursor-pointer"
                  >
                    <Users className="w-3.5 h-3.5" />
                    Pick Contacts
                  </button>
                </div>
              </div>

              <textarea
                value={rawNumbers}
                onChange={(e) => setRawNumbers(e.target.value)}
                rows={7}
                placeholder={'Paste one number per line:\n+919876543210\n+919876543211\n+919876543212'}
                className="w-full px-3.5 py-3 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-violet-600 leading-relaxed"
              />

              {/* Clean Live Counts */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-slate-100 text-xs">
                <div>
                  <span className="text-slate-500">Eligible Opted-in</span>
                  <p className="font-mono text-base font-semibold text-emerald-700 tabular-nums">
                    {eligiblePhones.length}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500">Duplicates Removed</span>
                  <p className="font-mono text-base font-semibold text-slate-700 tabular-nums">
                    {parsedNumbers.duplicates.length}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500">Invalid Numbers</span>
                  <p className="font-mono text-base font-semibold text-red-700 tabular-nums">
                    {parsedNumbers.invalid.length}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500">Skipped (Opted-out)</span>
                  <p className="font-mono text-base font-semibold text-amber-700 tabular-nums">
                    {skippedOptOutPhones.length}
                  </p>
                </div>
              </div>

              {parsedNumbers.invalid.length > 0 && (
                <p className="text-xs text-red-700 flex items-start gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  Invalid entries ignored: {parsedNumbers.invalid.slice(0, 4).join(', ')}
                  {parsedNumbers.invalid.length > 4 ? ` (+${parsedNumbers.invalid.length - 4} more)` : ''}
                </p>
              )}
            </section>

            {/* D: Template Variables */}
            {detectedVars.length > 0 && (
              <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                <div>
                  <h2 className="font-display text-base font-semibold text-slate-900">
                    3. Template Variables
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Fallback values applied when a contact or CSV row doesn&apos;t specify its own
                    column (`var1`, `var2`, or `name` for {`{{1}}`}).
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {detectedVars.map((num) => (
                    <div key={num}>
                      <label className="block text-xs font-mono text-violet-700 mb-1">
                        {`{{${num}}}`}
                      </label>
                      <input
                        type="text"
                        value={variableValues[num - 1] || ''}
                        onChange={(e) => {
                          const next = [...variableValues];
                          next[num - 1] = e.target.value;
                          setVariableValues(next);
                        }}
                        placeholder={`Value for {{${num}}}`}
                        className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-violet-600"
                      />
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Primary Send Button */}
            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                disabled={dispatching || eligiblePhones.length === 0}
                onClick={openConfirmation}
                className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-violet-700 hover:bg-violet-800 disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
              >
                <Send className="w-4 h-4" />
                {dispatching
                  ? 'Sending Campaign...'
                  : apiMode === 'live'
                    ? 'Send Campaign'
                    : 'Run Demo Campaign'}
              </button>
            </div>

            {/* Real-Time Progress Panel */}
            {activeJob && (
              <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="font-display text-base font-semibold text-slate-900">
                      Live Campaign Progress
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                      Processed {activeJob.processed} of {activeJob.total} recipients
                    </p>
                  </div>
                  <StatusText status={activeJob.status} />
                </div>

                <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-violet-600 transition-all duration-300"
                    style={{
                      width: `${activeJob.total > 0 ? Math.round((activeJob.processed / activeJob.total) * 100) : 0}%`,
                    }}
                  />
                </div>

                <div className="grid grid-cols-3 gap-4 text-center pt-1">
                  <div>
                    <p className="text-xs text-slate-500">
                      {activeJob.mode === 'demo' ? 'Simulated' : 'Sent'}
                    </p>
                    <p className="font-mono text-xl font-semibold text-blue-700 tabular-nums">
                      {activeJob.sent}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Failed</p>
                    <p className="font-mono text-xl font-semibold text-red-700 tabular-nums">
                      {activeJob.failed}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Skipped</p>
                    <p className="font-mono text-xl font-semibold text-amber-700 tabular-nums">
                      {activeJob.skipped}
                    </p>
                  </div>
                </div>

                {(activeJob.status === 'completed' ||
                  activeJob.status === 'demo_completed' ||
                  activeJob.status === 'failed') && (
                  <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                    <span className="text-xs text-slate-500 flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                      Results saved to campaign reports ({activeCampaignId.slice(0, 8)}…)
                    </span>
                    <button
                      type="button"
                      onClick={() => onNavigate('reports')}
                      className="text-xs font-semibold text-violet-700 hover:text-violet-800 cursor-pointer"
                    >
                      Open Reports
                    </button>
                  </div>
                )}
              </section>
            )}
          </div>

          {/* Right Campaign Preview */}
          <div className="xl:col-span-5 xl:sticky xl:top-24 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <div>
              <h2 className="font-display text-sm font-semibold text-slate-900">
                Campaign Preview
              </h2>
              <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                {selectedTemplate?.name} · {eligiblePhones.length} eligible recipients
              </p>
            </div>

            {selectedTemplate && (
              <WhatsAppPreview
                businessName={businessName}
                headerType={selectedTemplate.headerType}
                headerText={selectedTemplate.headerText}
                headerMediaUrl={selectedTemplate.headerMediaUrl}
                headerMediaName={selectedTemplate.headerMediaName}
                bodyText={selectedTemplate.bodyText}
                footerText={selectedTemplate.footerText}
                buttons={selectedTemplate.buttons}
                variableValues={variableValues}
              />
            )}
          </div>
        </div>
      )}

      {/* Confirmation Screen */}
      {showConfirm && selectedTemplate && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4"
          onClick={() => setShowConfirm(false)}
        >
          <div
            className="bg-white rounded-2xl max-w-md w-full p-6 space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between">
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900">
                  {apiMode === 'live' ? 'Confirm Campaign Send' : 'Confirm Demo Simulation'}
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  Review recipient counts before starting background dispatch.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowConfirm(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="divide-y divide-slate-100 border-y border-slate-100 text-sm">
              <div className="py-2.5 flex justify-between">
                <span className="text-slate-500">Campaign</span>
                <span className="font-medium text-slate-900">{campaignName}</span>
              </div>
              <div className="py-2.5 flex justify-between">
                <span className="text-slate-500">Template</span>
                <span className="font-medium text-slate-900">{selectedTemplate.name}</span>
              </div>
              <div className="py-2.5 flex justify-between">
                <span className="text-slate-500">Eligible Opted-in</span>
                <span className="font-mono font-semibold text-emerald-700 tabular-nums">
                  {eligiblePhones.length}
                </span>
              </div>
              <div className="py-2.5 flex justify-between">
                <span className="text-slate-500">Invalid / Opted-out Skipped</span>
                <span className="font-mono text-slate-700 tabular-nums">
                  {parsedNumbers.invalid.length + skippedOptOutPhones.length}
                </span>
              </div>
              <div className="py-2.5 flex justify-between">
                <span className="text-slate-500">Mode</span>
                <StatusText status={apiMode === 'live' ? 'connected' : 'demo'} />
              </div>
            </div>

            <p className="text-xs text-slate-500 leading-relaxed">
              {apiMode === 'live'
                ? 'Messages will be queued through the official Meta WhatsApp Business Cloud API with rate-limit pacing and retry handling.'
                : 'No Meta API credentials are configured, so no real WhatsApp messages will be delivered. This run tests your full pipeline safely.'}
            </p>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowConfirm(false)}
                className="px-4 py-2 text-sm font-medium text-slate-600 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmSend()}
                className="px-4 py-2 text-sm font-semibold text-white bg-violet-700 hover:bg-violet-800 rounded-lg cursor-pointer"
              >
                {apiMode === 'live' ? 'Confirm & Send' : 'Start Demo Run'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Contact Picker Modal */}
      {showContactPicker && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4"
          onClick={() => setShowContactPicker(false)}
        >
          <div
            className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4 max-h-[80vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-slate-900">
                Select Opted-In Contacts
              </h2>
              <button
                type="button"
                onClick={() => setShowContactPicker(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-slate-100 border-y border-slate-100">
              {contacts.filter((c) => c.optInStatus === 'opted_in').length === 0 ? (
                <p className="py-8 text-center text-sm text-slate-500">
                  No opted-in contacts available yet.
                </p>
              ) : (
                contacts
                  .filter((c) => c.optInStatus === 'opted_in')
                  .map((contact) => {
                    const checked = selectedContactIds.has(contact.id);
                    return (
                      <label
                        key={contact.id}
                        className="py-3 px-2 flex items-center gap-3 hover:bg-slate-50 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => {
                            const next = new Set(selectedContactIds);
                            if (checked) next.delete(contact.id);
                            else next.add(contact.id);
                            setSelectedContactIds(next);
                          }}
                          className="w-4 h-4 accent-violet-700"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-medium text-slate-900 truncate">
                            {contact.name}
                          </p>
                          <p className="text-xs font-mono text-slate-500">{contact.phone}</p>
                        </div>
                      </label>
                    );
                  })
              )}
            </div>

            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() =>
                  setSelectedContactIds(
                    new Set(
                      contacts.filter((c) => c.optInStatus === 'opted_in').map((c) => c.id)
                    )
                  )
                }
                className="text-xs font-medium text-blue-700 hover:underline cursor-pointer"
              >
                Select all opted-in
              </button>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setShowContactPicker(false)}
                  className="px-4 py-2 text-sm text-slate-600 border border-slate-200 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={applySelectedContacts}
                  className="px-4 py-2 text-sm font-medium text-white bg-violet-700 rounded-lg hover:bg-violet-800 cursor-pointer"
                >
                  Add {selectedContactIds.size} Contacts
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
