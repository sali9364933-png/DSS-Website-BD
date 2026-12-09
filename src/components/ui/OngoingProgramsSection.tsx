import React, { useEffect, useMemo, useState } from 'react';
import { ExternalLink, Layers, Search, Users, Wallet, Building2 } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  DSS_ONGOING_PROGRAMS_2026,
  DSS_VISION_MISSION,
  OngoingProgramCategory,
} from '../../data/ongoingPrograms2026';

interface OngoingProgramsSectionProps {
  id?: string;
  defaultCategory?: OngoingProgramCategory['id'] | 'all';
}

export function OngoingProgramsSection({
  id = 'programs-2026',
  defaultCategory = 'all',
}: OngoingProgramsSectionProps) {
  const { lang } = useApp();
  const bn = lang === 'bn';
  const [selectedCategory, setSelectedCategory] = useState<
    OngoingProgramCategory['id'] | 'all'
  >(defaultCategory);
  const [query, setQuery] = useState('');

  useEffect(() => {
    setSelectedCategory(defaultCategory);
  }, [defaultCategory]);

  const filteredCategories = useMemo(() => {
    const q = query.trim().toLowerCase();
    return DSS_ONGOING_PROGRAMS_2026.filter(
      (cat) => selectedCategory === 'all' || cat.id === selectedCategory
    )
      .map((cat) => {
        if (!q) return cat;
        const items = cat.items.filter(
          (item) =>
            item.titleBn.toLowerCase().includes(q) ||
            item.titleEn.toLowerCase().includes(q) ||
            item.detailsBn.toLowerCase().includes(q) ||
            item.detailsEn.toLowerCase().includes(q) ||
            (item.budgetBn || '').toLowerCase().includes(q) ||
            (item.beneficiariesBn || '').toLowerCase().includes(q)
        );
        return { ...cat, items };
      })
      .filter((cat) => cat.items.length > 0);
  }, [selectedCategory, query]);

  return (
    <section id={id} className="space-y-6 pt-4">
      <div className="bg-white border border-emerald-900/10 rounded-2xl p-6 sm:p-8 space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="space-y-2 max-w-3xl">
            <p className="text-xs font-semibold text-[#16834A] flex items-center gap-1.5">
              <Layers className="w-4 h-4" />
              <span>
                {bn
                  ? DSS_VISION_MISSION.fiscalYearBn
                  : DSS_VISION_MISSION.fiscalYearEn}
              </span>
            </p>
            <h2 className="text-2xl sm:text-3xl font-bold text-[#263B30]">
              {bn
                ? 'সমাজসেবা অধিদপ্তরের চলমান কর্মসূচি ও কার্যক্রমসমূহ'
                : 'Ongoing Programs & Operations (FY 2026-27)'}
            </h2>
            <p className="text-sm text-[#263B30]/75 leading-relaxed">
              {bn
                ? 'সামাজিক নিরাপত্তা, দারিদ্র্য নিরসন, দক্ষতা উন্নয়ন, শিশু সুরক্ষা, প্রতিবন্ধী কল্যাণ ও উন্নয়ন প্রকল্পের খাতভিত্তিক পূর্ণাঙ্গ তথ্য।'
                : 'Sector-wise official summary of social safety nets, poverty alleviation, vocational training, child protection, disability welfare, and development projects.'}
            </p>
          </div>

          <div className="relative w-full lg:w-72 shrink-0">
            <Search className="w-4 h-4 text-[#263B30]/50 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={bn ? 'কর্মসূচি বা খাত খুঁজুন...' : 'Search programs or budget...'}
              className="w-full pl-10 pr-4 py-2 rounded-lg border border-emerald-900/20 text-sm focus:border-[#16834A] outline-none"
            />
          </div>
        </div>

        {/* Category Filter Bar */}
        <div className="flex flex-wrap gap-1.5 p-1.5 bg-[#F7FAF8] rounded-xl border border-emerald-900/10">
          <button
            type="button"
            onClick={() => setSelectedCategory('all')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              selectedCategory === 'all'
                ? 'bg-[#16834A] text-white'
                : 'text-[#263B30]/75 hover:text-[#16834A]'
            }`}
          >
            {bn ? 'সকল খাত (১০টি)' : 'All Sectors (10)'}
          </button>
          {DSS_ONGOING_PROGRAMS_2026.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCategory(cat.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                selectedCategory === cat.id
                  ? 'bg-[#16834A] text-white'
                  : 'text-[#263B30]/75 hover:text-[#16834A]'
              }`}
            >
              {bn ? `${cat.numberBn}. ${cat.titleBn}` : cat.titleEn}
            </button>
          ))}
        </div>
      </div>

      {filteredCategories.length === 0 ? (
        <div className="bg-white border border-emerald-900/10 rounded-2xl p-8 text-center space-y-3">
          <p className="text-sm font-semibold text-[#263B30]">
            {bn ? 'অনুসন্ধানের সাথে মিল রয়েছে এমন কোনো কর্মসূচি পাওয়া যায়নি।' : 'No programs matched your search.'}
          </p>
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setSelectedCategory('all');
            }}
            className="px-4 py-2 rounded-lg bg-[#EAF5EE] text-[#16834A] text-xs font-semibold hover:bg-emerald-100"
          >
            {bn ? 'সব খাত দেখুন' : 'Show All Sectors'}
          </button>
        </div>
      ) : (
        <div className="space-y-6">
          {filteredCategories.map((cat) => (
            <div
              key={cat.id}
              className="bg-white border border-emerald-900/10 rounded-2xl p-6 sm:p-7 space-y-5"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-emerald-900/10">
                <div className="space-y-1">
                  <div className="text-xs font-mono font-bold text-[#16834A]">
                    {bn ? `খাত ${cat.numberBn}` : `SECTOR ${cat.numberBn}`}
                  </div>
                  <h3 className="text-xl font-bold text-[#263B30]">
                    {bn ? cat.titleBn : cat.titleEn}
                  </h3>
                  <p className="text-xs text-[#263B30]/75">
                    {bn ? cat.summaryBn : cat.summaryEn}
                  </p>
                </div>
                <span className="text-xs font-mono font-semibold text-[#16834A] bg-[#EAF5EE] px-3 py-1.5 rounded-lg self-start sm:self-center shrink-0">
                  {bn ? `${cat.items.length}টি কার্যক্রম` : `${cat.items.length} Items`}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {cat.items.map((item) => {
                  const beneficiaries = bn ? item.beneficiariesBn : item.beneficiariesEn;
                  const rateOrGrant = bn ? item.rateOrGrantBn : item.rateOrGrantEn;
                  const budget = bn ? item.budgetBn : item.budgetEn;
                  const unitsOrSeats = bn ? item.unitsOrSeatsBn : item.unitsOrSeatsEn;

                  return (
                    <div
                      key={item.id}
                      className="bg-[#F7FAF8] border border-emerald-900/10 rounded-xl p-5 flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-2.5">
                        <div className="flex items-start justify-between gap-3">
                          <h4 className="text-sm sm:text-base font-bold text-[#263B30] leading-snug">
                            <span className="text-[#16834A] font-mono mr-1.5">
                              {bn ? `${item.sl}.` : `${item.sl}.`}
                            </span>
                            {bn ? item.titleBn : item.titleEn}
                          </h4>
                        </div>

                        <p className="text-xs text-[#263B30]/80 leading-relaxed">
                          {bn ? item.detailsBn : item.detailsEn}
                        </p>
                      </div>

                      {(beneficiaries || rateOrGrant || budget || unitsOrSeats || item.externalUrl) && (
                        <div className="pt-3 border-t border-emerald-900/10 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                          {beneficiaries && (
                            <div className="flex items-center gap-1.5 text-[#263B30]">
                              <Users className="w-3.5 h-3.5 text-[#16834A] shrink-0" />
                              <span className="text-[#263B30]/65">
                                {bn ? 'উপকারভোগী:' : 'Beneficiaries:'}
                              </span>
                              <span className="font-semibold">{beneficiaries}</span>
                            </div>
                          )}
                          {rateOrGrant && (
                            <div className="flex items-center gap-1.5 text-[#263B30]">
                              <Wallet className="w-3.5 h-3.5 text-[#16834A] shrink-0" />
                              <span className="text-[#263B30]/65">
                                {bn ? 'ভাতা/অনুদান:' : 'Support Rate:'}
                              </span>
                              <span className="font-semibold text-[#16834A]">{rateOrGrant}</span>
                            </div>
                          )}
                          {unitsOrSeats && (
                            <div className="flex items-center gap-1.5 text-[#263B30]">
                              <Building2 className="w-3.5 h-3.5 text-[#16834A] shrink-0" />
                              <span className="text-[#263B30]/65">
                                {bn ? 'ইউনিট/আসন:' : 'Units/Seats:'}
                              </span>
                              <span className="font-semibold">{unitsOrSeats}</span>
                            </div>
                          )}
                          {budget && (
                            <div className="flex items-center gap-1.5 text-[#263B30]">
                              <Wallet className="w-3.5 h-3.5 text-[#16834A] shrink-0" />
                              <span className="text-[#263B30]/65">
                                {bn ? 'বাজেট:' : 'Budget:'}
                              </span>
                              <span className="font-bold text-[#16834A]">{budget}</span>
                            </div>
                          )}
                          {item.externalUrl && (
                            <div className="sm:col-span-2 pt-1">
                              <a
                                href={item.externalUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-xs font-semibold text-[#16834A] hover:underline"
                              >
                                <span>{bn ? 'জরিপ পোর্টাল: www.dis.gov.bd' : 'DIS Portal: www.dis.gov.bd'}</span>
                                <ExternalLink className="w-3.5 h-3.5" />
                              </a>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
