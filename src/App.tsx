import { useState, useEffect, useCallback } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  addDoc,
  updateDoc,
  deleteDoc,
  writeBatch,
  query,
  where,
  orderBy,
  limit,
  serverTimestamp,
} from 'firebase/firestore';
import { Menu, FilePlus2, Megaphone } from 'lucide-react';
import {
  auth,
  db,
  testConnection,
  handleFirestoreError,
  OperationType,
} from './lib/firebase';
import { apiRequest } from './lib/api';
import { seedStarterWorkspace } from './lib/seedData';
import type {
  ApiStatusResponse,
  Campaign,
  CampaignJobState,
  CampaignRecipient,
  Contact,
  MessageLog,
  NavSection,
  UserProfile,
  WhatsappTemplate,
} from './types';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthGate } from './components/AuthGate';
import { Sidebar } from './components/Sidebar';
import { ToastStack, type ToastItem } from './components/Toast';
import { DashboardView } from './components/DashboardView';
import { TemplateBuilderView } from './components/TemplateBuilderView';
import { TemplateLibraryView } from './components/TemplateLibraryView';
import { ContactsView } from './components/ContactsView';
import { CampaignsView } from './components/CampaignsView';
import { ReportsView } from './components/ReportsView';
import { WhatsappSettingsView } from './components/WhatsappSettingsView';
import { AccountSettingsView } from './components/AccountSettingsView';

const SECTION_LABELS: Record<NavSection, string> = {
  dashboard: 'Dashboard',
  'create-template': 'Create Template',
  'template-library': 'Template Library',
  campaigns: 'Campaigns',
  contacts: 'Contacts',
  reports: 'Campaign Reports',
  'whatsapp-settings': 'WhatsApp API Settings',
  'account-settings': 'Account Settings',
};

function StudioApp() {
  const [authReady, setAuthReady] = useState(false);
  const [fbUser, setFbUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [activeNav, setActiveNav] = useState<NavSection>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [templates, setTemplates] = useState<WhatsappTemplate[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [messageLogs, setMessageLogs] = useState<MessageLog[]>([]);
  const [apiStatus, setApiStatus] = useState<ApiStatusResponse | null>(null);

  const [editingTemplate, setEditingTemplate] = useState<WhatsappTemplate | null>(null);
  const [preselectedTemplateId, setPreselectedTemplateId] = useState<string | null>(null);
  const [loadingData, setLoadingData] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [syncingTemplates, setSyncingTemplates] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const notify = useCallback((type: ToastItem['type'], message: string) => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { id, type, message }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  useEffect(() => {
    void testConnection();
    const unsub = onAuthStateChanged(auth, (user) => {
      setFbUser(user);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  const refreshApiStatus = useCallback(async () => {
    if (!auth.currentUser) return;
    try {
      const status = await apiRequest<ApiStatusResponse>('/api/whatsapp/status');
      setApiStatus(status);
    } catch {
      // Keep UI functional in Demo Mode if backend is still waking
    }
  }, []);

  const loadWorkspaceData = useCallback(async (user: User) => {
    setLoadingData(true);
    const uid = user.uid;
    try {
      // Ensure user profile exists
      const userRef = doc(db, 'users', uid);
      let userSnap;
      try {
        userSnap = await getDoc(userRef);
      } catch (err) {
        handleFirestoreError(err, OperationType.GET, `users/${uid}`);
      }

      if (!userSnap.exists()) {
        const freshProfile = {
          uid,
          displayName: (user.displayName || user.email?.split('@')[0] || 'Workspace Owner').slice(0, 120),
          email: (user.email || 'user@example.com').slice(0, 180),
          companyName: '',
          businessPhone: '',
          photoUrl: (user.photoURL || '').slice(0, 500),
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        try {
          await setDoc(userRef, freshProfile);
          setProfile({ ...freshProfile, createdAt: null, updatedAt: null });
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `users/${uid}`);
        }
      } else {
        setProfile(userSnap.data() as UserProfile);
      }

      // Load scoped collections with bounded limits
      const [tplSnap, contactSnap, campSnap, logSnap] = await Promise.all([
        getDocs(query(collection(db, 'templates'), where('ownerId', '==', uid), limit(100))).catch((err) =>
          handleFirestoreError(err, OperationType.LIST, 'templates')
        ),
        getDocs(query(collection(db, 'contacts'), where('ownerId', '==', uid), limit(500))).catch((err) =>
          handleFirestoreError(err, OperationType.LIST, 'contacts')
        ),
        getDocs(query(collection(db, 'campaigns'), where('ownerId', '==', uid), limit(100))).catch((err) =>
          handleFirestoreError(err, OperationType.LIST, 'campaigns')
        ),
        getDocs(
          query(
            collection(db, 'messageLogs'),
            where('ownerId', '==', uid),
            orderBy('createdAt', 'desc'),
            limit(100)
          )
        ).catch(() =>
          // Graceful fallback if composite index is still building
          getDocs(query(collection(db, 'messageLogs'), where('ownerId', '==', uid), limit(100))).catch((err) =>
            handleFirestoreError(err, OperationType.LIST, 'messageLogs')
          )
        ),
      ]);

      const toTime = (v: unknown) => {
        if (v && typeof v === 'object' && 'toMillis' in v && typeof (v as { toMillis: () => number }).toMillis === 'function') {
          return (v as { toMillis: () => number }).toMillis();
        }
        return 0;
      };

      setTemplates(
        tplSnap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<WhatsappTemplate, 'id'>) }))
          .sort((a, b) => toTime(b.updatedAt) - toTime(a.updatedAt))
      );
      setContacts(
        contactSnap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<Contact, 'id'>) }))
          .sort((a, b) => a.name.localeCompare(b.name))
      );
      setCampaigns(
        campSnap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<Campaign, 'id'>) }))
          .sort((a, b) => toTime(b.createdAt) - toTime(a.createdAt))
      );
      setMessageLogs(
        logSnap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<MessageLog, 'id'>) }))
          .sort((a, b) => toTime(b.createdAt) - toTime(a.createdAt))
      );

      await refreshApiStatus();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Unable to load workspace data.');
    } finally {
      setLoadingData(false);
    }
  }, [notify, refreshApiStatus]);

  useEffect(() => {
    if (authReady && fbUser) {
      void loadWorkspaceData(fbUser);
    } else if (authReady && !fbUser) {
      setProfile(null);
      setTemplates([]);
      setContacts([]);
      setCampaigns([]);
      setMessageLogs([]);
    }
  }, [authReady, fbUser, loadWorkspaceData]);

  // Actions
  async function handleLoadStarterData() {
    if (!fbUser) return;
    setSeeding(true);
    try {
      await seedStarterWorkspace(fbUser.uid);
      await loadWorkspaceData(fbUser);
      notify('success', 'Loaded 4 sample templates and 5 sample contacts.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to load sample data.');
    } finally {
      setSeeding(false);
    }
  }

  async function handleSaveTemplate(
    data: Omit<WhatsappTemplate, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
    existingId?: string
  ) {
    if (!fbUser) return;
    if (existingId) {
      const ref = doc(db, 'templates', existingId);
      try {
        await updateDoc(ref, { ...data, updatedAt: serverTimestamp() });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `templates/${existingId}`);
      }
      setEditingTemplate(null);
    } else {
      try {
        await addDoc(collection(db, 'templates'), {
          ownerId: fbUser.uid,
          ...data,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, 'templates');
      }
    }
    await loadWorkspaceData(fbUser);
    setActiveNav('template-library');
  }

  async function handleDuplicateTemplate(tpl: WhatsappTemplate) {
    if (!fbUser) return;
    try {
      await addDoc(collection(db, 'templates'), {
        ownerId: fbUser.uid,
        name: `${tpl.name} (Copy)`.slice(0, 100),
        metaName: `${tpl.metaName}_copy_${Math.floor(Math.random() * 900 + 100)}`.slice(0, 100),
        category: tpl.category,
        language: tpl.language,
        description: tpl.description,
        headerType: tpl.headerType,
        headerText: tpl.headerText,
        headerMediaUrl: tpl.headerMediaUrl,
        headerMediaName: tpl.headerMediaName,
        bodyText: tpl.bodyText,
        footerText: tpl.footerText,
        buttons: tpl.buttons,
        variableSamples: tpl.variableSamples,
        status: 'draft',
        metaTemplateId: '',
        rejectionReason: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await loadWorkspaceData(fbUser);
      notify('success', `Duplicated "${tpl.name}" as a draft.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'templates');
    }
  }

  async function handleDeleteTemplate(templateId: string) {
    if (!fbUser) return;
    try {
      await deleteDoc(doc(db, 'templates', templateId));
      setTemplates((prev) => prev.filter((t) => t.id !== templateId));
      if (editingTemplate?.id === templateId) {
        setEditingTemplate(null);
        setActiveNav('template-library');
      }
      notify('success', 'Template deleted.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `templates/${templateId}`);
    }
  }

  async function handleSyncTemplatesFromMeta() {
    if (!fbUser) return;
    setSyncingTemplates(true);
    try {
      const res = await apiRequest<{
        ok: boolean;
        templates: Array<{
          metaTemplateId: string;
          metaName: string;
          status: WhatsappTemplate['status'];
          category: string;
          language: string;
          rejectionReason: string;
        }>;
      }>('/api/whatsapp/templates/sync', { method: 'POST' });

      let updated = 0;
      const byMetaName = new Map(templates.map((t) => [t.metaName, t]));
      for (const remote of res.templates) {
        const local = byMetaName.get(remote.metaName);
        if (local && (local.status !== remote.status || local.metaTemplateId !== remote.metaTemplateId)) {
          await updateDoc(doc(db, 'templates', local.id), {
            status: remote.status,
            metaTemplateId: remote.metaTemplateId,
            rejectionReason: remote.rejectionReason,
            updatedAt: serverTimestamp(),
          });
          updated += 1;
        }
      }
      await loadWorkspaceData(fbUser);
      notify(
        'success',
        `Synced ${res.templates.length} templates from Meta (${updated} local statuses updated).`
      );
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Unable to sync templates.');
    } finally {
      setSyncingTemplates(false);
    }
  }

  async function handleSaveContact(
    data: Omit<Contact, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
    existingId?: string
  ) {
    if (!fbUser) return;
    if (existingId) {
      try {
        await updateDoc(doc(db, 'contacts', existingId), {
          ...data,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `contacts/${existingId}`);
      }
    } else {
      try {
        await addDoc(collection(db, 'contacts'), {
          ownerId: fbUser.uid,
          ...data,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, 'contacts');
      }
    }
    await loadWorkspaceData(fbUser);
  }

  async function handleBulkImportContacts(
    items: Array<Omit<Contact, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>>
  ) {
    if (!fbUser) return;
    const chunkSize = 200;
    for (let i = 0; i < items.length; i += chunkSize) {
      const batch = writeBatch(db);
      for (const item of items.slice(i, i + chunkSize)) {
        const ref = doc(collection(db, 'contacts'));
        batch.set(ref, {
          ownerId: fbUser.uid,
          ...item,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }
    await loadWorkspaceData(fbUser);
  }

  async function handleDeleteContact(id: string) {
    try {
      await deleteDoc(doc(db, 'contacts', id));
      setContacts((prev) => prev.filter((c) => c.id !== id));
      notify('success', 'Contact deleted.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `contacts/${id}`);
    }
  }

  async function handleCreateCampaignRecord(
    campaignData: Omit<Campaign, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
    recipients: Array<{
      id: string;
      contactName: string;
      phone: string;
      variables: string[];
      status: 'queued' | 'skipped_opt_out' | 'invalid';
    }>
  ): Promise<string> {
    if (!fbUser) throw new Error('Not signed in');
    const campRef = doc(collection(db, 'campaigns'));
    try {
      await setDoc(campRef, {
        ownerId: fbUser.uid,
        ...campaignData,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const batchSize = 200;
      for (let i = 0; i < recipients.length; i += batchSize) {
        const batch = writeBatch(db);
        for (const r of recipients.slice(i, i + batchSize)) {
          const rRef = doc(db, 'campaigns', campRef.id, 'recipients', r.id);
          batch.set(rRef, {
            ownerId: fbUser.uid,
            campaignId: campRef.id,
            contactName: r.contactName.slice(0, 120),
            phone: r.phone.slice(0, 24),
            variables: r.variables.slice(0, 10),
            status: r.status,
            wamid: '',
            errorCode: '',
            errorMessage: r.status === 'skipped_opt_out' ? 'Recipient has not opted in.' : '',
            attempts: 0,
            updatedAt: serverTimestamp(),
          });
        }
        await batch.commit();
      }
      return campRef.id;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `campaigns/${campRef.id}`);
    }
  }

  async function handleUpdateCampaignProgress(campaignId: string, job: CampaignJobState) {
    if (!fbUser) return;
    try {
      await updateDoc(doc(db, 'campaigns', campaignId), {
        status: job.status,
        sentCount: job.sent,
        deliveredCount: job.delivered,
        readCount: job.read,
        failedCount: job.failed,
        jobId: job.jobId,
        completedAt: job.completedAt || new Date().toISOString(),
        updatedAt: serverTimestamp(),
      });

      const batch = writeBatch(db);
      for (const r of job.results.slice(0, 200)) {
        const rRef = doc(db, 'campaigns', campaignId, 'recipients', r.recipientId);
        batch.update(rRef, {
          status: r.status,
          wamid: r.wamid,
          errorCode: r.errorCode,
          errorMessage: r.errorMessage,
          attempts: r.attempts,
          updatedAt: serverTimestamp(),
        });
      }
      for (const log of job.logs.slice(0, 100)) {
        const lRef = doc(collection(db, 'messageLogs'));
        batch.set(lRef, {
          ownerId: fbUser.uid,
          campaignId,
          campaignName: campaigns.find((c) => c.id === campaignId)?.name || 'Campaign',
          phone: log.phone,
          templateName: '',
          event: log.event,
          detail: log.detail.slice(0, 320),
          wamid: log.wamid,
          createdAt: serverTimestamp(),
        });
      }
      await batch.commit();
      await loadWorkspaceData(fbUser);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `campaigns/${campaignId}`);
    }
  }

  async function handleLoadRecipients(campaignId: string): Promise<CampaignRecipient[]> {
    if (!fbUser) return [];
    try {
      const snap = await getDocs(
        query(
          collection(db, 'campaigns', campaignId, 'recipients'),
          where('ownerId', '==', fbUser.uid),
          limit(500)
        )
      );
      return snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<CampaignRecipient, 'id'>),
      }));
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, `campaigns/${campaignId}/recipients`);
    }
  }

  async function handleSyncWebhooks(): Promise<number> {
    if (!fbUser) return 0;
    const res = await apiRequest<{
      events: Array<{
        wamid: string;
        phone: string;
        status: 'sent' | 'delivered' | 'read' | 'failed';
        errorCode: string;
        errorMessage: string;
      }>;
    }>('/api/whatsapp/webhooks/events');

    if (res.events.length === 0) return 0;
    let applied = 0;

    for (const ev of res.events) {
      await addDoc(collection(db, 'messageLogs'), {
        ownerId: fbUser.uid,
        campaignId: '',
        campaignName: 'Webhook',
        phone: ev.phone || 'unknown',
        templateName: '',
        event: ev.status,
        detail: ev.errorMessage || `Status updated to ${ev.status} via Meta webhook.`,
        wamid: ev.wamid,
        createdAt: serverTimestamp(),
      });
      applied += 1;
    }

    await loadWorkspaceData(fbUser);
    return applied;
  }

  async function handlePersistWhatsappMeta(patch: {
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
  }) {
    if (!fbUser) return;
    const ref = doc(db, 'whatsappSettings', fbUser.uid);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        ownerId: fbUser.uid,
        ...patch,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        ...patch,
        updatedAt: serverTimestamp(),
      });
    }
  }

  async function handleSaveProfile(patch: {
    displayName: string;
    companyName: string;
    businessPhone: string;
    timezone: string;
  }) {
    if (!fbUser) return;
    const ref = doc(db, 'users', fbUser.uid);
    await updateDoc(ref, {
      ...patch,
      updatedAt: serverTimestamp(),
    });
    setProfile((prev) => (prev ? { ...prev, ...patch } : prev));
  }

  async function handleSignOut() {
    await signOut(auth);
    setActiveNav('dashboard');
  }

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <p className="text-sm text-slate-500">Loading WhatsApp Marketing Studio...</p>
      </div>
    );
  }

  if (!fbUser) {
    return <AuthGate />;
  }

  const businessName =
    apiStatus?.verifiedName || profile?.companyName || profile?.displayName || 'WhatsApp Studio';
  const apiMode: 'live' | 'demo' = apiStatus?.configured ? 'live' : 'demo';

  return (
    <div className="min-h-screen bg-slate-50">
      <Sidebar
        active={activeNav}
        onSelect={(section) => {
          if (section !== 'create-template') setEditingTemplate(null);
          setActiveNav(section);
        }}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        user={profile}
        apiMode={apiMode}
        onSignOut={() => void handleSignOut()}
      />

      {/* Main Content Shell */}
      <div className="lg:pl-64 flex flex-col min-h-screen">
        {/* Clean Top Header Bar */}
        <header className="sticky top-0 z-20 h-16 bg-white border-b border-slate-200 px-4 sm:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open menu"
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 rounded-lg hover:bg-slate-100 cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-400 hidden sm:inline whitespace-nowrap">
                WhatsApp Marketing Studio
              </span>
              <span className="text-slate-300 hidden sm:inline">/</span>
              <span className="font-medium text-slate-900 truncate">
                {SECTION_LABELS[activeNav]}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {activeNav === 'template-library' ? (
              <button
                type="button"
                onClick={() => {
                  setEditingTemplate(null);
                  setActiveNav('create-template');
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-violet-700 hover:bg-violet-800 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <FilePlus2 className="w-3.5 h-3.5" />
                Create Template
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setActiveNav('campaigns')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-violet-700 hover:bg-violet-800 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <Megaphone className="w-3.5 h-3.5" />
                New Campaign
              </button>
            )}
          </div>
        </header>

        {/* Main View Area */}
        <main className="flex-1 p-4 sm:p-8 max-w-[1440px] w-full mx-auto">
          {loadingData && templates.length === 0 && contacts.length === 0 ? (
            <div className="space-y-4">
              <div className="h-8 w-48 bg-slate-200/70 rounded animate-pulse" />
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="h-28 bg-white border border-slate-200 rounded-xl animate-pulse" />
                ))}
              </div>
            </div>
          ) : (
            <>
              {activeNav === 'dashboard' && (
                <DashboardView
                  templates={templates}
                  campaigns={campaigns}
                  contacts={contacts}
                  apiMode={apiMode}
                  onNavigate={setActiveNav}
                  onLoadStarterData={handleLoadStarterData}
                  seeding={seeding}
                />
              )}

              {activeNav === 'create-template' && (
                <TemplateBuilderView
                  key={editingTemplate?.id || 'new'}
                  initialTemplate={editingTemplate}
                  businessName={businessName}
                  apiMode={apiMode}
                  onSave={handleSaveTemplate}
                  onDelete={editingTemplate ? handleDeleteTemplate : undefined}
                  onCancelEdit={() => {
                    setEditingTemplate(null);
                    setActiveNav('template-library');
                  }}
                  onNotify={notify}
                />
              )}

              {activeNav === 'template-library' && (
                <TemplateLibraryView
                  templates={templates}
                  businessName={businessName}
                  apiMode={apiMode}
                  onCreateNew={() => {
                    setEditingTemplate(null);
                    setActiveNav('create-template');
                  }}
                  onEdit={(tpl) => {
                    setEditingTemplate(tpl);
                    setActiveNav('create-template');
                  }}
                  onDuplicate={handleDuplicateTemplate}
                  onDelete={handleDeleteTemplate}
                  onUseInCampaign={(tpl) => {
                    setPreselectedTemplateId(tpl.id);
                    setActiveNav('campaigns');
                  }}
                  onSyncFromMeta={handleSyncTemplatesFromMeta}
                  syncing={syncingTemplates}
                />
              )}

              {activeNav === 'contacts' && (
                <ContactsView
                  contacts={contacts}
                  onSaveContact={handleSaveContact}
                  onBulkImport={handleBulkImportContacts}
                  onDeleteContact={handleDeleteContact}
                  onNotify={notify}
                />
              )}

              {activeNav === 'campaigns' && (
                <CampaignsView
                  templates={templates}
                  contacts={contacts}
                  preselectedTemplateId={preselectedTemplateId}
                  businessName={businessName}
                  apiMode={apiMode}
                  onCreateCampaignRecord={handleCreateCampaignRecord}
                  onUpdateCampaignProgress={handleUpdateCampaignProgress}
                  onNavigate={setActiveNav}
                  onNotify={notify}
                />
              )}

              {activeNav === 'reports' && (
                <ReportsView
                  campaigns={campaigns}
                  messageLogs={messageLogs}
                  onLoadRecipients={handleLoadRecipients}
                  onSyncWebhooks={handleSyncWebhooks}
                  onNotify={notify}
                />
              )}

              {activeNav === 'whatsapp-settings' && (
                <WhatsappSettingsView
                  apiStatus={apiStatus}
                  onRefreshStatus={refreshApiStatus}
                  onPersistMeta={handlePersistWhatsappMeta}
                  onNotify={notify}
                />
              )}

              {activeNav === 'account-settings' && (
                <AccountSettingsView
                  profile={profile}
                  onSaveProfile={handleSaveProfile}
                  onSignOut={() => void handleSignOut()}
                  onNotify={notify}
                />
              )}
            </>
          )}
        </main>
      </div>

      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <StudioApp />
    </ErrorBoundary>
  );
}
