import React, { Suspense, lazy, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Building2,
  FileCheck2,
  Search,
  Megaphone,
  AlertTriangle,
  BarChart3,
  BookOpen,
  ClipboardCheck,
  Phone,
  Mail,
  ExternalLink,
  X,
} from 'lucide-react';
import { collection, getDocs, limit, query, where } from 'firebase/firestore';
import { useApp } from '../../context/AppContext';
import { db } from '../../lib/firebase';
import { parseJsonResponse } from '../../lib/http';
import {
  DEMO_CHARTER_ITEMS,
  DEMO_POLICIES,
  DEMO_TRACKING_RECORDS,
  GalleryMediaItem,
} from '../../data/demoData';
import { SafeImage, StatusLabel } from '../../components/ui/StateDisplay';
import { EmergencyHelplinesSection } from '../../components/ui/EmergencyHelplinesSection';
import { LeadershipSection } from '../../components/ui/LeadershipSection';
import {
  DSS_ONGOING_PROGRAMS_2026,
  DSS_VISION_MISSION,
} from '../../data/ongoingPrograms2026';

const BangladeshServiceMap3D = lazy(() =>
  import('../../components/three/BangladeshServiceMap3D').then((m) => ({
    default: m.BangladeshServiceMap3D,
  }))
);

function formatTrackDate(raw: unknown): string {
  if (
    raw &&
    typeof raw === 'object' &&
    'toDate' in raw &&
    typeof (raw as { toDate?: () => Date }).toDate === 'function'
  ) {
    return (raw as { toDate: () => Date }).toDate().toISOString().slice(0, 10);
  }
  return new Date().toISOString().slice(0, 10);
}

export function HomePage() {
  const {
    lang,
    t,
    user,
    siteContent,
    contactInfo,
    servicesList,
    officesList,
    noticesList,
    statisticsList,
    getUserAuthHeaders,
  } = useApp();
  const elderlyImageUrl = siteContent.media?.elderlyImageUrl || '';
  const digitalImageUrl = siteContent.media?.digitalImageUrl || '';
  const newsEvents = siteContent.media?.newsEvents || [];
  const galleryItems = (siteContent.media?.galleryItems || []).filter((g) => Boolean(g.image));
  const navigate = useNavigate();
  const [trackingQuery, setTrackingQuery] = useState('');
  const [trackingBusy, setTrackingBusy] = useState(false);
  const [quickTrackResult, setQuickTrackResult] = useState<
    (typeof DEMO_TRACKING_RECORDS)[number] | 'not_found' | null
  >(null);
  const [selectedGalleryItem, setSelectedGalleryItem] =
    useState<GalleryMediaItem | null>(null);

  const publishedNotices = noticesList.filter((n) => n.published !== false);
  const activeOffices = officesList.filter((o) => o.isActive !== false);

  const handleQuickTrack = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = trackingQuery.trim().toUpperCase();
    if (!code) return;
    setTrackingBusy(true);
    try {
      const headers = await getUserAuthHeaders();
      const resp = await fetch(`/api/applications/track/${encodeURIComponent(code)}`, {
        headers,
        credentials: 'same-origin',
      }).catch(() => null);
      if (resp?.ok) {
        const data = await parseJsonResponse<{
          application?: (typeof DEMO_TRACKING_RECORDS)[number];
        }>(resp);
        if (data?.application) {
          setQuickTrackResult(data.application);
          return;
        }
      }

      if (user) {
        const snap = await getDocs(
          query(
            collection(db, 'applications'),
            where('applicantUid', '==', user.uid),
            where('trackingCode', '==', code),
            limit(1)
          )
        ).catch(() => null);
        if (snap && !snap.empty) {
          const d = snap.docs[0].data();
          setQuickTrackResult({
            applicationId: d.applicationId,
            trackingCode: d.trackingCode,
            applicantUid: d.applicantUid,
            serviceId: d.serviceId,
            officeId: d.officeId,
            applicantName: d.applicantName,
            division: d.division,
            district: d.district,
            status: d.status,
            remarks: d.remarks,
            submittedDateLabel: formatTrackDate(d.createdAt),
            ...(d.formDetails ? { formDetails: d.formDetails } : {}),
          });
          return;
        }
      }

      const normalizedCode = code.startsWith('DSS-DEMO-')
        ? code.replace('DSS-DEMO-', 'DSS-2026-')
        : code;
      const match = DEMO_TRACKING_RECORDS.find(
        (item) => item.trackingCode.toUpperCase() === normalizedCode
      );
      setQuickTrackResult(match || 'not_found');
    } finally {
      setTrackingBusy(false);
    }
  };

  return (
    <div className="space-y-0">
      {/* Section 1: Hero Banner (2-column stretch with 4-col KPI strip below) */}
      <section className="bg-white border-b border-emerald-900/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 lg:py-12">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center space-y-5">
              <p className="text-xs font-semibold text-[#16834A] tracking-wide">
                {t.hero.eyebrow}
              </p>
              <h1 className="text-3xl sm:text-4xl lg:text-[2.75rem] font-bold text-[#263B30] leading-[1.2] tracking-tight text-balance">
                {t.hero.title}
              </h1>
              <p className="text-base text-[#263B30]/80 leading-relaxed max-w-xl">
                {t.hero.subtitle}
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link
                  to="/apply"
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-[#16834A] text-white text-sm font-semibold hover:bg-[#126B3C] transition-colors whitespace-nowrap shrink-0"
                >
                  <span>{t.hero.primaryCta}</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <Link
                  to="/tracking"
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-[#EAF5EE] text-[#16834A] text-sm font-semibold hover:bg-emerald-100 transition-colors whitespace-nowrap shrink-0"
                >
                  <Search className="w-4 h-4" />
                  <span>{t.hero.secondaryCta}</span>
                </Link>
              </div>
            </div>

            <div className="lg:col-span-6">
              <Suspense
                fallback={
                  <div className="w-full h-[380px] sm:h-[420px] lg:h-[450px] rounded-2xl border border-emerald-900/15 bg-[#EAF5EE] flex flex-col items-center justify-center gap-2.5 text-center px-6">
                    <div className="w-8 h-8 rounded-full border-2 border-[#16834A]/25 border-t-[#16834A] animate-spin" />
                    <span className="text-xs font-medium text-[#263B30]/80">
                      {lang === 'bn'
                        ? 'বাংলাদেশ ডিজিটাল সেবা নেটওয়ার্ক মানচিত্র লোড হচ্ছে...'
                        : 'Loading Bangladesh Digital Service Map...'}
                    </span>
                  </div>
                }
              >
                <BangladeshServiceMap3D lang={lang} />
              </Suspense>
            </div>
          </div>

          {/* Full-width 4-Column KPI Strip */}
          <div className="mt-8 pt-6 border-t border-emerald-900/10">
            <p className="text-xs text-[#263B30]/60 mb-3.5">{t.metrics.disclaimerNote}</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {t.metrics.items.map((item) => (
                <div
                  key={item.label}
                  className="h-full bg-[#EAF5EE]/65 border border-emerald-900/10 rounded-xl p-5 flex flex-col justify-between"
                >
                  <div>
                    <div className="text-2xl font-bold text-[#16834A] tabular-nums mb-1">
                      {item.value}
                    </div>
                    <div className="text-sm font-semibold text-[#263B30]">
                      {item.label}
                    </div>
                  </div>
                  <div className="text-xs text-[#263B30]/70 mt-1.5">
                    {item.context}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Section 2: DSS Vision, Mission & Overview */}
      <section className="py-14 bg-[#F7FAF8]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="bg-white border border-emerald-900/10 rounded-2xl p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-3 max-w-3xl">
              <p className="text-xs font-semibold text-[#16834A]">
                {lang === 'bn'
                  ? '০১. পরিচিতি, রূপকল্প ও অভিলক্ষ্য'
                  : '01. Vision, Mission & Overview'}
              </p>
              <h2 className="text-2xl font-bold text-[#263B30]">
                {lang === 'bn'
                  ? `${DSS_VISION_MISSION.visionLabelBn}: ${DSS_VISION_MISSION.visionBn}`
                  : `${DSS_VISION_MISSION.visionLabelEn}: ${DSS_VISION_MISSION.visionEn}`}
              </h2>
              <p className="text-sm sm:text-base text-[#263B30]/80 leading-relaxed">
                <span className="font-semibold text-[#16834A]">
                  {lang === 'bn'
                    ? `${DSS_VISION_MISSION.missionLabelBn}: `
                    : `${DSS_VISION_MISSION.missionLabelEn}: `}
                </span>
                {lang === 'bn' ? DSS_VISION_MISSION.missionBn : DSS_VISION_MISSION.missionEn}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-4 text-sm shrink-0">
              <Link
                to="/about"
                className="inline-flex items-center gap-1.5 font-semibold text-[#16834A] hover:underline"
              >
                <span>{t.nav.aboutDss}</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Leadership & Key Officials */}
      <LeadershipSection />

      {/* Section 3: Citizen Services & Social Safety Net Programs */}
      <section className="py-14 bg-white border-y border-emerald-900/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="space-y-2 max-w-2xl">
              <p className="text-xs font-semibold text-[#16834A]">
                {lang === 'bn' ? '০২. নাগরিক সেবা ও ভাতা কর্মসূচি' : '02. Citizen Services & Safety Nets'}
              </p>
              <h2 className="text-2xl sm:text-3xl font-bold text-[#263B30]">
                {t.home.servicesTitle}
              </h2>
              <p className="text-sm text-[#263B30]/75">
                {t.home.servicesSubtitle}
              </p>
            </div>
            <Link
              to="/services"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#16834A] hover:underline whitespace-nowrap shrink-0"
            >
              <span>{t.home.viewAllServices}</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {servicesList.slice(0, 6).map((srv, index) => (
              <div
                key={srv.serviceId}
                className="bg-[#F7FAF8] border border-emerald-900/10 rounded-xl p-6 flex flex-col justify-between gap-4 hover:border-[#16834A]/40 transition-colors"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center gap-2 text-xs text-[#263B30]/65">
                    <span className="font-mono tabular-nums font-semibold text-[#16834A]">
                      0{index + 1}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {srv.isOnlineEnabled
                        ? lang === 'bn'
                          ? 'অনলাইন আবেদন সক্রিয়'
                          : 'Online Enabled'
                        : lang === 'bn'
                          ? 'কার্যালয় ভিত্তিক'
                          : 'Office Intake'}
                    </span>
                  </div>
                  <h3 className="text-lg font-bold text-[#263B30]">
                    {lang === 'bn' ? srv.titleBn : srv.titleEn}
                  </h3>
                  <p className="text-sm text-[#263B30]/75 leading-relaxed">
                    {lang === 'bn' ? srv.summaryBn : srv.summaryEn}
                  </p>
                </div>
                <div className="pt-2 flex items-center justify-between border-t border-emerald-900/10">
                  <Link
                    to={`/apply?service=${srv.serviceId}`}
                    className="text-xs font-semibold text-[#16834A] hover:underline"
                  >
                    {lang === 'bn' ? 'আবেদন করুন' : 'Apply Now'}
                  </Link>
                  <Link
                    to="/allowances"
                    className="text-xs text-[#263B30]/70 hover:text-[#16834A]"
                  >
                    {lang === 'bn' ? 'যোগ্যতা দেখুন' : 'Eligibility'}
                  </Link>
                </div>
              </div>
            ))}
          </div>

          {/* Highlighted Allowance Visual Split */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-4">
            <div className="bg-[#EAF5EE]/60 border border-emerald-900/10 rounded-2xl overflow-hidden grid grid-cols-1 sm:grid-cols-5">
              {elderlyImageUrl && (
                <div className="sm:col-span-2 min-h-[180px]">
                  <SafeImage
                    src={elderlyImageUrl}
                    alt={lang === 'bn' ? 'প্রবীণ কল্যাণ কর্মসূচি' : 'Senior citizen welfare'}
                    className="w-full h-full object-cover"
                  />
                </div>
              )}
              <div className={`${elderlyImageUrl ? 'sm:col-span-3' : 'sm:col-span-5'} p-6 flex flex-col justify-between space-y-3`}>
                <div>
                  <p className="text-xs font-semibold text-[#16834A] mb-1">
                    {t.home.allowancesTitle}
                  </p>
                  <h3 className="text-lg font-bold text-[#263B30]">
                    {lang === 'bn'
                      ? 'ফ্যামিলি কার্ড, বয়স্ক, বিধবা ও প্রতিবন্ধী ভাতা'
                      : 'Family Card, Elderly, Widow & Disability Allowances'}
                  </h3>
                  <p className="text-sm text-[#263B30]/75 mt-2 leading-relaxed">
                    {lang === 'bn'
                      ? '২০২৬-২৭ অর্থবছরে ফ্যামিলি কার্ডে ৪১ লক্ষ (২,৫০০ টাকা/মাস), বয়স্ক ভাতায় ৬২ লক্ষ, বিধবা ভাতায় ৩০ লক্ষ এবং প্রতিবন্ধী ভাতায় ৩৮ লক্ষ উপকারভোগী।'
                      : 'FY 2026-27 coverage: 4.1M Family Card, 6.2M Old Age, 3.0M Widow, and 3.8M Disability beneficiaries.'}
                  </p>
                </div>
                <Link
                  to="/allowances"
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#16834A] hover:underline"
                >
                  <span>{t.nav.socialAllowances}</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </div>

            <div className="bg-[#EAF5EE]/60 border border-emerald-900/10 rounded-2xl overflow-hidden grid grid-cols-1 sm:grid-cols-5">
              {digitalImageUrl && (
                <div className="sm:col-span-2 min-h-[180px]">
                  <SafeImage
                    src={digitalImageUrl}
                    alt={lang === 'bn' ? 'যুব ও নারী প্রশিক্ষণ' : 'Vocational training center'}
                    className="w-full h-full object-cover"
                  />
                </div>
              )}
              <div className={`${digitalImageUrl ? 'sm:col-span-3' : 'sm:col-span-5'} p-6 flex flex-col justify-between space-y-3`}>
                <div>
                  <p className="text-xs font-semibold text-[#16834A] mb-1">
                    {lang === 'bn' ? 'দক্ষতা উন্নয়ন ও দারিদ্র্য নিরসন' : 'Skills & Poverty Alleviation'}
                  </p>
                  <h3 className="text-lg font-bold text-[#263B30]">
                    {lang === 'bn'
                      ? '৮০টি দক্ষতা কেন্দ্র ও পল্লী-শহর সমাজসেবা'
                      : '80 Skill Centers & Community Livelihood Programs'}
                  </h3>
                  <p className="text-sm text-[#263B30]/75 mt-2 leading-relaxed">
                    {lang === 'bn'
                      ? 'NSDA অনুমোদিত ২৩ ট্রেডে ৩.৮৫ লক্ষ তরুণ-তরুণী প্রশিক্ষিত; RSS (৩৫.০৫ লক্ষ), RMC (১৩.৬১ লক্ষ) ও ৬৬,৬০৭টি স্বেচ্ছাসেবী সংস্থা।'
                      : '385,000 youth trained across 23 NSDA trades; RSS (3.505M), RMC (1.361M) & 66,607 registered NGOs.'}
                  </p>
                </div>
                <Link
                  to="/services#programs-2026"
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#16834A] hover:underline"
                >
                  <span>{lang === 'bn' ? 'সকল চলমান কর্মসূচি দেখুন' : 'Explore All FY 2026-27 Programs'}</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </div>
          </div>

          {/* 10-Sector Overview Strip (FY 2026-27 Ongoing Operations) */}
          <div className="bg-[#F7FAF8] border border-emerald-900/10 rounded-2xl p-6 sm:p-8 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-[#16834A]">
                  {lang === 'bn'
                    ? DSS_VISION_MISSION.fiscalYearBn
                    : DSS_VISION_MISSION.fiscalYearEn}
                </p>
                <h3 className="text-xl font-bold text-[#263B30]">
                  {lang === 'bn'
                    ? 'সমাজসেবা অধিদপ্তরের চলমান কর্মসূচি (১০টি প্রধান খাত)'
                    : 'Ongoing Departmental Sectors (10 Program Areas)'}
                </h3>
              </div>
              <Link
                to="/services#programs-2026"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#16834A] hover:underline whitespace-nowrap"
              >
                <span>
                  {lang === 'bn'
                    ? 'সবগুলো খাত ও বিস্তারিত পরিসংখ্যান →'
                    : 'View Full Sector Details →'}
                </span>
              </Link>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
              {DSS_ONGOING_PROGRAMS_2026.map((cat) => (
                <Link
                  key={cat.id}
                  to={`/services?sector=${cat.id}#programs-2026`}
                  className="bg-white border border-emerald-900/10 rounded-xl p-4 hover:border-[#16834A]/50 transition-colors flex flex-col justify-between gap-2"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] font-mono font-bold text-[#16834A]">
                      <span>{cat.numberBn}</span>
                      <span className="text-[#263B30]/55">
                        {lang === 'bn' ? `${cat.items.length}টি` : `${cat.items.length}`}
                      </span>
                    </div>
                    <h4 className="text-xs font-bold text-[#263B30] leading-snug">
                      {lang === 'bn' ? cat.titleBn : cat.titleEn}
                    </h4>
                  </div>
                  <p className="text-[11px] text-[#263B30]/70 line-clamp-2 leading-relaxed">
                    {lang === 'bn' ? cat.summaryBn : cat.summaryEn}
                  </p>
                </Link>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Section 4: Online Application Workflow & Instant Tracking */}
      <section className="py-14 bg-[#F7FAF8]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Online Application Steps */}
          <div className="lg:col-span-7 bg-white border border-emerald-900/10 rounded-2xl p-8 space-y-6">
            <div className="space-y-2">
              <p className="text-xs font-semibold text-[#16834A]">
                {lang === 'bn' ? '০৩. অনলাইন আবেদন প্রক্রিয়া' : '03. Online Application'}
              </p>
              <h2 className="text-2xl font-bold text-[#263B30]">
                {t.home.applyOnlineTitle}
              </h2>
              <p className="text-sm text-[#263B30]/75">{t.home.applyOnlineSubtitle}</p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {[
                {
                  step: '01',
                  titleBn: 'গুগল সাইন-ইন ও প্রোফাইল',
                  titleEn: 'Sign In & Profile Setup',
                  descBn: 'নিরাপদ লগইন করে প্রাথমিক তথ্য যুক্ত করুন।',
                  descEn: 'Sign in securely and verify your basic profile.',
                },
                {
                  step: '02',
                  titleBn: 'সেবা ও কার্যালয় নির্বাচন',
                  titleEn: 'Select Service & Office',
                  descBn: 'প্রয়োজনীয় ভাতা বা সেবা এবং স্থানীয় অফিস নির্বাচন করুন।',
                  descEn: 'Choose the social program and local DSS office.',
                },
                {
                  step: '03',
                  titleBn: 'তথ্য ও ডকুমেন্ট সংযুক্তি',
                  titleEn: 'Details & Documents',
                  descBn: 'প্রয়োজনীয় তথ্য ও নথির রেফারেন্স জমা দিন।',
                  descEn: 'Attach verified document metadata references.',
                },
                {
                  step: '04',
                  titleBn: 'তাৎক্ষণিক ট্র্যাকিং কোড',
                  titleEn: 'Instant Tracking Code',
                  descBn: 'আবেদন জমা দেওয়ার পরই ট্র্যাকিং নম্বর পান।',
                  descEn: 'Receive your live status tracking ID immediately.',
                },
              ].map((s) => (
                <div
                  key={s.step}
                  className="bg-[#EAF5EE]/60 border border-emerald-900/10 rounded-xl p-4 space-y-1.5"
                >
                  <div className="text-xs font-mono font-bold text-[#16834A] tabular-nums">
                    {s.step}
                  </div>
                  <h3 className="text-sm font-bold text-[#263B30]">
                    {lang === 'bn' ? s.titleBn : s.titleEn}
                  </h3>
                  <p className="text-xs text-[#263B30]/75 leading-relaxed">
                    {lang === 'bn' ? s.descBn : s.descEn}
                  </p>
                </div>
              ))}
            </div>

            <div>
              <Link
                to="/apply"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#16834A] text-white text-sm font-semibold hover:bg-[#126B3C] transition-colors whitespace-nowrap"
              >
                <FileCheck2 className="w-4 h-4" />
                <span>{t.home.applyStepButton}</span>
              </Link>
            </div>
          </div>

          {/* Application Tracking Widget */}
          <div className="lg:col-span-5 bg-white border border-emerald-900/10 rounded-2xl p-8 flex flex-col justify-between space-y-6">
            <div className="space-y-4">
              <div className="space-y-2">
                <p className="text-xs font-semibold text-[#16834A]">
                  {lang === 'bn' ? '০৪. আবেদন ট্র্যাকিং' : '04. Application Tracking'}
                </p>
                <h2 className="text-2xl font-bold text-[#263B30]">
                  {t.home.trackingTitle}
                </h2>
                <p className="text-sm text-[#263B30]/75">
                  {t.home.trackingSubtitle}
                </p>
              </div>

              <form onSubmit={handleQuickTrack} className="space-y-3">
                <label htmlFor="quick-track-input" className="sr-only">
                  {t.home.trackingPlaceholder}
                </label>
                <input
                  id="quick-track-input"
                  type="text"
                  value={trackingQuery}
                  onChange={(e) => setTrackingQuery(e.target.value)}
                  placeholder={t.home.trackingPlaceholder}
                  className="w-full px-4 py-2.5 rounded-lg border border-emerald-900/20 text-sm font-mono focus:border-[#16834A] outline-none"
                />
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="submit"
                    disabled={trackingBusy}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#16834A] text-white text-sm font-semibold hover:bg-[#126B3C] disabled:opacity-60 transition-colors whitespace-nowrap"
                  >
                    <Search className="w-4 h-4" />
                    <span>{t.home.trackingButton}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTrackingQuery('DSS-2026-1001');
                      setQuickTrackResult(DEMO_TRACKING_RECORDS[0]);
                    }}
                    className="px-3 py-2 rounded-lg bg-[#EAF5EE] text-[#16834A] text-xs font-semibold hover:bg-emerald-100 transition-colors whitespace-nowrap"
                  >
                    DSS-2026-1001
                  </button>
                </div>
              </form>

              {quickTrackResult === 'not_found' && (
                <div className="bg-[#FCE8E8] rounded-xl p-4 text-xs text-[#991B1B]">
                  {lang === 'bn'
                    ? 'প্রদত্ত কোডে কোনো আবেদন পাওয়া যায়নি। পূর্ণাঙ্গ ট্র্যাকিং পেজে চেষ্টা করুন।'
                    : 'No record matched that code. Try DSS-2026-1001 or open full tracking.'}
                </div>
              )}

              {quickTrackResult && quickTrackResult !== 'not_found' && (
                <div className="bg-[#EAF5EE] rounded-xl p-4 space-y-2 border border-emerald-900/10">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-bold text-[#263B30] tabular-nums">
                      {quickTrackResult.trackingCode}
                    </span>
                    <StatusLabel status={quickTrackResult.status} lang={lang} />
                  </div>
                  <p className="text-sm font-semibold text-[#263B30]">
                    {quickTrackResult.applicantName}
                  </p>
                  <p className="text-xs text-[#263B30]/75">
                    {quickTrackResult.remarks}
                  </p>
                </div>
              )}
            </div>

            <div className="pt-4 border-t border-emerald-900/10 flex items-center justify-between">
              <span className="text-xs text-[#263B30]/65">
                {lang === 'bn' ? 'ট্র্যাকিং কোড: DSS-2026-1001, 1002' : 'Tracking codes: DSS-2026-1001, 1002'}
              </span>
              <button
                type="button"
                onClick={() => navigate('/tracking')}
                className="text-xs font-semibold text-[#16834A] hover:underline"
              >
                {lang === 'bn' ? 'বিস্তারিত ট্র্যাকিং →' : 'Full Tracking →'}
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Section 5: Notices, Announcements & Emergency Alerts */}
      <section className="py-14 bg-white border-y border-emerald-900/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-[#16834A]">
                {lang === 'bn' ? '০৫. নোটিশ ও সতর্কবার্তা' : '05. Notices & Alerts'}
              </p>
              <h2 className="text-2xl font-bold text-[#263B30]">
                {t.home.noticesTitle}
              </h2>
              <p className="text-sm text-[#263B30]/75">{t.home.noticesSubtitle}</p>
            </div>
            <Link
              to="/notices"
              className="text-sm font-semibold text-[#16834A] hover:underline whitespace-nowrap"
            >
              {lang === 'bn' ? 'সকল নোটিশ দেখুন →' : 'All Notices →'}
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {publishedNotices.map((notice) => {
              const cardBg =
                notice.priority === 'urgent'
                  ? 'bg-[#FCE8E8] border-red-900/15'
                  : notice.priority === 'highlight'
                    ? 'bg-[#FFF3CD] border-amber-900/15'
                    : 'bg-[#F7FAF8] border-emerald-900/10';
              const Icon = notice.priority === 'urgent' ? AlertTriangle : Megaphone;

              return (
                <div
                  key={notice.noticeId}
                  className={`border rounded-xl p-6 space-y-3 ${cardBg}`}
                >
                  <div className="flex items-center justify-between gap-3 text-xs text-[#263B30]/75">
                    <span className="inline-flex items-center gap-1.5 font-semibold">
                      <Icon className="w-4 h-4" />
                      <span>
                        {notice.priority === 'urgent'
                          ? lang === 'bn'
                            ? 'জরুরি সতর্কবার্তা'
                            : 'Urgent Alert'
                          : notice.priority === 'highlight'
                            ? lang === 'bn'
                              ? 'গুরুত্বপূর্ণ ঘোষণা'
                              : 'Highlighted Announcement'
                            : lang === 'bn'
                              ? 'সাধারণ নোটিশ'
                              : 'General Notice'}
                      </span>
                    </span>
                    <span className="font-mono tabular-nums">{notice.publishedDate}</span>
                  </div>
                  <h3 className="text-base font-bold text-[#263B30]">
                    {lang === 'bn' ? notice.titleBn : notice.titleEn}
                  </h3>
                  <p className="text-sm text-[#263B30]/80 leading-relaxed">
                    {lang === 'bn' ? notice.summaryBn : notice.summaryEn}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Section 6: News & Events + Laws, Policies & Citizen Charter */}
      <section className="py-14 bg-[#F7FAF8]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
          {/* News & Events */}
          {newsEvents.length > 0 && (
            <div className="space-y-6">
              <h2 className="text-2xl font-bold text-[#263B30]">{t.home.newsTitle}</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {newsEvents.map((news) => (
                  <article
                    key={news.id}
                    className="bg-white border border-emerald-900/10 rounded-xl overflow-hidden grid grid-cols-1 sm:grid-cols-5"
                  >
                    {news.image && (
                      <div className="sm:col-span-2 min-h-[160px]">
                        <SafeImage
                          src={news.image}
                          alt={lang === 'bn' ? news.titleBn : news.titleEn}
                          className="w-full h-full object-cover"
                        />
                      </div>
                    )}
                    <div className={`${news.image ? 'sm:col-span-3' : 'sm:col-span-5'} p-5 flex flex-col justify-between space-y-2`}>
                      <div className="space-y-1.5">
                        <span className="text-xs font-mono tabular-nums text-[#263B30]/60">
                          {news.date}
                        </span>
                        <h3 className="text-base font-bold text-[#263B30]">
                          {lang === 'bn' ? news.titleBn : news.titleEn}
                        </h3>
                        <p className="text-xs text-[#263B30]/75 leading-relaxed">
                          {lang === 'bn' ? news.summaryBn : news.summaryEn}
                        </p>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            </div>
          )}

          {/* Official Activities & Family Card Campaign Gallery */}
          {galleryItems.length > 0 && (
            <div className="space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold text-[#16834A]">
                    {lang === 'bn' ? 'প্রচারণা ও আলোকচিত্র' : 'Campaigns & Photo Archive'}
                  </p>
                  <h2 className="text-2xl font-bold text-[#263B30]">
                    {lang === 'bn'
                      ? 'ফ্যামিলি কার্ড ও সাম্প্রতিক কার্যক্রম গ্যালারি'
                      : 'Family Card & Recent Activities Gallery'}
                  </h2>
                </div>
                <span className="text-xs text-[#263B30]/65">
                  {lang === 'bn'
                    ? 'বড় করে দেখতে যেকোনো ছবিতে ক্লিক করুন'
                    : 'Click any photo to view full size'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                {galleryItems.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSelectedGalleryItem(item)}
                    className="text-left bg-white border border-emerald-900/10 rounded-xl overflow-hidden hover:border-[#16834A]/50 transition-colors flex flex-col"
                  >
                    <div className="aspect-[4/3] w-full bg-[#EAF5EE]/50 overflow-hidden">
                      <SafeImage
                        src={item.image}
                        alt={lang === 'bn' ? item.titleBn : item.titleEn}
                        className={`w-full h-full ${
                          item.fit === 'contain' ? 'object-contain p-1.5' : 'object-cover'
                        }`}
                      />
                    </div>
                    <div className="p-4 flex-1 flex flex-col justify-between space-y-2">
                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-2 text-[11px] text-[#16834A] font-semibold">
                          <span>{lang === 'bn' ? item.tagBn : item.tagEn}</span>
                          <span className="font-mono text-[#263B30]/55 tabular-nums">
                            {item.date}
                          </span>
                        </div>
                        <h3 className="text-sm font-bold text-[#263B30] leading-snug">
                          {lang === 'bn' ? item.titleBn : item.titleEn}
                        </h3>
                      </div>
                      <p className="text-xs text-[#263B30]/75 leading-relaxed line-clamp-2">
                        {lang === 'bn' ? item.captionBn : item.captionEn}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Laws/Policies & Citizen Charter */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            <div className="bg-white border border-emerald-900/10 rounded-2xl p-7 space-y-5">
              <div className="flex items-center justify-between gap-4">
                <h2 className="text-xl font-bold text-[#263B30] flex items-center gap-2">
                  <BookOpen className="w-5 h-5 text-[#16834A]" />
                  <span>{t.home.lawsTitle}</span>
                </h2>
                <Link
                  to="/about#laws"
                  className="text-xs font-semibold text-[#16834A] hover:underline whitespace-nowrap"
                >
                  {lang === 'bn' ? 'বিস্তারিত' : 'View All'}
                </Link>
              </div>
              <div className="divide-y divide-emerald-900/10">
                {DEMO_POLICIES.map((pol) => (
                  <div key={pol.code} className="py-3.5 first:pt-0 last:pb-0 space-y-1">
                    <div className="text-xs font-mono text-[#16834A] font-semibold">
                      {pol.code}
                    </div>
                    <h3 className="text-sm font-bold text-[#263B30]">
                      {lang === 'bn' ? pol.titleBn : pol.titleEn}
                    </h3>
                    <p className="text-xs text-[#263B30]/75 leading-relaxed">
                      {lang === 'bn' ? pol.detailBn : pol.detailEn}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white border border-emerald-900/10 rounded-2xl p-7 space-y-5">
              <div className="flex items-center justify-between gap-4">
                <h2 className="text-xl font-bold text-[#263B30] flex items-center gap-2">
                  <ClipboardCheck className="w-5 h-5 text-[#16834A]" />
                  <span>{t.home.charterTitle}</span>
                </h2>
                <Link
                  to="/about#charter"
                  className="text-xs font-semibold text-[#16834A] hover:underline whitespace-nowrap"
                >
                  {lang === 'bn' ? 'চার্টার দেখুন' : 'Full Charter'}
                </Link>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-emerald-900/10 text-[#263B30]/65">
                      <th className="py-2.5 font-semibold">
                        {lang === 'bn' ? 'সেবার নাম' : 'Service'}
                      </th>
                      <th className="py-2.5 font-semibold">
                        {lang === 'bn' ? 'সময়সীমা' : 'Timeline'}
                      </th>
                      <th className="py-2.5 font-semibold text-right">
                        {lang === 'bn' ? 'ফি' : 'Fee'}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-emerald-900/10">
                    {DEMO_CHARTER_ITEMS.map((item, i) => (
                      <tr key={i}>
                        <td className="py-3 pr-3 font-medium text-[#263B30]">
                          {lang === 'bn' ? item.serviceBn : item.serviceEn}
                        </td>
                        <td className="py-3 pr-3 text-[#263B30]/75 tabular-nums">
                          {lang === 'bn' ? item.timelineBn : item.timelineEn}
                        </td>
                        <td className="py-3 text-right font-semibold text-[#16834A]">
                          {lang === 'bn' ? item.feeBn : item.feeEn}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 7: Research & Statistics Preview + Office Directory Preview */}
      <section className="py-14 bg-white border-t border-emerald-900/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Research Preview */}
          <div className="lg:col-span-6 bg-[#EAF5EE]/50 border border-emerald-900/10 rounded-2xl p-7 space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-xl font-bold text-[#263B30] flex items-center gap-2">
                  <BarChart3 className="w-5 h-5 text-[#16834A]" />
                  <span>{t.home.researchTitle}</span>
                </h2>
                <p className="text-xs text-[#263B30]/75 mt-1">
                  {t.home.researchSubtitle}
                </p>
              </div>
              <Link
                to="/research"
                className="text-xs font-semibold text-[#16834A] hover:underline whitespace-nowrap"
              >
                {lang === 'bn' ? 'পূর্ণ প্রতিবেদন' : 'Explore Data'}
              </Link>
            </div>

            <div className="space-y-3">
              {statisticsList.slice(0, 4).map((stat) => (
                <div
                  key={stat.statId}
                  className="bg-white border border-emerald-900/10 rounded-lg px-4 py-3 flex items-center justify-between gap-4"
                >
                  <div>
                    <div className="text-sm font-semibold text-[#263B30]">
                      {lang === 'bn' ? stat.regionNameBn : stat.regionNameEn}
                    </div>
                    <div className="text-xs text-[#263B30]/65 tabular-nums">
                      {lang === 'bn' ? 'আবেদন:' : 'Applications:'}{' '}
                      {stat.totalApplications.toLocaleString()}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-sm font-bold text-[#16834A] tabular-nums">
                      {stat.activeBeneficiaries.toLocaleString()}
                    </div>
                    <div className="text-xs text-[#263B30]/60 tabular-nums">
                      {stat.coverageRateLabel}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Office Directory Preview */}
          <div className="lg:col-span-6 bg-[#F7FAF8] border border-emerald-900/10 rounded-2xl p-7 space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-xl font-bold text-[#263B30] flex items-center gap-2">
                  <Building2 className="w-5 h-5 text-[#16834A]" />
                  <span>{t.home.directoryTitle}</span>
                </h2>
                <p className="text-xs text-[#263B30]/75 mt-1">
                  {t.home.directorySubtitle}
                </p>
              </div>
              <Link
                to="/offices"
                className="text-xs font-semibold text-[#16834A] hover:underline whitespace-nowrap"
              >
                {lang === 'bn' ? 'সকল কার্যালয়' : 'All Offices'}
              </Link>
            </div>

            <div className="space-y-3">
              {activeOffices.slice(0, 4).map((office) => (
                <div
                  key={office.officeId}
                  className="bg-white border border-emerald-900/10 rounded-lg px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div>
                    <div className="text-sm font-semibold text-[#263B30]">
                      {lang === 'bn' ? office.nameBn : office.nameEn}
                    </div>
                    <div className="text-xs text-[#263B30]/65">
                      {office.division} · {office.district}
                    </div>
                  </div>
                  <div className="text-xs font-mono text-[#16834A] tabular-nums">
                    {office.demoPhone}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Emergency Services (জরুরী সেবা) */}
      <section className="py-12 bg-[#F7FAF8] border-t border-emerald-900/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <EmergencyHelplinesSection />
        </div>
      </section>

      {/* Section 8: Important Links & Contact Preview */}
      <section className="py-12 bg-[#EAF5EE]/60 border-t border-emerald-900/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-7 space-y-4">
            <h2 className="text-xl font-bold text-[#263B30]">{t.home.linksTitle}</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {[
                { labelBn: 'নাগরিক পোর্টাল প্রবেশ', labelEn: 'Citizen Portal Entry', to: '/dashboard/citizen' },
                { labelBn: 'অনলাইন আবেদন ফরম', labelEn: 'Online Application Form', to: '/apply' },
                { labelBn: 'আবেদন যাচাই ও ট্র্যাকিং', labelEn: 'Application Verification & Tracking', to: '/tracking' },
                { labelBn: 'কার্যালয় নির্দেশিকা ও যোগাযোগ', labelEn: 'Office Directory & Contact', to: '/offices' },
              ].map((lnk) => (
                <Link
                  key={lnk.to}
                  to={lnk.to}
                  className="bg-white border border-emerald-900/10 rounded-lg px-4 py-3 text-sm font-medium text-[#263B30] hover:border-[#16834A] hover:text-[#16834A] flex items-center justify-between transition-colors"
                >
                  <span>{lang === 'bn' ? lnk.labelBn : lnk.labelEn}</span>
                  <ExternalLink className="w-4 h-4 shrink-0" />
                </Link>
              ))}
            </div>
          </div>

          <div className="lg:col-span-5 bg-white border border-emerald-900/10 rounded-xl p-6 space-y-3">
            <h2 className="text-xl font-bold text-[#263B30]">{t.home.contactTitle}</h2>
            <p className="text-xs text-[#263B30]/75 leading-relaxed">
              {lang === 'bn' ? contactInfo.addressBn : contactInfo.addressEn}
            </p>
            <div className="space-y-2 text-sm text-[#263B30]">
              <div className="flex items-center gap-2.5">
                <Phone className="w-4 h-4 text-[#16834A]" />
                <span className="font-mono tabular-nums">{contactInfo.phone}</span>
              </div>
              <div className="flex items-center gap-2.5">
                <Mail className="w-4 h-4 text-[#16834A]" />
                <span className="font-mono">{contactInfo.email}</span>
              </div>
            </div>
            <div className="pt-2">
              <Link
                to="/contact"
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#16834A] hover:underline"
              >
                <span>{t.nav.contact}</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {selectedGalleryItem && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setSelectedGalleryItem(null)}
          className="fixed inset-0 z-50 bg-black/75 p-4 flex items-center justify-center"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl max-w-3xl w-full overflow-hidden shadow-xl border border-emerald-900/15"
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-emerald-900/10">
              <div className="text-xs font-semibold text-[#16834A]">
                {lang === 'bn' ? selectedGalleryItem.tagBn : selectedGalleryItem.tagEn} ·{' '}
                <span className="font-mono">{selectedGalleryItem.date}</span>
              </div>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setSelectedGalleryItem(null)}
                className="p-1.5 rounded-lg text-[#263B30]/70 hover:bg-[#EAF5EE] hover:text-[#16834A]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="bg-[#F7FAF8] max-h-[70vh] flex items-center justify-center overflow-hidden">
              <SafeImage
                src={selectedGalleryItem.image}
                alt={lang === 'bn' ? selectedGalleryItem.titleBn : selectedGalleryItem.titleEn}
                className="max-h-[70vh] w-auto object-contain"
              />
            </div>
            <div className="p-5 space-y-1.5">
              <h3 className="text-base font-bold text-[#263B30]">
                {lang === 'bn' ? selectedGalleryItem.titleBn : selectedGalleryItem.titleEn}
              </h3>
              <p className="text-sm text-[#263B30]/80 leading-relaxed">
                {lang === 'bn' ? selectedGalleryItem.captionBn : selectedGalleryItem.captionEn}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
