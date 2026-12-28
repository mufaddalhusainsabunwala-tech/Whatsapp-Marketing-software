import type { TemplateButton } from '../types';

export function normalizePhone(raw: string, defaultCountryCode = '+91'): string | null {
  const cleaned = raw.trim().replace(/[\s\-().]/g, '');
  if (!cleaned) return null;

  let normalized = cleaned;
  if (normalized.startsWith('00')) {
    normalized = '+' + normalized.slice(2);
  } else if (!normalized.startsWith('+')) {
    if (/^[0-9]{10}$/.test(normalized)) {
      const prefix = defaultCountryCode.startsWith('+')
        ? defaultCountryCode
        : `+${defaultCountryCode}`;
      normalized = `${prefix}${normalized}`;
    } else if (/^[1-9][0-9]{7,14}$/.test(normalized)) {
      normalized = `+${normalized}`;
    } else {
      return null;
    }
  }

  return /^\+[1-9][0-9]{6,15}$/.test(normalized) ? normalized : null;
}

export interface ParsedRecipientsResult {
  valid: string[];
  invalid: string[];
  duplicates: string[];
  totalLines: number;
}

export function parsePhoneLines(text: string, defaultCountryCode = '+91'): ParsedRecipientsResult {
  const lines = text
    .split(/[\r\n,;]+/)
    .map((line) => line.trim())
    .filter(Boolean);

  const seen = new Set<string>();
  const valid: string[] = [];
  const invalid: string[] = [];
  const duplicates: string[] = [];

  for (const line of lines) {
    const normalized = normalizePhone(line, defaultCountryCode);
    if (!normalized) {
      invalid.push(line);
      continue;
    }
    if (seen.has(normalized)) {
      duplicates.push(normalized);
      continue;
    }
    seen.add(normalized);
    valid.push(normalized);
  }

  return {
    valid,
    invalid,
    duplicates,
    totalLines: lines.length,
  };
}

export function toMetaTemplateName(name: string): string {
  const slug = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s_]/g, '')
    .replace(/\s+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 100);
  return slug || 'template_message';
}

export function extractVariables(bodyText: string): number[] {
  const regex = /\{\{(\d+)\}\}/g;
  const found = new Set<number>();
  let match: RegExpExecArray | null;
  while ((match = regex.exec(bodyText)) !== null) {
    const idx = Number(match[1]);
    if (idx >= 1 && idx <= 10) found.add(idx);
  }
  return Array.from(found).sort((a, b) => a - b);
}

export function applyVariables(bodyText: string, values: string[]): string {
  return bodyText.replace(/\{\{(\d+)\}\}/g, (_full, numStr: string) => {
    const idx = Number(numStr) - 1;
    const replacement = values[idx];
    return replacement && replacement.trim() ? replacement : `{{${numStr}}}`;
  });
}

export function isSafeDisplayUrl(url: string): boolean {
  if (!url) return false;
  if (url.startsWith('/src/assets/') || url.startsWith('/uploads/')) return true;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function validateButtonsForMeta(buttons: TemplateButton[]): string | null {
  if (buttons.length > 10) return 'WhatsApp allows a maximum of 10 buttons per template.';
  const phoneCount = buttons.filter((b) => b.type === 'PHONE_NUMBER').length;
  const urlCount = buttons.filter((b) => b.type === 'URL').length;
  if (phoneCount > 1) return 'WhatsApp allows at most 1 Phone Number button per template.';
  if (urlCount > 2) return 'WhatsApp allows at most 2 Website URL buttons per template.';

  for (const btn of buttons) {
    if (!btn.text.trim()) return 'Every button needs label text.';
    if (btn.text.trim().length > 25) return 'Button labels must be 25 characters or fewer.';
    if (btn.type === 'PHONE_NUMBER' && !normalizePhone(btn.phoneNumber || '')) {
      return `Invalid phone number on button "${btn.text}". Use international format (e.g. +919876543210).`;
    }
    if (btn.type === 'URL') {
      try {
        const parsed = new URL(btn.url || '');
        if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
          return `Website URL on button "${btn.text}" must start with https:// or http://.`;
        }
      } catch {
        return `Invalid website URL on button "${btn.text}".`;
      }
    }
  }
  return null;
}

export function formatRelativeDate(value: unknown): string {
  if (!value) return 'Just now';
  let date: Date | null = null;
  if (typeof value === 'object' && value !== null && 'toDate' in value && typeof (value as { toDate: () => Date }).toDate === 'function') {
    date = (value as { toDate: () => Date }).toDate();
  } else if (typeof value === 'string' || typeof value === 'number') {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) date = parsed;
  }
  if (!date) return 'Just now';
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export function sanitizeCsvCell(val: string): string {
  const str = String(val ?? '');
  const escaped = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${escaped.replace(/"/g, '""')}"`;
}
