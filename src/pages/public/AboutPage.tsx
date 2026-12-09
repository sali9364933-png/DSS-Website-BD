import React from 'react';
import { BookOpen, ClipboardCheck, ShieldCheck, Layers } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { DEMO_CHARTER_ITEMS, DEMO_POLICIES } from '../../data/demoData';
import { DSS_VISION_MISSION } from '../../data/ongoingPrograms2026';
import { LeadershipSection } from '../../components/ui/LeadershipSection';

export function AboutPage() {
  const { lang, t } = useApp();
  const bn = lang === 'bn';

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-12">
      {/* Vision & Mission Overview */}
      <section className="bg-white border border-emerald-900/10 rounded-2xl p-8 sm:p-10 space-y-6">
        <div className="space-y-2">
          <p className="text-xs font-semibold text-[#16834A]">
            {bn ? 'সমাজসেবা অধিদপ্তর — রূপকল্প ও অভিলক্ষ্য' : 'Department of Social Services — Vision & Mission'}
          </p>
          <h1 className="text-3xl font-bold text-[#263B30]">
            {bn ? DSS_VISION_MISSION.visionLabelBn : DSS_VISION_MISSION.visionLabelEn}:{' '}
            <span className="text-[#16834A]">
              {bn ? DSS_VISION_MISSION.visionBn : DSS_VISION_MISSION.visionEn}
            </span>
          </h1>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 pt-2">
          <div className="bg-[#EAF5EE]/70 border border-emerald-900/10 rounded-xl p-5 space-y-1.5">
            <div className="text-xs font-semibold text-[#16834A]">
              {bn ? DSS_VISION_MISSION.visionLabelBn : DSS_VISION_MISSION.visionLabelEn}
            </div>
            <div className="text-lg font-bold text-[#263B30]">
              {bn ? DSS_VISION_MISSION.visionBn : DSS_VISION_MISSION.visionEn}
            </div>
          </div>

          <div className="md:col-span-2 bg-[#F7FAF8] border border-emerald-900/10 rounded-xl p-5 space-y-1.5">
            <div className="text-xs font-semibold text-[#16834A]">
              {bn ? DSS_VISION_MISSION.missionLabelBn : DSS_VISION_MISSION.missionLabelEn}
            </div>
            <p className="text-sm sm:text-base text-[#263B30]/85 leading-relaxed">
              {bn ? DSS_VISION_MISSION.missionBn : DSS_VISION_MISSION.missionEn}
            </p>
          </div>
        </div>
      </section>

      {/* Ministry & Directorate Leadership */}
      <LeadershipSection embedded />

      {/* Architecture Pillars */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white border border-emerald-900/10 rounded-2xl p-7 space-y-3">
          <div className="w-10 h-10 rounded-lg bg-[#EAF5EE] text-[#16834A] flex items-center justify-center">
            <Layers className="w-5 h-5" />
          </div>
          <h2 className="text-xl font-bold text-[#263B30]">
            {lang === 'bn' ? '৫টি সমন্বিত মূল মডিউল' : '5 Modular Platform Pillars'}
          </h2>
          <p className="text-sm text-[#263B30]/75 leading-relaxed">
            {lang === 'bn'
              ? 'পাবলিক ওয়েবসাইট, নাগরিক পোর্টাল, কেন্দ্রীয় অ্যাডমিন ড্যাশবোর্ড, অফিস ম্যানেজমেন্ট প্যানেল ও গবেষণা ও বিশ্লেষণ—সবগুলো মডিউল একক ডিজাইন ও নিরাপত্তা কাঠামোয় নির্মিত।'
              : 'Public Website, Citizen Portal, Central Admin Dashboard, Office Management Panel, and Research & Analytics Panel unified under one design and security architecture.'}
          </p>
        </div>

        <div className="bg-white border border-emerald-900/10 rounded-2xl p-7 space-y-3">
          <div className="w-10 h-10 rounded-lg bg-[#EAF5EE] text-[#16834A] flex items-center justify-center">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <h2 className="text-xl font-bold text-[#263B30]">
            {lang === 'bn' ? 'নিরাপত্তা ও তথ্য সুরক্ষা (RBAC)' : 'Security-First Architecture (RBAC)'}
          </h2>
          <p className="text-sm text-[#263B30]/75 leading-relaxed">
            {lang === 'bn'
              ? 'ফায়ারবেস অথেনটিকেশন, প্রাইভেট সাব-কালেকশনে নাগরিকের ব্যক্তিগত তথ্য পৃথকীকরণ, কঠোর সিকিউরিটি রুলস এবং অপরিবর্তনীয় অডিট লগ।'
              : 'Firebase Authentication, isolated private subcollections for citizen PII, hardened Firestore Security Rules, and immutable audit logging.'}
          </p>
        </div>
      </section>

      {/* Laws & Policies */}
      <section id="laws" className="bg-white border border-emerald-900/10 rounded-2xl p-8 space-y-6">
        <div className="flex items-center gap-2.5">
          <BookOpen className="w-5 h-5 text-[#16834A]" />
          <h2 className="text-2xl font-bold text-[#263B30]">{t.home.lawsTitle}</h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {DEMO_POLICIES.map((pol) => (
            <div key={pol.code} className="bg-[#F7FAF8] border border-emerald-900/10 rounded-xl p-5 space-y-2">
              <div className="text-xs font-mono font-semibold text-[#16834A]">{pol.code}</div>
              <h3 className="text-base font-bold text-[#263B30]">
                {lang === 'bn' ? pol.titleBn : pol.titleEn}
              </h3>
              <p className="text-sm text-[#263B30]/75 leading-relaxed">
                {lang === 'bn' ? pol.detailBn : pol.detailEn}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Citizen Charter */}
      <section id="charter" className="bg-white border border-emerald-900/10 rounded-2xl p-8 space-y-6">
        <div className="flex items-center gap-2.5">
          <ClipboardCheck className="w-5 h-5 text-[#16834A]" />
          <h2 className="text-2xl font-bold text-[#263B30]">{t.home.charterTitle}</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-emerald-900/10 text-[#263B30]/70">
                <th className="py-3 pr-4 font-semibold">
                  {lang === 'bn' ? 'প্রস্তাবিত সেবা' : 'Proposed Service'}
                </th>
                <th className="py-3 pr-4 font-semibold">
                  {lang === 'bn' ? 'নিষ্পত্তি সময়' : 'Sample Timeline'}
                </th>
                <th className="py-3 font-semibold text-right">
                  {lang === 'bn' ? 'সেবা ফি' : 'Service Fee'}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-emerald-900/10">
              {DEMO_CHARTER_ITEMS.map((item, idx) => (
                <tr key={idx}>
                  <td className="py-4 pr-4 font-medium text-[#263B30]">
                    {lang === 'bn' ? item.serviceBn : item.serviceEn}
                  </td>
                  <td className="py-4 pr-4 text-[#263B30]/75 tabular-nums">
                    {lang === 'bn' ? item.timelineBn : item.timelineEn}
                  </td>
                  <td className="py-4 text-right font-semibold text-[#16834A]">
                    {lang === 'bn' ? item.feeBn : item.feeEn}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
