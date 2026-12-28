import {
  LayoutDashboard,
  FilePlus2,
  Library,
  Megaphone,
  Users,
  BarChart3,
  KeyRound,
  UserCog,
  MessageSquare,
  X,
  LogOut,
} from 'lucide-react';
import type { NavSection, UserProfile } from '../types';
import { GENERATED_IMAGES } from '../types';

interface SidebarProps {
  active: NavSection;
  onSelect: (section: NavSection) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  user: UserProfile | null;
  apiMode: 'live' | 'demo';
  onSignOut: () => void;
}

const NAV_ITEMS: Array<{ id: NavSection; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'create-template', label: 'Create Template', icon: FilePlus2 },
  { id: 'template-library', label: 'Template Library', icon: Library },
  { id: 'campaigns', label: 'Campaigns', icon: Megaphone },
  { id: 'contacts', label: 'Contacts', icon: Users },
  { id: 'reports', label: 'Campaign Reports', icon: BarChart3 },
];

const SETTINGS_ITEMS: Array<{ id: NavSection; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'whatsapp-settings', label: 'WhatsApp API Settings', icon: KeyRound },
  { id: 'account-settings', label: 'Account Settings', icon: UserCog },
];

export function Sidebar({
  active,
  onSelect,
  mobileOpen,
  onCloseMobile,
  user,
  apiMode,
  onSignOut,
}: SidebarProps) {
  function handleNav(id: NavSection) {
    onSelect(id);
    onCloseMobile();
  }

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#0F172A] text-slate-200 w-64 border-r border-slate-800">
      {/* Brand */}
      <div className="h-16 px-5 flex items-center justify-between border-b border-slate-800 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-violet-600 to-blue-600 text-white flex items-center justify-center shrink-0">
            <MessageSquare className="w-4 h-4" />
          </div>
          <span className="font-display text-[15px] font-bold tracking-tight text-white truncate">
            WhatsApp Studio
          </span>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="lg:hidden text-slate-400 hover:text-white p-1 cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Main Nav */}
      <nav className="flex-1 overflow-y-auto px-3 py-5 space-y-6" aria-label="Main navigation">
        <div className="space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = active === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-[13.5px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  isActive
                    ? 'bg-violet-600 text-white'
                    : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </div>

        <div className="pt-5 border-t border-slate-800 space-y-1">
          <p className="px-3 mb-2 text-[11px] font-medium text-slate-500">Configuration</p>
          {SETTINGS_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = active === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-[13.5px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  isActive
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Account Footer */}
      <div className="p-4 border-t border-slate-800 shrink-0">
        <button
          type="button"
          onClick={() => handleNav('whatsapp-settings')}
          className="w-full text-left px-3 py-2 mb-3 rounded-lg bg-slate-800/70 hover:bg-slate-800 transition-colors cursor-pointer"
        >
          <p className="text-[11px] text-slate-400">Cloud API Mode</p>
          <p className="text-xs font-medium text-white mt-0.5">
            {apiMode === 'live' ? 'Live Meta API Connected' : 'Demo Preview Mode'}
          </p>
        </button>

        <div className="flex items-center gap-2.5 px-1">
          <img
            src={user?.photoUrl || GENERATED_IMAGES.avatarOwner}
            alt={user?.displayName || 'Workspace owner'}
            referrerPolicy="no-referrer"
            className="w-8 h-8 rounded-full object-cover bg-slate-700 shrink-0"
          />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-white truncate">
              {user?.displayName || 'Account'}
            </p>
            <p className="text-[11px] text-slate-400 truncate">{user?.email || ''}</p>
          </div>
          <button
            type="button"
            onClick={onSignOut}
            title="Sign out"
            aria-label="Sign out"
            className="p-1.5 text-slate-400 hover:text-white rounded-md hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Fixed Sidebar */}
      <aside className="hidden lg:block fixed inset-y-0 left-0 z-30 w-64">{sidebarContent}</aside>

      {/* Mobile Slide-Over Drawer */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-40 flex">
          <div
            className="fixed inset-0 bg-slate-950/60"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-50 flex">{sidebarContent}</div>
        </div>
      )}
    </>
  );
}
