import React, { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { Search, ArrowRight } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { EmptyState } from '../../components/ui/StateDisplay';
import { OngoingProgramsSection } from '../../components/ui/OngoingProgramsSection';
import { DSS_ONGOING_PROGRAMS_2026, OngoingProgramCategory } from '../../data/ongoingPrograms2026';
import { DssService } from '../../types/dss';

export function ServicesPage({ allowancesOnly = false }: { allowancesOnly?: boolean }) {
  const { lang, t, servicesList } = useApp();
  const [searchParams] = useSearchParams();
  const { hash } = useLocation();
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<string>(allowancesOnly ? 'allowance' : 'all');

  const validSectorIds = useMemo(
    () => new Set(DSS_ONGOING_PROGRAMS_2026.map((c) => c.id)),
    []
  );
  const sectorParam = searchParams.get('sector');
  const resolvedDefaultSector: OngoingProgramCategory['id'] | 'all' =
    sectorParam && validSectorIds.has(sectorParam as OngoingProgramCategory['id'])
      ? (sectorParam as OngoingProgramCategory['id'])
      : allowancesOnly
        ? 'social-security'
        : 'all';

  useEffect(() => {
    if (hash === '#programs-2026') {
      const el = document.getElementById('programs-2026');
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
  }, [hash, resolvedDefaultSector]);

  const categories: { id: string; bn: string; en: string }[] = [
    { id: 'all', bn: 'সকল সেবা', en: 'All Services' },
    { id: 'allowance', bn: 'সামাজিক ভাতা', en: 'Allowances' },
    { id: 'disability', bn: 'প্রতিবন্ধী সেবা', en: 'Disability' },
    { id: 'child_welfare', bn: 'শিশু ও শিক্ষা', en: 'Child & Stipend' },
    { id: 'training', bn: 'প্রশিক্ষণ', en: 'Training' },
    { id: 'rehabilitation', bn: 'পুনর্বাসন ও সংস্থা', en: 'Rehabilitation' },
  ];

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return servicesList.filter((srv: DssService) => {
      const catMatch = category === 'all' || srv.category === category;
      if (!catMatch) return false;
      if (!q) return true;
      return (
        srv.titleBn.toLowerCase().includes(q) ||
        srv.titleEn.toLowerCase().includes(q) ||
        srv.summaryBn.toLowerCase().includes(q) ||
        srv.summaryEn.toLowerCase().includes(q)
      );
    });
  }, [search, category, servicesList]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
      <div className="bg-white border border-emerald-900/10 rounded-2xl p-8 space-y-5">
        <div className="space-y-2">
          <p className="text-xs font-semibold text-[#16834A]">
            {allowancesOnly ? t.nav.socialAllowances : t.nav.citizenServices}
          </p>
          <h1 className="text-3xl font-bold text-[#263B30]">
            {allowancesOnly ? t.home.allowancesTitle : t.home.servicesTitle}
          </h1>
          <p className="text-sm text-[#263B30]/75 max-w-2xl">
            {allowancesOnly ? t.home.allowancesSubtitle : t.home.servicesSubtitle}
          </p>
        </div>

        {/* Filter & Search Controls */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pt-2">
          <div className="flex flex-wrap items-center gap-1.5 p-1 bg-[#F7FAF8] rounded-xl border border-emerald-900/10">
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategory(cat.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  category === cat.id
                    ? 'bg-[#16834A] text-white'
                    : 'text-[#263B30]/75 hover:text-[#16834A]'
                }`}
              >
                {lang === 'bn' ? cat.bn : cat.en}
              </button>
            ))}
          </div>

          <div className="relative w-full lg:w-72">
            <Search className="w-4 h-4 text-[#263B30]/50 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={lang === 'bn' ? 'সেবা খুঁজুন...' : 'Search services...'}
              className="w-full pl-10 pr-4 py-2 rounded-lg border border-emerald-900/20 text-sm focus:border-[#16834A] outline-none"
            />
          </div>
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title={lang === 'bn' ? 'কোনো সেবা পাওয়া যায়নি' : 'No matching services found'}
          description={
            lang === 'bn'
              ? 'অনুসন্ধানের শব্দ পরিবর্তন করে অথবা সকল ক্যাটাগরি নির্বাচন করে চেষ্টা করুন।'
              : 'Try clearing the search query or switching back to all service categories.'
          }
          actionLabel={lang === 'bn' ? 'ফিল্টার রিসেট করুন' : 'Reset Filters'}
          onAction={() => {
            setSearch('');
            setCategory('all');
          }}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filtered.map((srv, idx) => (
            <div
              key={srv.serviceId}
              className="bg-white border border-emerald-900/10 rounded-xl p-6 flex flex-col justify-between gap-4"
            >
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-xs text-[#263B30]/65">
                  <span className="font-mono font-bold text-[#16834A] tabular-nums">
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {srv.isOnlineEnabled
                      ? lang === 'bn'
                        ? 'অনলাইন আবেদনযোগ্য'
                        : 'Online Enabled'
                      : lang === 'bn'
                        ? 'কার্যালয় জরিপ ভিত্তিক'
                        : 'Office Survey Intake'}
                  </span>
                </div>
                <h2 className="text-lg font-bold text-[#263B30]">
                  {lang === 'bn' ? srv.titleBn : srv.titleEn}
                </h2>
                <p className="text-sm text-[#263B30]/75 leading-relaxed">
                  {lang === 'bn' ? srv.summaryBn : srv.summaryEn}
                </p>
                <div className="bg-[#EAF5EE]/60 rounded-lg p-3 text-xs text-[#263B30]/85 leading-relaxed">
                  <span className="font-semibold text-[#16834A]">
                    {lang === 'bn' ? 'যোগ্যতা: ' : 'Eligibility: '}
                  </span>
                  {lang === 'bn' ? srv.eligibilityBn : srv.eligibilityEn}
                </div>
              </div>

              <div className="pt-3 border-t border-emerald-900/10 flex items-center justify-between">
                <Link
                  to={`/apply?service=${srv.serviceId}`}
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#16834A] hover:underline"
                >
                  <span>{lang === 'bn' ? 'অনলাইনে আবেদন' : 'Apply Online'}</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Full FY 2026-27 Ongoing Programs Directory across all 10 sectors */}
      <OngoingProgramsSection
        id="programs-2026"
        defaultCategory={resolvedDefaultSector}
      />
    </div>
  );
}
