import { useState } from 'react';
import {
  Phone,
  ExternalLink,
  CornerUpLeft,
  Image as ImageIcon,
  FileText,
  Film,
  CheckCheck,
  ShieldCheck,
} from 'lucide-react';
import type { TemplateButton, TemplateHeaderType } from '../types';
import { applyVariables, isSafeDisplayUrl } from '../utils/phone';

interface WhatsAppPreviewProps {
  businessName?: string;
  headerType: TemplateHeaderType;
  headerText?: string;
  headerMediaUrl?: string;
  headerMediaName?: string;
  bodyText: string;
  footerText?: string;
  buttons: TemplateButton[];
  variableValues?: string[];
  compact?: boolean;
}

function renderFormattedText(text: string) {
  // Safe React-node formatter for WhatsApp *bold* and _italic_ without dangerouslySetInnerHTML
  const lines = text.split('\n');
  return lines.map((line, lineIdx) => {
    const tokens = line.split(/(\*[^*\n]+\*|_[^_\n]+_|\{\{\d+\}\})/g);
    return (
      <span key={lineIdx}>
        {tokens.map((token, idx) => {
          if (token.startsWith('*') && token.endsWith('*') && token.length > 2) {
            return (
              <strong key={idx} className="font-semibold text-slate-900">
                {token.slice(1, -1)}
              </strong>
            );
          }
          if (token.startsWith('_') && token.endsWith('_') && token.length > 2) {
            return (
              <em key={idx} className="italic">
                {token.slice(1, -1)}
              </em>
            );
          }
          if (/^\{\{\d+\}\}$/.test(token)) {
            return (
              <span
                key={idx}
                className="font-mono text-[12px] text-violet-700 bg-violet-50 px-1 rounded"
              >
                {token}
              </span>
            );
          }
          return <span key={idx}>{token}</span>;
        })}
        {lineIdx < lines.length - 1 && <br />}
      </span>
    );
  });
}

export function WhatsAppPreview({
  businessName = 'WhatsApp Marketing Studio',
  headerType,
  headerText = '',
  headerMediaUrl = '',
  headerMediaName = '',
  bodyText,
  footerText = '',
  buttons,
  variableValues = [],
  compact = false,
}: WhatsAppPreviewProps) {
  const [imgError, setImgError] = useState(false);
  const resolvedBody = applyVariables(
    bodyText || 'Start typing your message to preview it here.',
    variableValues
  );
  const safeMediaUrl = isSafeDisplayUrl(headerMediaUrl) ? headerMediaUrl : '';

  return (
    <div
      className={`mx-auto w-full ${compact ? 'max-w-[300px]' : 'max-w-[340px]'} rounded-[28px] border-[7px] border-slate-900 bg-slate-900 overflow-hidden shadow-md`}
    >
      {/* Top Phone Notch Bar */}
      <div className="bg-[#075E54] text-white px-4 py-3 flex items-center gap-2.5">
        <div className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center text-xs font-semibold shrink-0">
          {businessName.slice(0, 1).toUpperCase()}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1">
            <p className="text-[13px] font-semibold truncate">{businessName}</p>
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
          </div>
          <p className="text-[10px] text-emerald-100 leading-tight">Official business account</p>
        </div>
      </div>

      {/* Chat Viewport */}
      <div className={`wa-chat-bg px-3 py-4 ${compact ? 'min-h-[260px]' : 'min-h-[420px]'} flex flex-col`}>
        <div className="mx-auto mb-3 text-[10px] font-medium text-slate-600 bg-white/85 px-2.5 py-0.5 rounded-md">
          Today
        </div>

        {/* Message Bubble */}
        <div className="bg-white rounded-lg rounded-tl-none overflow-hidden shadow-[0_1px_1px_rgba(0,0,0,0.08)] max-w-[96%]">
          {headerType === 'IMAGE' && (
            <div className="p-1 pb-0">
              {safeMediaUrl && !imgError ? (
                <img
                  src={safeMediaUrl}
                  alt={headerMediaName || 'Template header preview'}
                  referrerPolicy="no-referrer"
                  onError={() => setImgError(true)}
                  className="w-full h-36 object-cover rounded-md"
                />
              ) : (
                <div className="w-full h-32 rounded-md bg-gradient-to-br from-slate-100 via-violet-50 to-blue-50 flex flex-col items-center justify-center text-slate-400">
                  <ImageIcon className="w-7 h-7 mb-1" />
                  <span className="text-[11px] font-medium">Image Header</span>
                </div>
              )}
            </div>
          )}

          {headerType === 'VIDEO' && (
            <div className="p-1 pb-0">
              <div className="w-full h-32 rounded-md bg-slate-900 flex flex-col items-center justify-center text-white/80">
                <Film className="w-7 h-7 mb-1" />
                <span className="text-[11px] font-medium px-2 truncate max-w-full">
                  {headerMediaName || 'Video Header'}
                </span>
              </div>
            </div>
          )}

          {headerType === 'DOCUMENT' && (
            <div className="p-2 pb-0">
              <div className="flex items-center gap-2.5 bg-slate-100 rounded-md px-3 py-2.5">
                <FileText className="w-5 h-5 text-violet-700 shrink-0" />
                <span className="text-xs font-medium text-slate-700 truncate">
                  {headerMediaName || 'Document.pdf'}
                </span>
              </div>
            </div>
          )}

          <div className="px-3 pt-2.5 pb-2">
            {headerType === 'TEXT' && headerText.trim() && (
              <p className="text-[13.5px] font-bold text-slate-900 mb-1 leading-snug break-words">
                {headerText}
              </p>
            )}

            <div className="text-[12.5px] leading-[1.45] text-slate-800 whitespace-pre-wrap break-words">
              {renderFormattedText(resolvedBody)}
            </div>

            {footerText.trim() && (
              <p className="mt-1.5 text-[11px] text-slate-500 leading-snug break-words">
                {footerText}
              </p>
            )}

            <div className="flex items-center justify-end gap-1 mt-1 text-[10px] text-slate-400 tabular-nums">
              <span>10:24 AM</span>
              <CheckCheck className="w-3.5 h-3.5 text-sky-500" />
            </div>
          </div>

          {buttons.length > 0 && (
            <div className="border-t border-slate-100 divide-y divide-slate-100">
              {buttons.map((btn, idx) => (
                <div
                  key={idx}
                  className="px-3 py-2.5 flex items-center justify-center gap-1.5 text-[12.5px] font-medium text-[#00A884] bg-white"
                >
                  {btn.type === 'PHONE_NUMBER' && <Phone className="w-3.5 h-3.5 shrink-0" />}
                  {btn.type === 'URL' && <ExternalLink className="w-3.5 h-3.5 shrink-0" />}
                  {btn.type === 'QUICK_REPLY' && <CornerUpLeft className="w-3.5 h-3.5 shrink-0" />}
                  <span className="truncate">{btn.text || 'Button'}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Bottom Gesture Bar */}
      <div className="bg-slate-900 py-2 flex justify-center">
        <div className="w-24 h-1 rounded-full bg-slate-700" />
      </div>
    </div>
  );
}
