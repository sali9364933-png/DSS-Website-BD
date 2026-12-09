import React, { useMemo, useState } from 'react';
import { Building2, Mail, Phone, Search } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { EmptyState } from '../../components/ui/StateDisplay';

export function OfficesPage() {
  const { lang, t, officesList } = useApp();
  const [search, setSearch] = useState('');
  const [level, setLevel] = useState<string>('all');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return officesList.filter((off) => {
      if (off.isActive === false) return false;
      const lvlMatch = level === 'all' || off.level === level;
      if (!lvlMatch) return false;
      if (!q) return true;
      return (
        off.nameBn.toLowerCase().includes(q) ||
        off.nameEn.toLowerCase().includes(q) ||
        off.division.toLowerCase().includes(q) ||
        off.district.toLowerCase().includes(q)
      );
    });
  }, [search, level, officesList]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
      <div className="bg-white border border-emerald-900/10 rounded-2xl p-8 space-y-5">
        <div className="space-y-2">
          <p className="text-xs font-semibold text-[#16834A]">{t.nav.officeDirectory}</p>
          <h1 className="text-3xl font-bold text-[#263B30]">{t.home.directoryTitle}</h1>
          <p className="text-sm text-[#263B30]/75">
            {lang === 'bn'
              ? 'বিভাগীয়, জেলা ও উপজেলা পর্যায়ের কার্যালয় তালিকা। প্রদর্শিত ফোন ও ইমেইল কাল্পনিক।'
              : 'Sample demonstration office directory. Listed phone numbers and emails are fictional placeholders.'}
          </p>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex flex-wrap gap-1.5 p-1 bg-[#F7FAF8] rounded-xl border border-emerald-900/10">
            {[
              { id: 'all', bn: 'সকল স্তর', en: 'All Levels' },
              { id: 'headquarters', bn: 'সদর দপ্তর', en: 'HQ' },
              { id: 'division', bn: 'বিভাগীয়', en: 'Divisional' },
              { id: 'district', bn: 'জেলা', en: 'District' },
              { id: 'upazila', bn: 'উপজেলা', en: 'Upazila' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setLevel(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  level === tab.id
                    ? 'bg-[#16834A] text-white'
                    : 'text-[#263B30]/75 hover:text-[#16834A]'
                }`}
              >
                {lang === 'bn' ? tab.bn : tab.en}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-[#263B30]/50 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={lang === 'bn' ? 'জেলা বা বিভাগ খুঁজুন...' : 'Search division or district...'}
              className="w-full pl-10 pr-4 py-2 rounded-lg border border-emerald-900/20 text-sm focus:border-[#16834A] outline-none"
            />
          </div>
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title={lang === 'bn' ? 'কোনো কার্যালয় পাওয়া যায়নি' : 'No offices matched'}
          description={
            lang === 'bn'
              ? 'অনুগ্রহ করে অনুসন্ধান শব্দ বা ফিল্টার পরিবর্তন করুন।'
              : 'Try adjusting the office level filter or search keyword.'
          }
          actionLabel={lang === 'bn' ? 'সব দেখান' : 'Show All'}
          onAction={() => {
            setSearch('');
            setLevel('all');
          }}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filtered.map((office) => (
            <div
              key={office.officeId}
              className="bg-white border border-emerald-900/10 rounded-xl p-6 space-y-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="w-9 h-9 rounded-lg bg-[#EAF5EE] text-[#16834A] flex items-center justify-center shrink-0">
                  <Building2 className="w-4 h-4" />
                </div>
                <span className="text-xs font-mono text-[#263B30]/60 uppercase">
                  {office.level}
                </span>
              </div>
              <div>
                <h2 className="text-base font-bold text-[#263B30]">
                  {lang === 'bn' ? office.nameBn : office.nameEn}
                </h2>
                <p className="text-xs text-[#263B30]/70 mt-1">
                  {office.division} · {office.district}
                </p>
              </div>
              <div className="pt-3 border-t border-emerald-900/10 space-y-1.5 text-xs text-[#263B30]/80">
                <div className="flex items-center gap-2">
                  <Phone className="w-3.5 h-3.5 text-[#16834A]" />
                  <span className="font-mono tabular-nums">{office.demoPhone}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Mail className="w-3.5 h-3.5 text-[#16834A]" />
                  <span className="font-mono">{office.demoEmail}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
