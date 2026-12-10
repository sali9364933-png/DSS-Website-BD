import React from 'react';
import { Link } from 'react-router-dom';
import { BarChart3, ArrowRight, Layers } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { DSS_ONGOING_PROGRAMS_2026 } from '../../data/ongoingPrograms2026';

export function ResearchPage() {
  const { lang, t, statisticsList } = useApp();

  const totalApps = statisticsList.reduce((acc, s) => acc + s.totalApplications, 0);
  const totalBen = statisticsList.reduce((acc, s) => acc + s.activeBeneficiaries, 0);
  const meanCoverage = totalApps > 0 ? Math.round((totalBen / totalApps) * 100) : 0;

  const safetyNetItems =
    DSS_ONGOING_PROGRAMS_2026.find((c) => c.id === 'social-security')?.items || [];
  const povertyItems =
    DSS_ONGOING_PROGRAMS_2026.find((c) => c.id === 'poverty-alleviation')?.items || [];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
      <div className="bg-white border border-emerald-900/10 rounded-2xl p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-2 max-w-2xl">
          <p className="text-xs font-semibold text-[#16834A]">{t.nav.researchStats}</p>
          <h1 className="text-3xl font-bold text-[#263B30]">{t.home.researchTitle}</h1>
          <p className="text-sm text-[#263B30]/75">
            {lang === 'bn'
              ? '২০২৬-২৭ অর্থবছরে সমাজসেবা অধিদপ্তরের চলমান কর্মসূচির খাতভিত্তিক বাজেট, উপকারভোগী ও জাতীয় পরিসংখ্যান।'
              : 'FY 2026-27 Department of Social Services sector-wise budget allocations, beneficiaries, and regional breakdown.'}
          </p>
        </div>
        <Link
          to="/dashboard/research"
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#16834A] text-white text-sm font-semibold hover:bg-[#126B3C] transition-colors whitespace-nowrap shrink-0"
        >
          <BarChart3 className="w-4 h-4" />
          <span>{t.dashboards.research}</span>
          <ArrowRight className="w-4 h-4" />
        </Link>
      </div>

      {/* Summary Totals */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
        <div className="bg-[#EAF5EE] border border-emerald-900/10 rounded-xl p-6">
          <div className="text-xs font-semibold text-[#16834A] mb-1">
            {lang === 'bn' ? 'মোট আবেদন' : 'Total Demo Applications'}
          </div>
          <div className="text-3xl font-bold text-[#263B30] tabular-nums">
            {totalApps.toLocaleString()}
          </div>
        </div>
        <div className="bg-[#EAF5EE] border border-emerald-900/10 rounded-xl p-6">
          <div className="text-xs font-semibold text-[#16834A] mb-1">
            {lang === 'bn' ? 'সক্রিয় উপকারভোগী' : 'Active Demo Beneficiaries'}
          </div>
          <div className="text-3xl font-bold text-[#263B30] tabular-nums">
            {totalBen.toLocaleString()}
          </div>
        </div>
        <div className="bg-white border border-emerald-900/10 rounded-xl p-6">
          <div className="text-xs font-semibold text-[#263B30]/70 mb-1">
            {lang === 'bn' ? 'গড় অনুমোদন হার' : 'Sample Coverage Ratio'}
          </div>
          <div className="text-3xl font-bold text-[#16834A] tabular-nums">
            {meanCoverage}%
          </div>
        </div>
      </div>

      {/* Division Table + Progress Bars */}
      <div className="bg-white border border-emerald-900/10 rounded-2xl p-8 space-y-5">
        <h2 className="text-lg font-bold text-[#263B30]">
          {lang === 'bn' ? 'বিভাগ ভিত্তিক প্রদর্শনী পরিসংখ্যান' : 'Division-Wise Demonstration Breakdown'}
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-emerald-900/10 text-[#263B30]/70">
                <th className="py-3 pr-4 font-semibold">
                  {lang === 'bn' ? 'অঞ্চল / বিভাগ' : 'Region / Division'}
                </th>
                <th className="py-3 pr-4 font-semibold text-right">
                  {lang === 'bn' ? 'আবেদন সংখ্যা' : 'Applications'}
                </th>
                <th className="py-3 pr-4 font-semibold text-right">
                  {lang === 'bn' ? 'উপকারভোগী' : 'Beneficiaries'}
                </th>
                <th className="py-3 font-semibold text-right">
                  {lang === 'bn' ? 'কভারেজ হার' : 'Coverage'}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-emerald-900/10">
              {statisticsList.map((row) => (
                <tr key={row.statId} className="hover:bg-[#F7FAF8]">
                  <td className="py-3.5 pr-4 font-semibold text-[#263B30]">
                    {lang === 'bn' ? row.regionNameBn : row.regionNameEn}
                  </td>
                  <td className="py-3.5 pr-4 text-right font-mono tabular-nums text-[#263B30]/85">
                    {row.totalApplications.toLocaleString()}
                  </td>
                  <td className="py-3.5 pr-4 text-right font-mono tabular-nums text-[#16834A] font-semibold">
                    {row.activeBeneficiaries.toLocaleString()}
                  </td>
                  <td className="py-3.5 text-right font-mono tabular-nums text-[#263B30]">
                    {row.coverageRateLabel}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* FY 2026-27 Official Safety Net & Poverty Alleviation Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-emerald-900/10 rounded-2xl p-7 space-y-4">
          <div className="flex items-center gap-2">
            <Layers className="w-5 h-5 text-[#16834A]" />
            <h2 className="text-lg font-bold text-[#263B30]">
              {lang === 'bn'
                ? 'সামাজিক নিরাপত্তা কার্যক্রম (২০২৬-২৭)'
                : 'Social Safety Net Programs (FY 2026-27)'}
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-emerald-900/10 text-[#263B30]/65">
                  <th className="py-2.5 pr-3 font-semibold">
                    {lang === 'bn' ? 'কর্মসূচি' : 'Program'}
                  </th>
                  <th className="py-2.5 pr-3 font-semibold text-right">
                    {lang === 'bn' ? 'উপকারভোগী' : 'Beneficiaries'}
                  </th>
                  <th className="py-2.5 font-semibold text-right">
                    {lang === 'bn' ? 'বাজেট' : 'Budget'}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-emerald-900/10">
                {safetyNetItems.map((item) => (
                  <tr key={item.id}>
                    <td className="py-2.5 pr-3 font-medium text-[#263B30]">
                      {lang === 'bn' ? item.titleBn : item.titleEn}
                    </td>
                    <td className="py-2.5 pr-3 text-right tabular-nums text-[#263B30]/80">
                      {lang === 'bn' ? item.beneficiariesBn : item.beneficiariesEn}
                    </td>
                    <td className="py-2.5 text-right font-semibold tabular-nums text-[#16834A]">
                      {lang === 'bn' ? item.budgetBn : item.budgetEn}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-white border border-emerald-900/10 rounded-2xl p-7 space-y-4">
          <div className="flex items-center gap-2">
            <Layers className="w-5 h-5 text-[#16834A]" />
            <h2 className="text-lg font-bold text-[#263B30]">
              {lang === 'bn'
                ? 'দারিদ্র্য নিরসন ও প্রতিবন্ধী জরিপ (২০২৬-২৭)'
                : 'Poverty Alleviation & DIS Survey (FY 2026-27)'}
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-emerald-900/10 text-[#263B30]/65">
                  <th className="py-2.5 pr-3 font-semibold">
                    {lang === 'bn' ? 'কার্যক্রম' : 'Program'}
                  </th>
                  <th className="py-2.5 pr-3 font-semibold text-right">
                    {lang === 'bn' ? 'উপকারভোগী' : 'Beneficiaries'}
                  </th>
                  <th className="py-2.5 font-semibold text-right">
                    {lang === 'bn' ? 'বাজেট' : 'Budget'}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-emerald-900/10">
                {povertyItems.map((item) => (
                  <tr key={item.id}>
                    <td className="py-2.5 pr-3 font-medium text-[#263B30]">
                      {lang === 'bn' ? item.titleBn : item.titleEn}
                    </td>
                    <td className="py-2.5 pr-3 text-right tabular-nums text-[#263B30]/80">
                      {lang === 'bn' ? item.beneficiariesBn : item.beneficiariesEn}
                    </td>
                    <td className="py-2.5 text-right font-semibold tabular-nums text-[#16834A]">
                      {lang === 'bn' ? item.budgetBn : item.budgetEn}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="bg-[#EAF5EE]/65 border border-emerald-900/10 rounded-xl p-4 space-y-1.5 text-xs">
            <div className="font-bold text-[#16834A]">
              {lang === 'bn'
                ? 'প্রতিবন্ধিতা শনাক্তকরণ জরিপ (১৭ আগস্ট ২০২৬ পর্যন্ত)'
                : 'Disability Information System Survey (up to 17 Aug 2026)'}
            </div>
            <p className="text-[#263B30]/85 leading-relaxed">
              {lang === 'bn'
                ? 'মোট নিবন্ধিত: ৩৯,৭৫,০৩৪ জন (পুরুষ: ২৩,৮২,৫০৩ · মহিলা: ১৫,৮৯,৫৫২ · হিজড়া: ২,৯৭৯) — www.dis.gov.bd'
                : 'Total Registered: 3,975,034 (Male: 2,382,503 · Female: 1,589,552 · Hijra: 2,979) — www.dis.gov.bd'}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
