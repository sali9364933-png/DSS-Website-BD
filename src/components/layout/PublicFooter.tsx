import React from 'react';
import { Link } from 'react-router-dom';
import { ExternalLink, PhoneCall } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { toTelHref } from '../ui/EmergencyHelplinesSection';

export function PublicFooter() {
  const { lang, t, siteContent } = useApp();
  const emergencyContent = siteContent[lang];
  const helplines = emergencyContent.emergencyHelplines || [];
  const brandLogoUrl = siteContent.media?.brandLogoUrl || '';

  return (
    <footer className="bg-white border-t border-emerald-900/10 text-[#263B30]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-10">
          {/* Column 1: Brand & Agency Credit */}
          <div className="space-y-3">
            <div className="flex items-center gap-2.5">
              {brandLogoUrl && (
                <img
                  src={brandLogoUrl}
                  alt={t.brand}
                  loading="lazy"
                  decoding="async"
                  className="w-9 h-9 object-contain shrink-0"
                />
              )}
              <h2 className="text-base font-bold text-[#16834A]">{t.brand}</h2>
            </div>
            <p className="text-sm text-[#263B30]/75 leading-relaxed">
              {t.tagline}
            </p>
            <p className="text-xs font-medium text-[#263B30]/85 pt-2">
              {t.footer.developedBy}
            </p>
            <p className="text-xs text-[#263B30]/60">
              {lang === 'bn'
                ? 'প্রস্তাবিত জাতীয় সামাজিক সেবা ডিজিটাইজেশন মডেল'
                : 'Proposed National Social Services Digitization Model'}
            </p>
          </div>

          {/* Column 2: Quick Navigation */}
          <div>
            <h3 className="text-sm font-semibold text-[#263B30] mb-4">
              {t.footer.quickLinks}
            </h3>
            <ul className="space-y-2.5 text-sm text-[#263B30]/75">
              <li>
                <Link to="/about" className="hover:text-[#16834A] transition-colors">
                  {t.nav.aboutDss}
                </Link>
              </li>
              <li>
                <Link to="/services" className="hover:text-[#16834A] transition-colors">
                  {t.nav.citizenServices}
                </Link>
              </li>
              <li>
                <Link to="/allowances" className="hover:text-[#16834A] transition-colors">
                  {t.nav.socialAllowances}
                </Link>
              </li>
              <li>
                <Link to="/apply" className="hover:text-[#16834A] transition-colors">
                  {t.nav.onlineApplication}
                </Link>
              </li>
              <li>
                <Link to="/tracking" className="hover:text-[#16834A] transition-colors">
                  {t.nav.tracking}
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 3: Information & Portals */}
          <div>
            <h3 className="text-sm font-semibold text-[#263B30] mb-4">
              {t.footer.portals}
            </h3>
            <ul className="space-y-2.5 text-sm text-[#263B30]/75">
              <li>
                <Link to="/login" className="hover:text-[#16834A] transition-colors">
                  {t.nav.loginCta}
                </Link>
              </li>
              <li>
                <Link to="/dashboard/citizen" className="hover:text-[#16834A] transition-colors">
                  {t.dashboards.citizen}
                </Link>
              </li>
              <li>
                <Link to="/dashboard/office" className="hover:text-[#16834A] transition-colors">
                  {t.dashboards.office}
                </Link>
              </li>
              <li>
                <Link to="/dashboard/research" className="hover:text-[#16834A] transition-colors">
                  {t.dashboards.research}
                </Link>
              </li>
              <li>
                <Link to="/dashboard/admin" className="hover:text-[#16834A] transition-colors">
                  {t.dashboards.admin}
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 4: Directory & Resources */}
          <div>
            <h3 className="text-sm font-semibold text-[#263B30] mb-4">
              {t.home.linksTitle}
            </h3>
            <ul className="space-y-2.5 text-sm text-[#263B30]/75">
              <li>
                <Link to="/notices" className="hover:text-[#16834A] transition-colors">
                  {t.nav.notices}
                </Link>
              </li>
              <li>
                <Link to="/offices" className="hover:text-[#16834A] transition-colors">
                  {t.nav.officeDirectory}
                </Link>
              </li>
              <li>
                <Link to="/research" className="hover:text-[#16834A] transition-colors">
                  {t.nav.researchStats}
                </Link>
              </li>
              <li>
                <Link to="/contact" className="inline-flex items-center gap-1 hover:text-[#16834A] transition-colors">
                  <span>{t.nav.contact}</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </Link>
              </li>
            </ul>
          </div>
        </div>

        {helplines.length > 0 && (
          <div className="mt-8 pt-6 border-t border-emerald-900/10 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <span className="text-xs font-bold text-[#991B1B] shrink-0">
              {emergencyContent.emergencyTitle}:
            </span>
            <div className="flex flex-wrap items-center gap-3">
              {helplines.map((item, idx) => (
                <a
                  key={`${item.number}-${idx}`}
                  href={toTelHref(item.number)}
                  title={item.description}
                  className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#EAF5EE] border border-emerald-900/10 text-xs text-[#263B30] hover:border-[#16834A] transition-colors"
                >
                  <PhoneCall className="w-3.5 h-3.5 text-[#16834A]" />
                  <span className="font-semibold">{item.title}:</span>
                  <span className="font-mono font-bold text-[#16834A] tabular-nums">
                    {item.number}
                  </span>
                </a>
              ))}
            </div>
          </div>
        )}

        <div className="mt-6 pt-6 border-t border-emerald-900/10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[#263B30]/65">
          <span>{t.footer.copyright}</span>
          <span>{t.footer.demoNotice}</span>
        </div>
      </div>
    </footer>
  );
}
