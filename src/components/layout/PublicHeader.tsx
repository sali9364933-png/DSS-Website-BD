import React, { useState, useRef, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ChevronDown, Menu, X, Globe } from 'lucide-react';
import { useApp } from '../../context/AppContext';

interface DropdownItem {
  label: string;
  to: string;
}

interface NavGroup {
  id: string;
  label: string;
  to?: string;
  items?: DropdownItem[];
}

export function PublicHeader() {
  const { lang, setLang, t, siteContent, user, adminSession, role } = useApp();
  const brandLogoUrl = siteContent.media?.brandLogoUrl || '';
  const location = useLocation();
  const [openDropdown, setOpenDropdown] = useState<string | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const navRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setOpenDropdown(null);
    setMobileOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (navRef.current && !navRef.current.contains(e.target as Node)) {
        setOpenDropdown(null);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const navGroups: NavGroup[] = [
    { id: 'home', label: t.nav.home, to: '/' },
    {
      id: 'about',
      label: t.nav.aboutGroup,
      items: [
        { label: t.nav.aboutDss, to: '/about' },
        { label: t.nav.lawsPolicies, to: '/about#laws' },
        { label: t.nav.citizenCharter, to: '/about#charter' },
        { label: t.nav.researchStats, to: '/research' },
      ],
    },
    {
      id: 'services',
      label: t.nav.servicesGroup,
      items: [
        { label: t.nav.citizenServices, to: '/services' },
        { label: t.nav.socialAllowances, to: '/allowances' },
        { label: t.nav.onlineApplication, to: '/apply' },
      ],
    },
    {
      id: 'directory',
      label: t.nav.directoryGroup,
      items: [
        { label: t.nav.tracking, to: '/tracking' },
        { label: t.nav.notices, to: '/notices' },
        { label: t.nav.officeDirectory, to: '/offices' },
      ],
    },
    { id: 'contact', label: t.nav.contact, to: '/contact' },
  ];

  const portalPath = (!user && !adminSession)
    ? '/login'
    : role === 'central_admin'
      ? '/dashboard/admin'
      : role === 'office_staff'
        ? '/dashboard/office'
        : role === 'researcher'
          ? '/dashboard/research'
          : '/dashboard/citizen';

  return (
    <header
      ref={navRef}
      className="sticky top-0 z-40 bg-white border-b border-emerald-900/10"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-6">
        {/* Zone 1: Single-line Brand Wordmark */}
        <Link
          to="/"
          className="flex items-center gap-2.5 text-[#16834A] font-bold text-lg tracking-tight whitespace-nowrap shrink-0"
        >
          {brandLogoUrl && (
            <img
              src={brandLogoUrl}
              alt={t.brand}
              loading="eager"
              decoding="async"
              className="w-9 h-9 object-contain shrink-0"
            />
          )}
          <span>{t.brand}</span>
        </Link>

        {/* Zone 2: Clean single-line navigation links with accessible dropdowns */}
        <nav
          aria-label="Primary Navigation"
          className="hidden lg:flex items-center gap-6"
        >
          {navGroups.map((group) =>
            group.to ? (
              <Link
                key={group.id}
                to={group.to}
                className={`text-sm font-medium whitespace-nowrap shrink-0 py-1.5 transition-colors border-b-2 ${
                  location.pathname === group.to
                    ? 'text-[#16834A] border-[#16834A]'
                    : 'text-[#263B30]/85 border-transparent hover:text-[#16834A]'
                }`}
              >
                {group.label}
              </Link>
            ) : (
              <div key={group.id} className="relative">
                <button
                  type="button"
                  aria-expanded={openDropdown === group.id}
                  onClick={() =>
                    setOpenDropdown((prev) =>
                      prev === group.id ? null : group.id
                    )
                  }
                  className="inline-flex items-center gap-1 text-sm font-medium text-[#263B30]/85 hover:text-[#16834A] py-1.5 whitespace-nowrap shrink-0 transition-colors"
                >
                  <span>{group.label}</span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform ${
                      openDropdown === group.id ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {openDropdown === group.id && group.items && (
                  <div className="absolute left-0 mt-2 w-60 bg-white border border-emerald-900/10 rounded-xl shadow-lg py-2 z-50">
                    {group.items.map((item) => (
                      <Link
                        key={item.to}
                        to={item.to}
                        className="block px-4 py-2.5 text-sm text-[#263B30] hover:bg-[#EAF5EE] hover:text-[#16834A] transition-colors"
                      >
                        {item.label}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            )
          )}
        </nav>

        {/* Zone 3: Language Switcher & Primary Portal Action */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setLang(lang === 'bn' ? 'en' : 'bn')}
            aria-label={lang === 'bn' ? 'Switch to English' : 'বাংলায় পরিবর্তন করুন'}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-emerald-900/15 text-xs font-semibold text-[#263B30] hover:bg-[#EAF5EE] transition-colors whitespace-nowrap shrink-0"
          >
            <Globe className="w-3.5 h-3.5 text-[#16834A]" />
            <span>{lang === 'bn' ? 'EN' : 'বাংলা'}</span>
          </button>

          <Link
            to={portalPath}
            className="hidden sm:inline-flex items-center px-4 py-2 rounded-lg bg-[#16834A] text-white text-xs font-semibold hover:bg-[#126B3C] transition-colors whitespace-nowrap shrink-0"
          >
            {(user || adminSession) ? t.nav.dashboardCta : t.nav.loginCta}
          </Link>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            className="lg:hidden inline-flex items-center justify-center w-11 h-11 rounded-lg border border-emerald-900/15 text-[#263B30] hover:bg-[#EAF5EE]"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <div className="lg:hidden border-t border-emerald-900/10 bg-white px-4 py-4 space-y-4 max-h-[80vh] overflow-y-auto">
          <div className="grid grid-cols-1 gap-1">
            <Link
              to="/"
              className="px-3 py-2.5 rounded-lg text-sm font-medium text-[#263B30] hover:bg-[#EAF5EE]"
            >
              {t.nav.home}
            </Link>
            <Link
              to="/about"
              className="px-3 py-2.5 rounded-lg text-sm font-medium text-[#263B30] hover:bg-[#EAF5EE]"
            >
              {t.nav.aboutDss}
            </Link>
            <Link
              to="/services"
              className="px-3 py-2.5 rounded-lg text-sm font-medium text-[#263B30] hover:bg-[#EAF5EE]"
            >
              {t.nav.citizenServices}
            </Link>
            <Link
              to="/allowances"
              className="px-3 py-2.5 rounded-lg text-sm font-medium text-[#263B30] hover:bg-[#EAF5EE]"
            >
              {t.nav.socialAllowances}
            </Link>
            <Link
              to="/apply"
              className="px-3 py-2.5 rounded-lg text-sm font-medium text-[#263B30] hover:bg-[#EAF5EE]"
            >
              {t.nav.onlineApplication}
            </Link>
            <Link
              to="/tracking"
              className="px-3 py-2.5 rounded-lg text-sm font-medium text-[#263B30] hover:bg-[#EAF5EE]"
            >
              {t.nav.tracking}
            </Link>
            <Link
              to="/notices"
              className="px-3 py-2.5 rounded-lg text-sm font-medium text-[#263B30] hover:bg-[#EAF5EE]"
            >
              {t.nav.notices}
            </Link>
            <Link
              to="/research"
              className="px-3 py-2.5 rounded-lg text-sm font-medium text-[#263B30] hover:bg-[#EAF5EE]"
            >
              {t.nav.researchStats}
            </Link>
            <Link
              to="/offices"
              className="px-3 py-2.5 rounded-lg text-sm font-medium text-[#263B30] hover:bg-[#EAF5EE]"
            >
              {t.nav.officeDirectory}
            </Link>
            <Link
              to="/contact"
              className="px-3 py-2.5 rounded-lg text-sm font-medium text-[#263B30] hover:bg-[#EAF5EE]"
            >
              {t.nav.contact}
            </Link>
          </div>
          <div className="pt-2 border-t border-emerald-900/10">
            <Link
              to={portalPath}
              className="block w-full text-center px-4 py-2.5 rounded-lg bg-[#16834A] text-white text-sm font-semibold hover:bg-[#126B3C]"
            >
              {(user || adminSession) ? t.nav.dashboardCta : t.nav.loginCta}
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
