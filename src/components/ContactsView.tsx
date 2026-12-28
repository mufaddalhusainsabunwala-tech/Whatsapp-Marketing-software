import { useState, useMemo, useRef } from 'react';
import Papa from 'papaparse';
import {
  Plus,
  Upload,
  Download,
  Search,
  Pencil,
  Trash2,
  X,
  CheckCircle2,
} from 'lucide-react';
import type { Contact, OptInStatus } from '../types';
import { normalizePhone, sanitizeCsvCell } from '../utils/phone';
import { StatusText } from './StatusText';

interface ContactsViewProps {
  contacts: Contact[];
  onSaveContact: (
    data: Omit<Contact, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
    existingId?: string
  ) => Promise<void>;
  onBulkImport: (
    items: Array<Omit<Contact, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>>
  ) => Promise<void>;
  onDeleteContact: (id: string) => Promise<void>;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
}

export function ContactsView({
  contacts,
  onSaveContact,
  onBulkImport,
  onDeleteContact,
  onNotify,
}: ContactsViewProps) {
  const [search, setSearch] = useState('');
  const [optFilter, setOptFilter] = useState<'all' | OptInStatus>('all');
  const [editing, setEditing] = useState<Contact | null>(null);
  const [showForm, setShowForm] = useState(false);

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [tagsText, setTagsText] = useState('');
  const [optInStatus, setOptInStatus] = useState<OptInStatus>('opted_in');
  const [optInSource, setOptInSource] = useState('Manual Entry');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [importing, setImporting] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return contacts.filter((c) => {
      if (optFilter !== 'all' && c.optInStatus !== optFilter) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        c.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [contacts, search, optFilter]);

  function openNew() {
    setEditing(null);
    setName('');
    setPhone('+91');
    setEmail('');
    setTagsText('');
    setOptInStatus('opted_in');
    setOptInSource('Manual Entry');
    setNotes('');
    setShowForm(true);
  }

  function openEdit(contact: Contact) {
    setEditing(contact);
    setName(contact.name);
    setPhone(contact.phone);
    setEmail(contact.email);
    setTagsText(contact.tags.join(', '));
    setOptInStatus(contact.optInStatus);
    setOptInSource(contact.optInSource);
    setNotes(contact.notes);
    setShowForm(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      onNotify('error', 'Contact name is required.');
      return;
    }
    const normalized = normalizePhone(phone);
    if (!normalized) {
      onNotify('error', 'Enter a valid international phone number (e.g. +919876543210).');
      return;
    }
    const tags = tagsText
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean)
      .slice(0, 10);

    setSaving(true);
    try {
      await onSaveContact(
        {
          name: name.trim(),
          phone: normalized,
          email: email.trim(),
          tags,
          optInStatus,
          optInSource: optInSource.trim() || 'Manual Entry',
          notes: notes.trim(),
        },
        editing?.id
      );
      setShowForm(false);
      onNotify('success', editing ? 'Contact updated.' : 'Contact added.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to save contact.');
    } finally {
      setSaving(false);
    }
  }

  function handleCsvFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setImporting(true);
    Papa.parse<Record<string, string>>(file, {
      header: true,
      skipEmptyLines: true,
      complete: async (results) => {
        try {
          const existingPhones = new Set(contacts.map((c) => c.phone));
          const toImport: Array<Omit<Contact, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>> = [];
          let skippedInvalid = 0;
          let skippedDuplicate = 0;

          for (const row of results.data) {
            const rawPhone =
              row.phone || row.Phone || row.mobile || row.Mobile || row.whatsapp || row.WhatsApp || Object.values(row)[1] || '';
            const rawName =
              row.name || row.Name || row.full_name || row['Full Name'] || Object.values(row)[0] || 'Contact';
            const normalized = normalizePhone(String(rawPhone));
            if (!normalized) {
              skippedInvalid += 1;
              continue;
            }
            if (existingPhones.has(normalized)) {
              skippedDuplicate += 1;
              continue;
            }
            existingPhones.add(normalized);

            const rawOpt = String(row.opt_in || row.optIn || row.consent || row.OptIn || 'opted_in').toLowerCase();
            const parsedOpt: OptInStatus = rawOpt.includes('out') || rawOpt === 'no' || rawOpt === 'false'
              ? 'opted_out'
              : rawOpt.includes('pend')
                ? 'pending'
                : 'opted_in';

            const rawTags = String(row.tags || row.Tags || '');
            toImport.push({
              name: String(rawName).trim().slice(0, 120) || 'Contact',
              phone: normalized,
              email: String(row.email || row.Email || '').trim().slice(0, 160),
              tags: rawTags
                .split(/[,;|]/)
                .map((t) => t.trim())
                .filter(Boolean)
                .slice(0, 10),
              optInStatus: parsedOpt,
              optInSource: 'CSV Import',
              notes: '',
            });
          }

          if (toImport.length === 0) {
            onNotify(
              'info',
              `No new valid contacts found (${skippedDuplicate} duplicates, ${skippedInvalid} invalid).`
            );
            return;
          }

          await onBulkImport(toImport);
          onNotify(
            'success',
            `Imported ${toImport.length} contacts (${skippedDuplicate} duplicates, ${skippedInvalid} invalid skipped).`
          );
        } catch (err) {
          onNotify('error', err instanceof Error ? err.message : 'CSV import failed.');
        } finally {
          setImporting(false);
          if (fileRef.current) fileRef.current.value = '';
        }
      },
      error: () => {
        setImporting(false);
        onNotify('error', 'Failed to parse CSV file.');
      },
    });
  }

  function handleExportCsv() {
    const header = ['Name', 'Phone', 'Email', 'Opt-in Status', 'Opt-in Source', 'Tags'].join(',');
    const rows = filtered.map((c) =>
      [
        sanitizeCsvCell(c.name),
        sanitizeCsvCell(c.phone),
        sanitizeCsvCell(c.email),
        sanitizeCsvCell(c.optInStatus),
        sanitizeCsvCell(c.optInSource),
        sanitizeCsvCell(c.tags.join('; ')),
      ].join(',')
    );
    const blob = new Blob([[header, ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'whatsapp-contacts.csv';
    link.click();
    URL.revokeObjectURL(url);
  }

  const optedInTotal = contacts.filter((c) => c.optInStatus === 'opted_in').length;
  const optedOutTotal = contacts.filter((c) => c.optInStatus === 'opted_out').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Contacts
          </h1>
          <p className="text-sm text-slate-600 mt-1 tabular-nums">
            {contacts.length} total contacts · {optedInTotal} opted in · {optedOutTotal} opted out
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <input
            ref={fileRef}
            type="file"
            accept=".csv,text/csv"
            onChange={handleCsvFile}
            className="hidden"
          />
          <button
            type="button"
            disabled={importing}
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer whitespace-nowrap"
          >
            <Upload className="w-4 h-4" />
            {importing ? 'Importing...' : 'Import CSV'}
          </button>
          <button
            type="button"
            disabled={filtered.length === 0}
            onClick={handleExportCsv}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            Export
          </button>
          <button
            type="button"
            onClick={openNew}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-violet-700 hover:bg-violet-800 rounded-lg cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Add Contact
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3 sm:items-center justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, phone, email, or tag..."
            className="w-full pl-10 pr-4 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-violet-600"
          />
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {([
            { id: 'all', label: 'All' },
            { id: 'opted_in', label: 'Opted In' },
            { id: 'pending', label: 'Pending' },
            { id: 'opted_out', label: 'Opted Out' },
          ] as const).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setOptFilter(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                optFilter === tab.id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-[12px] font-medium text-slate-500">
                <th className="py-3 px-6">Name</th>
                <th className="py-3 px-4">WhatsApp Number</th>
                <th className="py-3 px-4">Email</th>
                <th className="py-3 px-4">Tags</th>
                <th className="py-3 px-4">Consent</th>
                <th className="py-3 px-4">Source</th>
                <th className="py-3 px-6 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-sm text-slate-500">
                    No contacts found. Add a contact manually or import a CSV file with name and
                    phone columns.
                  </td>
                </tr>
              ) : (
                filtered.map((contact) => (
                  <tr key={contact.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3.5 px-6 font-medium text-slate-900 whitespace-nowrap">
                      {contact.name}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                      {contact.phone}
                    </td>
                    <td className="py-3.5 px-4 text-slate-600 whitespace-nowrap">
                      {contact.email || '—'}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-500 whitespace-nowrap">
                      {contact.tags.length > 0 ? contact.tags.join(' · ') : '—'}
                    </td>
                    <td className="py-3.5 px-4">
                      <StatusText status={contact.optInStatus} />
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-500 whitespace-nowrap">
                      {contact.optInSource || '—'}
                    </td>
                    <td className="py-3.5 px-6 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openEdit(contact)}
                        className="p-1.5 text-slate-500 hover:text-slate-900 rounded hover:bg-slate-100 cursor-pointer"
                        aria-label={`Edit ${contact.name}`}
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void onDeleteContact(contact.id)}
                        className="p-1.5 text-slate-500 hover:text-red-700 rounded hover:bg-red-50 ml-1 cursor-pointer"
                        aria-label={`Delete ${contact.name}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Contact Modal */}
      {showForm && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4"
          onClick={() => setShowForm(false)}
        >
          <form
            onSubmit={handleSubmit}
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-slate-900">
                {editing ? 'Edit Contact' : 'Add Contact'}
              </h2>
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-violet-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  WhatsApp Number
                </label>
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+919876543210"
                  className="w-full px-3.5 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-violet-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Email</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-violet-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Marketing Opt-in Status
                </label>
                <select
                  value={optInStatus}
                  onChange={(e) => setOptInStatus(e.target.value as OptInStatus)}
                  className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-violet-600"
                >
                  <option value="opted_in">Opted In (Consent Granted)</option>
                  <option value="pending">Pending Consent</option>
                  <option value="opted_out">Opted Out</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Opt-in Source
                </label>
                <input
                  type="text"
                  value={optInSource}
                  onChange={(e) => setOptInSource(e.target.value)}
                  placeholder="Website Checkout, QR Form..."
                  className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-violet-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Tags (comma separated)
                </label>
                <input
                  type="text"
                  value={tagsText}
                  onChange={(e) => setTagsText(e.target.value)}
                  placeholder="VIP, Repeat Buyer"
                  className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-violet-600"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Notes</label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-violet-600"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="px-4 py-2 text-sm font-medium text-slate-600 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-violet-700 hover:bg-violet-800 disabled:opacity-60 rounded-lg cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                {saving ? 'Saving...' : editing ? 'Save Changes' : 'Add Contact'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
