import React, { useState } from 'react';
import {
  BellRing,
  ClipboardCheck,
  FilePlus2,
  FileSearch,
  Home,
  LayoutDashboard,
  LogOut,
  Menu,
  ScanSearch,
  Settings,
  Users,
  X,
} from 'lucide-react';
import { AuthUser, UserRole } from '../../shared/types.ts';
import { BrandMark } from './ui/Primitives.tsx';

export type ViewId =
  | 'home'
  | 'dashboard'
  | 'scanner'
  | 'report'
  | 'tracking'
  | 'community'
  | 'alerts'
  | 'reviewer'
  | 'admin';

const VIEW_LABELS: Record<ViewId, string> = {
  home: 'Home',
  dashboard: 'Dashboard',
  scanner: 'Phishing Scanner',
  report: 'Report a Threat',
  tracking: 'My Report Tracking',
  community: 'Community Reports',
  alerts: 'Campus Alert Board',
  reviewer: 'Reviewer Queue',
  admin: 'Admin Console',
};

interface AppShellProps {
  user: AuthUser;
  activeView: ViewId;
  onNavigate: (view: ViewId) => void;
  onLogout: () => void;
  children: React.ReactNode;
}

export function AppShell({ user, activeView, onNavigate, onLogout, children }: AppShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const isReviewerOrAdmin = user.role === UserRole.REVIEWER || user.role === UserRole.ADMIN;
  const isAdmin = user.role === UserRole.ADMIN;

  const primaryNav: Array<{ id: ViewId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'scanner', label: 'Phishing Scanner', icon: ScanSearch },
    { id: 'report', label: 'Report a Threat', icon: FilePlus2 },
    { id: 'tracking', label: 'My Tracking', icon: FileSearch },
    { id: 'community', label: 'Community Reports', icon: Users },
    { id: 'alerts', label: 'Alert Board', icon: BellRing },
  ];

  const staffNav: Array<{ id: ViewId; label: string; icon: React.ComponentType<{ className?: string }> }> = [];
  if (isReviewerOrAdmin) {
    staffNav.push({ id: 'reviewer', label: 'Reviewer Queue', icon: ClipboardCheck });
  }
  if (isAdmin) {
    staffNav.push({ id: 'admin', label: 'Admin Console', icon: Settings });
  }

  const handleNav = (id: ViewId) => {
    onNavigate(id);
    setMobileOpen(false);
  };

  const roleLabel =
    user.role === UserRole.ADMIN
      ? 'College Admin'
      : user.role === UserRole.REVIEWER
        ? 'Reviewer'
        : 'Student';

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#190D33] border-r border-[rgba(216,180,254,0.20)]">
      <div className="px-5 py-5 border-b border-[rgba(216,180,254,0.17)] flex items-center justify-between">
        <BrandMark />
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="lg:hidden p-1.5 rounded-lg text-[#9B95BA] hover:text-white"
          aria-label="Close navigation"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-5 space-y-6" aria-label="Primary navigation">
        <div className="space-y-1">
          {primaryNav.map((item) => {
            const Icon = item.icon;
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[#38BDF8]/12 text-[#7DD3FC]'
                    : 'text-[#A5A0C4] hover:text-white hover:bg-[#382069]'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </div>

        {staffNav.length > 0 && (
          <div className="space-y-1 pt-4 border-t border-[rgba(216,180,254,0.17)]">
            <div className="px-3 pb-1.5 text-[11px] font-medium text-[#7F7A9F]">
              Authorised Staff
            </div>
            {staffNav.map((item) => {
              const Icon = item.icon;
              const active = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNav(item.id)}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[#8B5CF6]/18 text-[#C4B5FD]'
                      : 'text-[#A5A0C4] hover:text-white hover:bg-[#382069]'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </div>
        )}
      </nav>

      {/* Account Footer */}
      <div className="p-4 border-t border-[rgba(216,180,254,0.17)] space-y-3">
        <div className="px-2">
          <div className="text-sm font-semibold text-white truncate">{user.fullName}</div>
          <div className="text-xs text-[#7DD3FC] font-medium mt-0.5">{roleLabel}</div>
          <div className="text-[11px] text-[#8E88B0] truncate mt-0.5">{user.email}</div>
        </div>
        <button
          type="button"
          onClick={onLogout}
          className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-lg bg-[#382069] border border-[rgba(216,180,254,0.24)] text-xs font-medium text-[#CFCBE6] hover:text-white hover:border-[#FB7185]/45 transition-colors cursor-pointer"
        >
          <LogOut className="h-3.5 w-3.5" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-transparent flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 fixed inset-y-0 left-0 z-30">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/70"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-64 max-w-[82vw] h-full">{sidebarContent}</aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        <header className="sticky top-0 z-20 h-14 bg-[#221242]/90 backdrop-blur-md border-b border-[rgba(216,180,254,0.17)] px-4 sm:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 -ml-2 rounded-lg text-[#C9C4E4] hover:text-white hover:bg-[#382069]"
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2.5 text-sm min-w-0">
              <span className="hidden md:inline font-display font-bold tracking-tight bg-gradient-to-r from-white via-[#7DD3FC] to-[#D8B4FE] bg-clip-text text-transparent whitespace-nowrap">
                PhishDesk – Aditya Campus Shield
              </span>
              <span className="hidden md:inline text-[#9E8EC4]" aria-hidden="true">·</span>
              <span className="text-[#E9E4FA] font-medium truncate">{VIEW_LABELS[activeView]}</span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => handleNav('report')}
            className="px-3.5 py-1.5 rounded-lg bg-[#38BDF8] text-[#07111F] text-xs font-semibold hover:bg-[#7DD3FC] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            Report Threat
          </button>
        </header>

        <main className="flex-1 px-4 sm:px-8 py-8 max-w-[1320px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
