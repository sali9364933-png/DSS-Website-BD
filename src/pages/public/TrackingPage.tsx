import React, { useState } from 'react';
import { Search } from 'lucide-react';
import { collection, getDocs, limit, query, where } from 'firebase/firestore';
import { useApp } from '../../context/AppContext';
import { DEMO_TRACKING_RECORDS } from '../../data/demoData';
import { db } from '../../lib/firebase';
import { ServiceApplication } from '../../types/dss';
import { EmptyState, LoadingSkeletonRows, StatusLabel } from '../../components/ui/StateDisplay';
import { ApplicationFormDetailsView } from '../../components/ui/ApplicationFormDetailsView';
import { parseJsonResponse } from '../../lib/http';

function formatDocDate(raw: unknown): string {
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

export function TrackingPage() {
  const { lang, user, t, getUserAuthHeaders, servicesList, officesList } = useApp();
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<ServiceApplication | null>(null);
  const [searched, setSearched] = useState(false);

  const handleLookup = async (inputCode?: string) => {
    const clean = (inputCode ?? code).trim().toUpperCase();
    if (!clean) return;
    setCode(clean);
    setSearched(true);
    setLoading(true);
    setResult(null);

    try {
      const headers = await getUserAuthHeaders();
      const apiResp = await fetch(
        `/api/applications/track/${encodeURIComponent(clean)}`,
        { headers, credentials: 'same-origin' }
      ).catch(() => null);

      if (apiResp?.ok) {
        const data = await parseJsonResponse<{ application?: ServiceApplication }>(apiResp);
        if (data?.application) {
          setResult(data.application);
          setLoading(false);
          return;
        }
      }

      if (user) {
        const q = query(
          collection(db, 'applications'),
          where('applicantUid', '==', user.uid),
          where('trackingCode', '==', clean),
          limit(1)
        );
        const snap = await getDocs(q);
        if (!snap.empty) {
          const d = snap.docs[0].data();
          setResult({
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
            submittedDateLabel: formatDocDate(d.createdAt),
            ...(d.formDetails ? { formDetails: d.formDetails } : {}),
          });
          setLoading(false);
          return;
        }
      }

      const normalizedClean = clean.startsWith('DSS-DEMO-')
        ? clean.replace('DSS-DEMO-', 'DSS-2026-')
        : clean;
      const fallbackMatch = DEMO_TRACKING_RECORDS.find(
        (item) => item.trackingCode.toUpperCase() === normalizedClean
      );
      setResult(fallbackMatch || null);
    } catch (err) {
      console.error('Tracking lookup error:', err);
      const normalizedClean = clean.startsWith('DSS-DEMO-')
        ? clean.replace('DSS-DEMO-', 'DSS-2026-')
        : clean;
      const fallbackMatch = DEMO_TRACKING_RECORDS.find(
        (item) => item.trackingCode.toUpperCase() === normalizedClean
      );
      setResult(fallbackMatch || null);
    } finally {
      setLoading(false);
    }
  };

  const serviceObj = result
    ? servicesList.find((s) => s.serviceId === result.serviceId)
    : null;
  const officeObj = result
    ? officesList.find((o) => o.officeId === result.officeId)
    : null;

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
      <div className="bg-white border border-emerald-900/10 rounded-2xl p-8 space-y-5">
        <div className="space-y-2">
          <p className="text-xs font-semibold text-[#16834A]">{t.nav.tracking}</p>
          <h1 className="text-3xl font-bold text-[#263B30]">{t.home.trackingTitle}</h1>
          <p className="text-sm text-[#263B30]/75">{t.home.trackingSubtitle}</p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleLookup();
          }}
          className="flex flex-col sm:flex-row gap-3"
        >
          <input
            type="text"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder={t.home.trackingPlaceholder}
            className="flex-1 px-4 py-2.5 rounded-lg border border-emerald-900/20 text-sm font-mono focus:border-[#16834A] outline-none"
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#16834A] text-white text-sm font-semibold hover:bg-[#126B3C] transition-colors whitespace-nowrap"
          >
            <Search className="w-4 h-4" />
            <span>{t.home.trackingButton}</span>
          </button>
        </form>

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <span className="text-xs text-[#263B30]/65">
            {lang === 'bn' ? 'কোড পরীক্ষা করুন:' : 'Try tracking codes:'}
          </span>
          {DEMO_TRACKING_RECORDS.map((rec) => (
            <button
              key={rec.trackingCode}
              type="button"
              onClick={() => handleLookup(rec.trackingCode)}
              className="px-3 py-1.5 rounded-md bg-[#EAF5EE] text-[#16834A] text-xs font-mono font-semibold hover:bg-emerald-100 transition-colors"
            >
              {rec.trackingCode}
            </button>
          ))}
        </div>
      </div>

      {loading && <LoadingSkeletonRows count={3} />}

      {!loading && searched && !result && (
        <EmptyState
          title={lang === 'bn' ? 'আবেদন খুঁজে পাওয়া যায়নি' : 'Application Not Found'}
          description={
            lang === 'bn'
              ? 'দয়া করে সঠিক ট্র্যাকিং কোড দিন অথবা উপরের কোডগুলোর একটিতে ক্লিক করুন।'
              : 'Please double-check your tracking code or click one of the tracking codes above.'
          }
        />
      )}

      {!loading && result && (
        <div className="bg-white border border-emerald-900/10 rounded-2xl p-8 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-emerald-900/10">
            <div>
              <div className="text-xs text-[#263B30]/65">
                {lang === 'bn' ? 'ট্র্যাকিং নম্বর' : 'Tracking Code'}
              </div>
              <div className="text-xl font-mono font-bold text-[#263B30] tabular-nums">
                {result.trackingCode}
              </div>
            </div>
            <StatusLabel status={result.status} lang={lang} />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 text-sm">
            <div>
              <div className="text-xs text-[#263B30]/65 mb-1">
                {lang === 'bn' ? 'আবেদনকারীর নাম' : 'Applicant Name'}
              </div>
              <div className="font-semibold text-[#263B30]">{result.applicantName}</div>
            </div>
            <div>
              <div className="text-xs text-[#263B30]/65 mb-1">
                {lang === 'bn' ? 'জমাদানের তারিখ' : 'Submission Date'}
              </div>
              <div className="font-mono tabular-nums text-[#263B30]">
                {result.submittedDateLabel}
              </div>
            </div>
            <div>
              <div className="text-xs text-[#263B30]/65 mb-1">
                {lang === 'bn' ? 'সেবার ধরন' : 'Service Program'}
              </div>
              <div className="font-medium text-[#263B30]">
                {serviceObj
                  ? lang === 'bn'
                    ? serviceObj.titleBn
                    : serviceObj.titleEn
                  : result.serviceId}
              </div>
            </div>
            <div>
              <div className="text-xs text-[#263B30]/65 mb-1">
                {lang === 'bn' ? 'দায়িত্বপ্রাপ্ত কার্যালয়' : 'Assigned Office'}
              </div>
              <div className="font-medium text-[#263B30]">
                {officeObj
                  ? lang === 'bn'
                    ? officeObj.nameBn
                    : officeObj.nameEn
                  : result.officeId}
              </div>
            </div>
          </div>

          {result.remarks && (
            <div className="bg-[#EAF5EE]/60 rounded-xl p-4 text-sm text-[#263B30]">
              <span className="font-semibold">
                {lang === 'bn' ? 'অফিস মন্তব্য: ' : 'Status Note: '}
              </span>
              {result.remarks}
            </div>
          )}

          {result.formDetails && (
            <div className="space-y-2 pt-2">
              <div className="text-xs font-bold text-[#263B30]">
                {lang === 'bn' ? 'আবেদনপত্রের বিস্তারিত তথ্য' : 'Submitted Application Details'}
              </div>
              <ApplicationFormDetailsView
                details={result.formDetails}
                lang={lang}
                division={result.division}
                district={result.district}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
