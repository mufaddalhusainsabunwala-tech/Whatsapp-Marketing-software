import { useState } from 'react';
import { signInWithPopup } from 'firebase/auth';
import { MessageSquare, ArrowRight, ShieldCheck, CheckCircle2, Layers, Send } from 'lucide-react';
import { auth, googleProvider } from '../lib/firebase';
import { GENERATED_IMAGES } from '../types';
import { WhatsAppPreview } from './WhatsAppPreview';

export function AuthGate() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleGoogleSignIn() {
    setLoading(true);
    setError('');
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in could not be completed.';
      if (msg.includes('popup-closed-by-user')) {
        setError('Sign-in window was closed before completing authentication.');
      } else {
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-white grid grid-cols-1 lg:grid-cols-12">
      {/* Left Sign-In Panel */}
      <div className="lg:col-span-6 flex flex-col justify-between p-8 sm:p-12 lg:p-16">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-lg bg-slate-900 text-white flex items-center justify-center">
            <MessageSquare className="w-4 h-4" />
          </div>
          <span className="font-display text-lg font-bold tracking-tight text-slate-900">
            WhatsApp Marketing Studio
          </span>
        </div>

        <div className="max-w-md my-12 lg:my-0">
          <p className="text-xs font-medium text-violet-700 mb-3">
            Official WhatsApp Business Cloud API Platform
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 leading-[1.15] mb-4 [text-wrap:balance]">
            Build approved templates and run compliant campaigns.
          </h1>
          <p className="text-base text-slate-600 leading-relaxed mb-8">
            Design rich message templates with live mobile previews, organize opted-in contacts,
            dispatch campaigns through Meta&apos;s official Cloud API, and inspect delivery reports
            from one workspace.
          </p>

          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={loading}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-3 px-6 py-3.5 text-sm font-semibold text-white bg-violet-700 hover:bg-violet-800 disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
          >
            {loading ? 'Signing in...' : 'Continue with Google'}
            <ArrowRight className="w-4 h-4" />
          </button>

          {error && (
            <p className="mt-4 text-sm text-red-600" role="alert">
              {error}
            </p>
          )}

          <div className="mt-10 pt-8 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-5 text-sm">
            <div>
              <Layers className="w-4 h-4 text-blue-600 mb-2" />
              <p className="font-medium text-slate-900">Template Studio</p>
              <p className="text-xs text-slate-500 mt-0.5">Headers, variables & CTAs</p>
            </div>
            <div>
              <Send className="w-4 h-4 text-violet-700 mb-2" />
              <p className="font-medium text-slate-900">Cloud API Dispatch</p>
              <p className="text-xs text-slate-500 mt-0.5">Rate limits & retry queue</p>
            </div>
            <div>
              <ShieldCheck className="w-4 h-4 text-emerald-600 mb-2" />
              <p className="font-medium text-slate-900">Opt-in Safeguards</p>
              <p className="text-xs text-slate-500 mt-0.5">Strict consent enforcement</p>
            </div>
          </div>
        </div>

        <p className="text-xs text-slate-500 flex items-center gap-2">
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
          Every workspace is isolated to its authenticated account. Access tokens stay on the server.
        </p>
      </div>

      {/* Right Dark Navy Preview Panel */}
      <div className="hidden lg:flex lg:col-span-6 bg-[#0F172A] items-center justify-center p-12 relative overflow-hidden">
        <div
          className="absolute inset-0 opacity-30 pointer-events-none"
          style={{
            backgroundImage:
              'radial-gradient(circle at 20% 25%, rgba(109, 40, 217, 0.5), transparent 45%), radial-gradient(circle at 80% 75%, rgba(37, 99, 235, 0.45), transparent 50%)',
          }}
        />
        <div className="relative z-10 flex flex-col items-center gap-5">
          <WhatsAppPreview
            businessName="Wool & Atelier"
            headerType="IMAGE"
            headerMediaUrl={GENERATED_IMAGES.woolCare}
            headerMediaName="wool-care.jpg"
            bodyText="Hello {{1}}, thank you for choosing *{{2}}*. Gently brush after wear and hand-wash cool to keep natural fibers soft for years."
            footerText="Reply STOP anytime to unsubscribe"
            variableValues={['Aarav', 'Merino Crewneck']}
            buttons={[
              { type: 'PHONE_NUMBER', text: 'Call Now', phoneNumber: '+919876543210' },
              { type: 'URL', text: 'Visit Our Website', url: 'https://example.com' },
            ]}
          />
          <p className="text-xs text-slate-400">
            Live interactive template preview synced with Meta Cloud API specs
          </p>
        </div>
      </div>
    </div>
  );
}
