import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Globe,
  LogOut,
  Menu,
  X,
  ArrowLeft,
  User as UserIcon,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { SafeImage } from '../ui/StateDisplay';

export interface DashboardNavItem {
  id: string;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
}

export function DashboardLayout({
  portalTitle,
  items,
  activeSection,
  onSelectSection,
  children,
}: {
  portalTitle: string;
  items: DashboardNavItem[];
  activeSection: string;
  onSelectSection: (id: string) => void;
  children: React.ReactNode;
}) {
  const { lang, setLang, siteContent, user, adminSession, role, logout } = useApp();
  const navigate = useNavigate();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const brandLogoUrl = siteContent.media?.brandLogoUrl || '';
  const avatarUrl = user?.photoURL || siteContent.media?.officerAvatarUrl || '';

  return (
    <div className="min-h-screen bg-[#F7FAF8] text-[#263B30] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 xl:w-72 flex-col bg-white border-r border-emerald-900/10 shrink-0">
        <div className="h-16 px-5 border-b border-emerald-900/10 flex items-center gap-2.5">
          {brandLogoUrl && (
            <img
              src={brandLogoUrl}
              alt={portalTitle}
              loading="eager"
              decoding="async"
              className="w-8 h-8 object-contain shrink-0"
            />
          )}
          <span className="font-bold text-sm text-[#16834A] truncate">
            {portalTitle}
          </span>
        </div>

        <nav className="flex-1 p-4 space-y-1 overflow-y-auto" aria-label="Dashboard sections">
          {items.map((item) => {
            const Icon = item.Icon;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectSection(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors text-left ${
                  active
                    ? 'bg-[#EAF5EE] text-[#16834A] font-semibold'
                    : 'text-[#263B30]/80 hover:bg-[#F7FAF8] hover:text-[#16834A]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-emerald-900/10 space-y-3">
          <Link
            to="/"
            className="flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold text-[#263B30]/75 hover:bg-[#EAF5EE] hover:text-[#16834A]"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>{lang === 'bn' ? 'পাবলিক পোর্টালে ফিরুন' : 'Back to Public Site'}</span>
          </Link>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Contextual Top Bar */}
        <header className="h-16 bg-white border-b border-emerald-900/10 px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen((prev) => !prev)}
              aria-label="Toggle dashboard menu"
              className="lg:hidden inline-flex items-center justify-center w-10 h-10 rounded-lg border border-emerald-900/15 text-[#263B30]"
            >
              {drawerOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
            <div className="text-sm font-medium text-[#263B30]/70 truncate">
              <span>{portalTitle}</span>
              <span className="mx-2" aria-hidden="true">/</span>
              <span className="text-[#263B30] font-semibold">
                {items.find((i) => i.id === activeSection)?.label || ''}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setLang(lang === 'bn' ? 'en' : 'bn')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-900/15 text-xs font-semibold text-[#263B30] hover:bg-[#EAF5EE] whitespace-nowrap"
            >
              <Globe className="w-3.5 h-3.5 text-[#16834A]" />
              <span>{lang === 'bn' ? 'EN' : 'বাংলা'}</span>
            </button>

            <div className="hidden sm:flex items-center gap-2.5 pl-2 border-l border-emerald-900/10">
              <div className="w-8 h-8 rounded-full overflow-hidden border border-emerald-900/15 shrink-0 bg-[#EAF5EE] text-[#16834A] flex items-center justify-center">
                {avatarUrl ? (
                  <SafeImage
                    src={avatarUrl}
                    alt={user?.displayName || 'User'}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <UserIcon className="w-4 h-4" />
                )}
              </div>
              <div className="text-xs leading-tight max-w-[140px]">
                <div className="font-semibold text-[#263B30] truncate">
                  {user?.displayName || adminSession?.username || 'User'}
                </div>
                <div className="text-[#263B30]/60 font-mono truncate">{role}</div>
              </div>
            </div>

            <button
              type="button"
              onClick={async () => {
                await logout();
                navigate('/login');
              }}
              aria-label={lang === 'bn' ? 'সাইন আউট' : 'Sign Out'}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FCE8E8] text-[#991B1B] text-xs font-semibold hover:bg-red-100 whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden md:inline">
                {lang === 'bn' ? 'সাইন আউট' : 'Sign Out'}
              </span>
            </button>
          </div>
        </header>

        {/* Mobile Drawer */}
        {drawerOpen && (
          <div className="lg:hidden bg-white border-b border-emerald-900/10 p-4 space-y-1">
            {items.map((item) => {
              const Icon = item.Icon;
              const active = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onSelectSection(item.id);
                    setDrawerOpen(false);
                  }}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium text-left ${
                    active
                      ? 'bg-[#EAF5EE] text-[#16834A] font-semibold'
                      : 'text-[#263B30]/80'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
            <Link
              to="/"
              className="flex items-center gap-2 px-3.5 py-2.5 rounded-lg text-sm font-medium text-[#16834A]"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{lang === 'bn' ? 'পাবলিক সাইট' : 'Public Site'}</span>
            </Link>
          </div>
        )}

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
