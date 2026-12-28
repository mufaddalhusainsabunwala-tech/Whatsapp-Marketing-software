import { useState, useRef, useMemo } from 'react';
import {
  Bold,
  Italic,
  Braces,
  Smile,
  Upload,
  Plus,
  Trash2,
  Save,
  Send,
  Phone,
  ExternalLink,
  CornerUpLeft,
  X,
} from 'lucide-react';
import {
  GENERATED_IMAGES,
  SUPPORTED_LANGUAGES,
  type TemplateButton,
  type TemplateButtonType,
  type TemplateCategory,
  type TemplateHeaderType,
  type WhatsappTemplate,
} from '../types';
import {
  extractVariables,
  toMetaTemplateName,
  validateButtonsForMeta,
} from '../utils/phone';
import { apiRequest } from '../lib/api';
import { WhatsAppPreview } from './WhatsAppPreview';
import { StatusText } from './StatusText';

interface TemplateBuilderViewProps {
  initialTemplate: WhatsappTemplate | null;
  businessName: string;
  apiMode: 'live' | 'demo';
  onSave: (
    data: Omit<WhatsappTemplate, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
    existingId?: string
  ) => Promise<void>;
  onDelete?: (templateId: string) => Promise<void>;
  onCancelEdit: () => void;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
}

const EMOJI_GROUPS = [
  {
    label: 'Popular',
    emojis: ['👋', '✨', '🎉', '🔥', '❤️', '✅', '📦', '🛍️', '💬', '⭐', '🙏', '🚀'],
  },
  {
    label: 'Commerce',
    emojis: ['🏷️', '💳', '🎁', '📅', '⏰', '📍', '📞', '🌐', '🧾', '🚚', '💎', '🧥'],
  },
  {
    label: 'Expressions',
    emojis: ['😊', '😍', '🤝', '👏', '🙌', '👍', '💡', '📣', '🌟', '🌿', '⚡', '🔒'],
  },
];

const HEADER_OPTIONS: Array<{ value: TemplateHeaderType; label: string }> = [
  { value: 'NONE', label: 'No Header' },
  { value: 'TEXT', label: 'Text Header' },
  { value: 'IMAGE', label: 'Image Header' },
  { value: 'VIDEO', label: 'Video Header' },
  { value: 'DOCUMENT', label: 'Document Header' },
];

export function TemplateBuilderView({
  initialTemplate,
  businessName,
  apiMode,
  onSave,
  onDelete,
  onCancelEdit,
  onNotify,
}: TemplateBuilderViewProps) {
  const [name, setName] = useState(initialTemplate?.name || '');
  const [metaName, setMetaName] = useState(initialTemplate?.metaName || '');
  const [metaNameEdited, setMetaNameEdited] = useState(Boolean(initialTemplate));
  const [category, setCategory] = useState<TemplateCategory>(
    initialTemplate?.category || 'MARKETING'
  );
  const [language, setLanguage] = useState(initialTemplate?.language || 'en_US');
  const [description, setDescription] = useState(initialTemplate?.description || '');
  const [headerType, setHeaderType] = useState<TemplateHeaderType>(
    initialTemplate?.headerType || 'IMAGE'
  );
  const [headerText, setHeaderText] = useState(initialTemplate?.headerText || '');
  const [headerMediaUrl, setHeaderMediaUrl] = useState(
    initialTemplate?.headerMediaUrl || ''
  );
  const [headerMediaName, setHeaderMediaName] = useState(
    initialTemplate?.headerMediaName || ''
  );
  const [bodyText, setBodyText] = useState(
    initialTemplate?.bodyText ||
      'Hello {{1}},\n\nDiscover our latest *{{2}}* curated for you. Reply below if you would like early access.'
  );
  const [footerText, setFooterText] = useState(
    initialTemplate?.footerText || 'Reply STOP to unsubscribe'
  );
  const [buttons, setButtons] = useState<TemplateButton[]>(
    initialTemplate?.buttons || []
  );
  const [variableSamples, setVariableSamples] = useState<string[]>(
    initialTemplate?.variableSamples || ['Aarav', 'Seasonal Collection']
  );

  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const bodyRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const detectedVariables = useMemo(() => extractVariables(bodyText), [bodyText]);

  function handleNameChange(val: string) {
    setName(val);
    if (!metaNameEdited) {
      setMetaName(toMetaTemplateName(val));
    }
  }

  function insertAtCursor(snippet: string, wrapSuffix = '') {
    const el = bodyRef.current;
    if (!el) {
      setBodyText((prev) => `${prev}${snippet}${wrapSuffix}`.slice(0, 1024));
      return;
    }
    const start = el.selectionStart ?? bodyText.length;
    const end = el.selectionEnd ?? bodyText.length;
    const selected = bodyText.slice(start, end);
    const replacement = wrapSuffix
      ? `${snippet}${selected || 'text'}${wrapSuffix}`
      : snippet;
    const next = `${bodyText.slice(0, start)}${replacement}${bodyText.slice(end)}`.slice(0, 1024);
    setBodyText(next);
    requestAnimationFrame(() => {
      el.focus();
      const cursor = start + replacement.length;
      el.setSelectionRange(cursor, cursor);
    });
  }

  function handleInsertVariable() {
    const nextNum =
      detectedVariables.length > 0 ? Math.min(10, Math.max(...detectedVariables) + 1) : 1;
    insertAtCursor(`{{${nextNum}}}`);
  }

  async function handleImageFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      onNotify('error', 'Please upload a PNG, JPEG, or WebP image.');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      onNotify('error', 'Header image must be 2 MB or smaller.');
      return;
    }
    setUploading(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed to read image file.'));
        reader.readAsDataURL(file);
      });
      const res = await apiRequest<{ url: string; name: string }>('/api/uploads', {
        method: 'POST',
        body: JSON.stringify({ dataUrl, filename: file.name }),
      });
      setHeaderMediaUrl(res.url);
      setHeaderMediaName(file.name);
      onNotify('success', 'Header image uploaded.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Image upload failed.');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }

  function addButton(type: TemplateButtonType) {
    if (buttons.length >= 10) {
      onNotify('error', 'WhatsApp supports up to 10 buttons per template.');
      return;
    }
    if (type === 'PHONE_NUMBER' && buttons.some((b) => b.type === 'PHONE_NUMBER')) {
      onNotify('error', 'Only 1 Phone Number button is allowed per template.');
      return;
    }
    if (type === 'URL' && buttons.filter((b) => b.type === 'URL').length >= 2) {
      onNotify('error', 'At most 2 Website URL buttons are allowed per template.');
      return;
    }

    const next: TemplateButton =
      type === 'PHONE_NUMBER'
        ? { type, text: 'Call Now', phoneNumber: '+919876543210' }
        : type === 'URL'
          ? { type, text: 'Visit Our Website', url: 'https://example.com' }
          : { type, text: 'Interested' };
    setButtons((prev) => [...prev, next]);
  }

  function updateButton(index: number, patch: Partial<TemplateButton>) {
    setButtons((prev) =>
      prev.map((btn, idx) => (idx === index ? { ...btn, ...patch } : btn))
    );
  }

  function removeButton(index: number) {
    setButtons((prev) => prev.filter((_, idx) => idx !== index));
  }

  function validateForm(): string | null {
    if (!name.trim()) return 'Please enter a Template Name.';
    const finalMetaName = toMetaTemplateName(metaName || name);
    if (!/^[a-z0-9_]+$/.test(finalMetaName)) {
      return 'Meta template name must contain lowercase letters, numbers, and underscores only.';
    }
    if (!bodyText.trim()) return 'Message body cannot be empty.';
    if (bodyText.length > 1024) return 'Message body cannot exceed 1024 characters.';
    if (headerType === 'TEXT' && headerText.length > 60) {
      return 'Text header must be 60 characters or fewer.';
    }
    if (footerText.length > 60) return 'Footer must be 60 characters or fewer.';
    return validateButtonsForMeta(buttons);
  }

  async function handleAction(target: 'draft' | 'submit') {
    const error = validateForm();
    if (error) {
      onNotify('error', error);
      return;
    }

    setSaving(true);
    try {
      const normalizedMeta = toMetaTemplateName(metaName || name);
      const samples = detectedVariables.map(
        (num) => variableSamples[num - 1]?.trim() || `Sample ${num}`
      );

      let finalStatus: WhatsappTemplate['status'] =
        target === 'draft' ? 'draft' : 'pending';
      let metaTemplateId = initialTemplate?.metaTemplateId || '';
      let rejectionReason = initialTemplate?.rejectionReason || '';

      if (target === 'submit') {
        const res = await apiRequest<{
          ok: boolean;
          mode: 'live' | 'demo';
          status?: 'approved' | 'pending' | 'rejected';
          metaTemplateId?: string;
          message?: string;
          error?: string;
        }>('/api/whatsapp/templates/submit', {
          method: 'POST',
          body: JSON.stringify({
            metaName: normalizedMeta,
            category,
            language,
            headerType,
            headerText,
            headerMediaUrl,
            bodyText,
            footerText,
            buttons,
            variableSamples: samples,
          }),
        });

        if (!res.ok) {
          throw new Error(res.error || 'Template submission failed.');
        }

        finalStatus = res.status || 'pending';
        metaTemplateId = res.metaTemplateId || metaTemplateId;
        rejectionReason = '';
        onNotify(
          res.mode === 'live' ? 'success' : 'info',
          res.mode === 'live'
            ? 'Template submitted to Meta WhatsApp Business Cloud API for approval.'
            : res.message || 'Saved locally as pending review (Demo Mode).'
        );
      } else {
        onNotify('success', initialTemplate ? 'Template draft updated.' : 'Template saved as draft.');
      }

      await onSave(
        {
          name: name.trim(),
          metaName: normalizedMeta,
          category,
          language,
          description: description.trim(),
          headerType,
          headerText: headerType === 'TEXT' ? headerText.trim() : '',
          headerMediaUrl:
            headerType === 'IMAGE' || headerType === 'VIDEO' || headerType === 'DOCUMENT'
              ? headerMediaUrl.trim()
              : '',
          headerMediaName: headerMediaName.trim(),
          bodyText,
          footerText: footerText.trim(),
          buttons,
          variableSamples: samples,
          status: finalStatus,
          metaTemplateId,
          rejectionReason,
        },
        initialTemplate?.id
      );
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to save template.');
    } finally {
      setSaving(false);
    }
  }

  const previewSamples = detectedVariables.reduce<string[]>((acc, num) => {
    acc[num - 1] = variableSamples[num - 1] || `{{${num}}}`;
    return acc;
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
              {initialTemplate ? 'Edit Template' : 'Create Template'}
            </h1>
            {initialTemplate && <StatusText status={initialTemplate.status} />}
          </div>
          <p className="text-sm text-slate-600 mt-1">
            Configure structure, media header, variables, and buttons with a live mobile preview.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {initialTemplate && (
            <button
              type="button"
              onClick={onCancelEdit}
              className="px-3.5 py-2 text-sm font-medium text-slate-600 border border-slate-200 bg-white rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              Cancel Edit
            </button>
          )}
          {initialTemplate && onDelete && (
            <button
              type="button"
              onClick={() => void onDelete(initialTemplate.id)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-red-700 border border-red-200 bg-white rounded-lg hover:bg-red-50 cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              Delete
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-8 items-start">
        {/* Left Builder Form */}
        <div className="xl:col-span-7 space-y-6">
          {/* A. Template Information */}
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h2 className="font-display text-base font-semibold text-slate-900">
              1. Template Information
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Template Name
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => handleNameChange(e.target.value)}
                  maxLength={100}
                  placeholder="e.g. Wool and Care"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-600/20 focus:border-violet-600"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Meta API Name
                </label>
                <input
                  type="text"
                  value={metaName}
                  onChange={(e) => {
                    setMetaNameEdited(true);
                    setMetaName(toMetaTemplateName(e.target.value));
                  }}
                  maxLength={100}
                  placeholder="wool_and_care"
                  className="w-full px-3.5 py-2.5 text-sm font-mono border border-slate-200 rounded-lg bg-slate-50/50 focus:outline-none focus:ring-2 focus:ring-violet-600/20 focus:border-violet-600"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Template Category
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as TemplateCategory)}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-violet-600/20 focus:border-violet-600"
                >
                  <option value="MARKETING">Marketing</option>
                  <option value="UTILITY">Utility</option>
                  <option value="AUTHENTICATION">Authentication</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Language
                </label>
                <select
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-violet-600/20 focus:border-violet-600"
                >
                  {SUPPORTED_LANGUAGES.map((lang) => (
                    <option key={lang.code} value={lang.code}>
                      {lang.label} ({lang.code})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Template Description
              </label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                maxLength={400}
                placeholder="Brief internal note on when to use this template"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-600/20 focus:border-violet-600"
              />
            </div>
          </section>

          {/* B. Header Section */}
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h2 className="font-display text-base font-semibold text-slate-900">
              2. Header Section
            </h2>

            <div className="flex flex-wrap gap-1.5 p-1 bg-slate-100 rounded-lg">
              {HEADER_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setHeaderType(opt.value)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    headerType === opt.value
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {headerType === 'TEXT' && (
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-medium text-slate-700">Header Text</label>
                  <span className="text-xs text-slate-400 font-mono tabular-nums">
                    {headerText.length}/60
                  </span>
                </div>
                <input
                  type="text"
                  value={headerText}
                  onChange={(e) => setHeaderText(e.target.value.slice(0, 60))}
                  placeholder="Short headline for your message"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-600/20 focus:border-violet-600"
                />
              </div>
            )}

            {headerType === 'IMAGE' && (
              <div className="space-y-4">
                <div className="flex flex-col sm:flex-row gap-3">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(e) => void handleImageFile(e)}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={uploading}
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-700 bg-slate-50 border border-dashed border-slate-300 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
                  >
                    <Upload className="w-4 h-4" />
                    {uploading ? 'Uploading...' : 'Upload Image'}
                  </button>
                  <input
                    type="url"
                    value={headerMediaUrl}
                    onChange={(e) => setHeaderMediaUrl(e.target.value)}
                    placeholder="Or paste an https:// image URL"
                    className="flex-1 px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-600/20 focus:border-violet-600"
                  />
                </div>

                <div>
                  <p className="text-xs text-slate-500 mb-2">Or select a studio preset image:</p>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {[
                      { label: 'Wool Care', url: GENERATED_IMAGES.woolCare },
                      { label: 'Special Offer', url: GENERATED_IMAGES.specialOffer },
                      { label: 'Collection', url: GENERATED_IMAGES.newCollection },
                      { label: 'Studio Desk', url: GENERATED_IMAGES.welcomeStudio },
                    ].map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => {
                          setHeaderMediaUrl(preset.url);
                          setHeaderMediaName(`${preset.label}.jpg`);
                        }}
                        className={`relative rounded-lg overflow-hidden border transition-all cursor-pointer ${
                          headerMediaUrl === preset.url
                            ? 'border-violet-600 ring-2 ring-violet-600/20'
                            : 'border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        <img
                          src={preset.url}
                          alt={preset.label}
                          referrerPolicy="no-referrer"
                          className="w-full h-16 object-cover"
                        />
                        <span className="block px-2 py-1 text-[11px] font-medium text-slate-700 bg-white text-left truncate">
                          {preset.label}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {(headerType === 'VIDEO' || headerType === 'DOCUMENT') && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    {headerType === 'VIDEO' ? 'Video URL (HTTPS)' : 'Document URL (HTTPS PDF)'}
                  </label>
                  <input
                    type="url"
                    value={headerMediaUrl}
                    onChange={(e) => setHeaderMediaUrl(e.target.value)}
                    placeholder={
                      headerType === 'VIDEO'
                        ? 'https://example.com/promo.mp4'
                        : 'https://example.com/brochure.pdf'
                    }
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-600/20 focus:border-violet-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Display Filename
                  </label>
                  <input
                    type="text"
                    value={headerMediaName}
                    onChange={(e) => setHeaderMediaName(e.target.value)}
                    placeholder={headerType === 'VIDEO' ? 'Collection-Reel.mp4' : 'Care-Guide.pdf'}
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-600/20 focus:border-violet-600"
                  />
                </div>
              </div>
            )}
          </section>

          {/* C. Message Body */}
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-slate-900">
                3. Message Body
              </h2>
              <span
                className={`text-xs font-mono tabular-nums ${
                  bodyText.length > 980 ? 'text-amber-700' : 'text-slate-500'
                }`}
              >
                {bodyText.length} / 1024
              </span>
            </div>

            {/* Formatting Toolbar */}
            <div className="flex flex-wrap items-center gap-1.5 pb-3 border-b border-slate-100 relative">
              <button
                type="button"
                onClick={() => insertAtCursor('*', '*')}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-md hover:bg-slate-100 cursor-pointer"
                title="Bold text"
              >
                <Bold className="w-3.5 h-3.5" />
                Bold
              </button>
              <button
                type="button"
                onClick={() => insertAtCursor('_', '_')}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-md hover:bg-slate-100 cursor-pointer"
                title="Italic text"
              >
                <Italic className="w-3.5 h-3.5" />
                Italic
              </button>
              <button
                type="button"
                onClick={handleInsertVariable}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-violet-700 bg-violet-50 border border-violet-200 rounded-md hover:bg-violet-100 cursor-pointer"
              >
                <Braces className="w-3.5 h-3.5" />
                Add Variable
              </button>
              <button
                type="button"
                onClick={() => setShowEmojiPicker((prev) => !prev)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-md hover:bg-slate-100 cursor-pointer"
              >
                <Smile className="w-3.5 h-3.5" />
                Emoji
              </button>

              {showEmojiPicker && (
                <div className="absolute top-11 left-0 z-20 w-72 bg-white border border-slate-200 rounded-xl shadow-lg p-3 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-700">Insert Emoji</span>
                    <button
                      type="button"
                      onClick={() => setShowEmojiPicker(false)}
                      className="text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  {EMOJI_GROUPS.map((group) => (
                    <div key={group.label}>
                      <p className="text-[11px] text-slate-400 mb-1">{group.label}</p>
                      <div className="grid grid-cols-6 gap-1">
                        {group.emojis.map((emoji) => (
                          <button
                            key={emoji}
                            type="button"
                            onClick={() => {
                              insertAtCursor(emoji);
                              setShowEmojiPicker(false);
                            }}
                            className="h-8 rounded hover:bg-slate-100 text-base flex items-center justify-center cursor-pointer"
                          >
                            {emoji}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <textarea
              ref={bodyRef}
              value={bodyText}
              onChange={(e) => setBodyText(e.target.value.slice(0, 1024))}
              rows={6}
              placeholder="Write your WhatsApp message here. Use *bold*, _italic_, and {{1}} variables."
              className="w-full px-3.5 py-3 text-sm leading-relaxed border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-600/20 focus:border-violet-600 resize-y"
            />

            {detectedVariables.length > 0 && (
              <div className="pt-3 border-t border-slate-100 space-y-2.5">
                <p className="text-xs font-medium text-slate-700">
                  Variable Sample Values (required for Meta review & live preview)
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {detectedVariables.map((num) => (
                    <div key={num} className="flex items-center gap-2">
                      <span className="font-mono text-xs text-violet-700 w-12 shrink-0">
                        {`{{${num}}}`}
                      </span>
                      <input
                        type="text"
                        value={variableSamples[num - 1] || ''}
                        onChange={(e) => {
                          const next = [...variableSamples];
                          next[num - 1] = e.target.value;
                          setVariableSamples(next);
                        }}
                        placeholder={`Sample for {{${num}}}`}
                        className="flex-1 px-3 py-1.5 text-xs border border-slate-200 rounded-md focus:outline-none focus:border-violet-600"
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* D. Footer */}
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-slate-900">
                4. Footer Section
              </h2>
              <span className="text-xs font-mono text-slate-400 tabular-nums">
                {footerText.length}/60
              </span>
            </div>
            <input
              type="text"
              value={footerText}
              onChange={(e) => setFooterText(e.target.value.slice(0, 60))}
              placeholder="e.g. Reply STOP anytime to unsubscribe"
              className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-600/20 focus:border-violet-600"
            />
          </section>

          {/* E. Interactive Buttons */}
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900">
                  5. Interactive Buttons
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Max 10 buttons total · up to 1 Phone Number and 2 Website URL buttons
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => addButton('PHONE_NUMBER')}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <Phone className="w-3.5 h-3.5" />
                Add Phone Button
              </button>
              <button
                type="button"
                onClick={() => addButton('URL')}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Add Website Button
              </button>
              <button
                type="button"
                onClick={() => addButton('QUICK_REPLY')}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <CornerUpLeft className="w-3.5 h-3.5" />
                Add Quick Reply
              </button>
              <button
                type="button"
                onClick={() => addButton('QUICK_REPLY')}
                className="sr-only"
                aria-hidden="true"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>

            {buttons.length > 0 && (
              <div className="divide-y divide-slate-100 border-t border-slate-100">
                {buttons.map((btn, idx) => (
                  <div key={idx} className="py-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-700">
                        {btn.type === 'PHONE_NUMBER'
                          ? 'Phone Number Button'
                          : btn.type === 'URL'
                            ? 'Website URL Button'
                            : 'Quick Reply Button'}
                      </span>
                      <button
                        type="button"
                        onClick={() => removeButton(idx)}
                        className="text-slate-400 hover:text-red-600 p-1 cursor-pointer"
                        aria-label="Remove button"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input
                        type="text"
                        value={btn.text}
                        maxLength={25}
                        onChange={(e) => updateButton(idx, { text: e.target.value })}
                        placeholder="Button text (max 25 chars)"
                        className="px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-violet-600"
                      />
                      {btn.type === 'PHONE_NUMBER' && (
                        <input
                          type="tel"
                          value={btn.phoneNumber || ''}
                          onChange={(e) => updateButton(idx, { phoneNumber: e.target.value })}
                          placeholder="+919876543210"
                          className="px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-violet-600"
                        />
                      )}
                      {btn.type === 'URL' && (
                        <input
                          type="url"
                          value={btn.url || ''}
                          onChange={(e) => updateButton(idx, { url: e.target.value })}
                          placeholder="https://example.com"
                          className="px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-violet-600"
                        />
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* G. Actions */}
          <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleAction('draft')}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-60 transition-colors cursor-pointer"
            >
              <Save className="w-4 h-4" />
              Save as Draft
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleAction('submit')}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-violet-700 hover:bg-violet-800 disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
            >
              <Send className="w-4 h-4" />
              {saving
                ? 'Submitting...'
                : apiMode === 'live'
                  ? 'Submit for WhatsApp Approval'
                  : 'Submit (Preview Pending)'}
            </button>
          </div>
        </div>

        {/* Right Sticky Live WhatsApp Preview */}
        <div className="xl:col-span-5 xl:sticky xl:top-24 space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-6">
            <div className="flex items-center justify-between mb-5">
              <div>
                <h2 className="font-display text-sm font-semibold text-slate-900">
                  Live WhatsApp Preview
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Updates instantly as you edit fields
                </p>
              </div>
              <span className="text-xs text-slate-400 font-mono">{language}</span>
            </div>

            <WhatsAppPreview
              businessName={businessName || 'WhatsApp Studio'}
              headerType={headerType}
              headerText={headerText}
              headerMediaUrl={headerMediaUrl}
              headerMediaName={headerMediaName}
              bodyText={bodyText}
              footerText={footerText}
              buttons={buttons}
              variableValues={previewSamples}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
