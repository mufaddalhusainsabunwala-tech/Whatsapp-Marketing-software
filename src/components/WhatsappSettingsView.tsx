import { useState, useEffect } from 'react';
import {
  ShieldCheck,
  CheckCircle2,
  Copy,
  RefreshCw,
  Trash2,
  KeyRound,
  AlertCircle,
} from 'lucide-react';
import type { ApiStatusResponse } from '../types';
import { apiRequest } from '../lib/api';
import { StatusText } from './StatusText';

interface WhatsappSettingsViewProps {
  apiStatus: ApiStatusResponse | null;
  onRefreshStatus: () => Promise<void>;
  onPersistMeta: (patch: {
    wabaId: string;
    phoneNumberId: string;
    verifiedName: string;
    displayPhoneNumber: string;
    qualityRating: string;
    tokenConfigured: boolean;
    tokenLastFour: string;
    connectionStatus: 'connected' | 'disconnected' | 'error' | 'demo';
    webhookConfigured: boolean;
    lastTestedAt: string;
  }) => Promise<void>;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
}

export function WhatsappSettingsView({
  apiStatus,
  onRefreshStatus,
  onPersistMeta,
  onNotify,
}: WhatsappSettingsViewProps) {
  const [wabaId, setWabaId] = useState(apiStatus?.wabaId || '');
  const [phoneNumberId, setPhoneNumberId] = useState(apiStatus?.phoneNumberId || '');
  const [accessToken, setAccessToken] = useState('');
  const [webhookVerifyToken, setWebhookVerifyToken] = useState('');
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);

  useEffect(() => {
    if (apiStatus) {
      if (apiStatus.wabaId && !wabaId) setWabaId(apiStatus.wabaId);
      if (apiStatus.phoneNumberId && !phoneNumberId) setPhoneNumberId(apiStatus.phoneNumberId);
    }
  }, [apiStatus, wabaId, phoneNumberId]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!/^[0-9]{5,32}$/.test(wabaId.trim())) {
      onNotify('error', 'WhatsApp Business Account ID must contain 5 to 32 digits.');
      return;
    }
    if (!/^[0-9]{5,32}$/.test(phoneNumberId.trim())) {
      onNotify('error', 'Phone Number ID must contain 5 to 32 digits.');
      return;
    }
    if (accessToken.trim().length < 20) {
      onNotify('error', 'Enter a valid Meta Permanent Access Token.');
      return;
    }

    setSaving(true);
    try {
      const res = await apiRequest<{
        tokenLastFour: string;
        webhookVerifyConfigured: boolean;
      }>('/api/whatsapp/config', {
        method: 'POST',
        body: JSON.stringify({
          wabaId: wabaId.trim(),
          phoneNumberId: phoneNumberId.trim(),
          accessToken: accessToken.trim(),
          webhookVerifyToken: webhookVerifyToken.trim() || undefined,
        }),
      });
      setAccessToken('');
      setWebhookVerifyToken('');
      await onPersistMeta({
        wabaId: wabaId.trim(),
        phoneNumberId: phoneNumberId.trim(),
        verifiedName: '',
        displayPhoneNumber: '',
        qualityRating: '',
        tokenConfigured: true,
        tokenLastFour: res.tokenLastFour,
        connectionStatus: 'connected',
        webhookConfigured: res.webhookVerifyConfigured,
        lastTestedAt: '',
      });
      await onRefreshStatus();
      onNotify('success', 'Credentials encrypted and stored securely on the backend server.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to save API credentials.');
    } finally {
      setSaving(false);
    }
  }

  async function handleTestConnection() {
    setTesting(true);
    try {
      const res = await apiRequest<{
        ok: boolean;
        verifiedName: string;
        displayPhoneNumber: string;
        qualityRating: string;
        lastTestedAt: string;
      }>('/api/whatsapp/test', { method: 'POST' });

      await onPersistMeta({
        wabaId: apiStatus?.wabaId || wabaId.trim(),
        phoneNumberId: apiStatus?.phoneNumberId || phoneNumberId.trim(),
        verifiedName: res.verifiedName,
        displayPhoneNumber: res.displayPhoneNumber,
        qualityRating: res.qualityRating,
        tokenConfigured: true,
        tokenLastFour: apiStatus?.tokenLastFour || '',
        connectionStatus: 'connected',
        webhookConfigured: Boolean(apiStatus?.webhookVerifyConfigured),
        lastTestedAt: res.lastTestedAt,
      });
      await onRefreshStatus();
      onNotify(
        'success',
        `Connected to ${res.verifiedName || res.displayPhoneNumber || 'WhatsApp Business Cloud API'}.`
      );
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Connection test failed.');
    } finally {
      setTesting(false);
    }
  }

  async function handleDisconnect() {
    setDisconnecting(true);
    try {
      await apiRequest('/api/whatsapp/disconnect', { method: 'POST' });
      await onPersistMeta({
        wabaId: '',
        phoneNumberId: '',
        verifiedName: '',
        displayPhoneNumber: '',
        qualityRating: '',
        tokenConfigured: false,
        tokenLastFour: '',
        connectionStatus: 'demo',
        webhookConfigured: false,
        lastTestedAt: '',
      });
      await onRefreshStatus();
      onNotify('info', 'Session credentials removed. Switched back to Demo Mode.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to disconnect.');
    } finally {
      setDisconnecting(false);
    }
  }

  async function copyWebhookUrl() {
    if (!apiStatus?.webhookUrl) return;
    await navigator.clipboard.writeText(apiStatus.webhookUrl);
    onNotify('success', 'Webhook URL copied to clipboard.');
  }

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            WhatsApp API Settings
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Connect the official Meta WhatsApp Business Cloud API v21.0. Access tokens are encrypted
            on the server and never sent back to your browser.
          </p>
        </div>

        <StatusText status={apiStatus?.configured ? 'connected' : 'demo'} />
      </div>

      {/* Setup Summary Card */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            {apiStatus?.configured ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            )}
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                {apiStatus?.configured
                  ? apiStatus.verifiedName || 'Meta Cloud API Configured'
                  : 'Not connected — running in Demo Mode'}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {apiStatus?.configured
                  ? `Phone: ${apiStatus.displayPhoneNumber || apiStatus.phoneNumberId} · Token ending in ••••${apiStatus.tokenLastFour}${apiStatus.qualityRating ? ` · Quality: ${apiStatus.qualityRating}` : ''}`
                  : 'Enter your WABA ID, Phone Number ID, and Permanent Access Token below to enable live template sync and message delivery.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={testing || !apiStatus?.configured}
              onClick={() => void handleTestConnection()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${testing ? 'animate-spin' : ''}`} />
              Test Connection
            </button>
            {apiStatus?.configured && apiStatus.source === 'session' && (
              <button
                type="button"
                disabled={disconnecting}
                onClick={() => void handleDisconnect()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-red-700 bg-white border border-red-200 rounded-lg hover:bg-red-50 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Disconnect
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Credentials Form */}
      <form onSubmit={handleSave} className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex items-center gap-2">
          <KeyRound className="w-4 h-4 text-violet-700" />
          <h2 className="font-display text-base font-semibold text-slate-900">
            Business Cloud API Credentials
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              WhatsApp Business Account ID
            </label>
            <input
              type="text"
              value={wabaId}
              onChange={(e) => setWabaId(e.target.value)}
              placeholder="e.g. 102938475610293"
              className="w-full px-3.5 py-2.5 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-violet-600"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Phone Number ID
            </label>
            <input
              type="text"
              value={phoneNumberId}
              onChange={(e) => setPhoneNumberId(e.target.value)}
              placeholder="e.g. 112233445566778"
              className="w-full px-3.5 py-2.5 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-violet-600"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1.5">
            Permanent Access Token (System User Token)
          </label>
          <input
            type="password"
            value={accessToken}
            onChange={(e) => setAccessToken(e.target.value)}
            autoComplete="off"
            placeholder={
              apiStatus?.tokenConfigured
                ? `Configured (••••${apiStatus.tokenLastFour}) — paste new token to replace`
                : 'EAAG...'
            }
            className="w-full px-3.5 py-2.5 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-violet-600"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1.5">
            Webhook Verify Token (Optional)
          </label>
          <input
            type="password"
            value={webhookVerifyToken}
            onChange={(e) => setWebhookVerifyToken(e.target.value)}
            autoComplete="off"
            placeholder="Custom random string for Meta webhook handshake"
            className="w-full px-3.5 py-2.5 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-violet-600"
          />
        </div>

        <div className="flex items-center justify-between pt-2">
          <p className="text-xs text-slate-500 flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
            Encrypted with AES-256-GCM on the server; never saved to browser storage or database.
          </p>
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2.5 text-sm font-semibold text-white bg-violet-700 hover:bg-violet-800 disabled:opacity-60 rounded-lg cursor-pointer whitespace-nowrap"
          >
            {saving ? 'Saving...' : 'Save Credentials'}
          </button>
        </div>
      </form>

      {/* Webhook Callback Details */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <h2 className="font-display text-base font-semibold text-slate-900">
          Delivery Status Webhook
        </h2>
        <p className="text-sm text-slate-600">
          Configure this callback URL in your Meta Developer App under{' '}
          <span className="font-medium text-slate-800">WhatsApp → Configuration</span> and subscribe
          to the <span className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded">messages</span>{' '}
          field to update Sent, Delivered, Read, and Failed statuses.
        </p>

        <div className="flex items-center gap-2">
          <input
            type="text"
            readOnly
            value={apiStatus?.webhookUrl || ''}
            className="flex-1 px-3.5 py-2 text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg text-slate-700"
          />
          <button
            type="button"
            onClick={() => void copyWebhookUrl()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer shrink-0"
          >
            <Copy className="w-3.5 h-3.5" />
            Copy URL
          </button>
        </div>

        <p className="text-xs text-slate-500">
          For permanent production deployments, set{' '}
          <code className="font-mono bg-slate-100 px-1 rounded">META_WHATSAPP_ACCESS_TOKEN</code>,{' '}
          <code className="font-mono bg-slate-100 px-1 rounded">META_WABA_ID</code>,{' '}
          <code className="font-mono bg-slate-100 px-1 rounded">META_PHONE_NUMBER_ID</code>,{' '}
          <code className="font-mono bg-slate-100 px-1 rounded">META_WEBHOOK_VERIFY_TOKEN</code>,
          and <code className="font-mono bg-slate-100 px-1 rounded">META_APP_SECRET</code> in your
          app&apos;s server environment secrets.
        </p>
      </div>
    </div>
  );
}
