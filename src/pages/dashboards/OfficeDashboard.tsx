import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ClipboardList,
  BarChart2,
  Clock,
  Megaphone,
  FileSpreadsheet,
  Download,
  CheckCircle2,
  RefreshCw,
} from 'lucide-react';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { useApp } from '../../context/AppContext';
import { db, isFirestoreOfflineError } from '../../lib/firebase';
import { BLUEPRINT_CONSTRAINTS, ServiceApplication } from '../../types/dss';
import { DashboardLayout, DashboardNavItem } from '../../components/layout/DashboardLayout';
import {
  EmptyState,
  ErrorAlert,
  LoadingSkeletonRows,
  StatusLabel,
} from '../../components/ui/StateDisplay';
import { ApplicationFormDetailsView } from '../../components/ui/ApplicationFormDetailsView';
import { parseJsonResponse, readApiErrorMessage } from '../../lib/http';

function parseUpdatedAtMs(raw: unknown): number {
  if (!raw) return 0;
  if (
    typeof raw === 'object' &&
    raw !== null &&
    'toMillis' in raw &&
    typeof (raw as { toMillis?: () => number }).toMillis === 'function'
  ) {
    return (raw as { toMillis: () => number }).toMillis();
  }
  if (typeof raw === 'string') {
    const parsed = Date.parse(raw);
    return Number.isNaN(parsed) ? 0 : parsed;
  }
  if (typeof raw === 'number') return raw;
  return 0;
}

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

export function OfficeDashboard() {
  const {
    lang,
    user,
    isAdmin,
    adminSession,
    invalidateAdminSession,
    assignedOfficeId,
    officesList,
    servicesList,
    noticesList,
    getUserAuthHeaders,
    t,
  } = useApp();

  const [section, setSection] = useState('assigned');
  const [selectedOfficeId, setSelectedOfficeId] = useState(
    assignedOfficeId ||
      officesList.find((o) => o.level !== 'headquarters')?.officeId ||
      officesList[0]?.officeId ||
      'off-dhaka-metro'
  );
  const [applications, setApplications] = useState<ServiceApplication[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [draftRemarks, setDraftRemarks] = useState<Record<string, string>>({});
  const [expandedAppId, setExpandedAppId] = useState<string | null>(null);

  useEffect(() => {
    if (assignedOfficeId) {
      setSelectedOfficeId(assignedOfficeId);
    } else if (
      officesList.length > 0 &&
      !officesList.some((o) => o.officeId === selectedOfficeId)
    ) {
      setSelectedOfficeId(
        officesList.find((o) => o.level !== 'headquarters')?.officeId || officesList[0].officeId
      );
    }
  }, [assignedOfficeId, officesList, selectedOfficeId]);

  const office =
    officesList.find((o) => o.officeId === selectedOfficeId) || officesList[0];

  const missingOfficeAssignment = !isAdmin && !assignedOfficeId;

  const loadOfficeApplications = useCallback(async () => {
    if (!selectedOfficeId || missingOfficeAssignment) {
      setApplications([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const headers = await getUserAuthHeaders();
      type TimedApp = ServiceApplication & { _ts?: number };
      let serverApps: (ServiceApplication & { updatedAt?: string; createdAt?: string })[] = [];

      const hasAuthSession =
        Boolean(adminSession && adminSession.expiresAt > Date.now()) ||
        Boolean(headers.Authorization) ||
        Boolean(headers['X-Firebase-Id-Token']);

      if (hasAuthSession) {
        const resp = await fetch(
          `/api/applications?officeId=${encodeURIComponent(selectedOfficeId)}`,
          { headers, credentials: 'same-origin' }
        ).catch(() => null);
        if (resp?.status === 401 && adminSession) {
          invalidateAdminSession(
            lang === 'bn'
              ? 'সেশনের মেয়াদ শেষ হয়েছে। অনুগ্রহ করে পুনরায় লগইন করুন।'
              : 'Session expired. Please sign in again.'
          );
        }
        if (resp?.ok) {
          const data = await parseJsonResponse<{
            applications?: (ServiceApplication & { updatedAt?: string; createdAt?: string })[];
          }>(resp);
          serverApps = Array.isArray(data?.applications) ? data.applications : [];
        }
      }

      let fsApps: TimedApp[] = [];
      if (user) {
        const q = query(
          collection(db, 'applications'),
          where('officeId', '==', selectedOfficeId),
          limit(50)
        );
        const snap = await getDocs(q).catch(() => null);
        if (snap) {
          fsApps = snap.docs.map((d) => {
            const x = d.data();
            return {
              applicationId: x.applicationId,
              trackingCode: x.trackingCode,
              applicantUid: x.applicantUid,
              serviceId: x.serviceId,
              officeId: x.officeId,
              applicantName: x.applicantName,
              division: x.division,
              district: x.district,
              status: x.status,
              remarks: x.remarks || '',
              submittedDateLabel: formatDocDate(x.createdAt),
              ...(x.formDetails ? { formDetails: x.formDetails } : {}),
              _ts: parseUpdatedAtMs(x.updatedAt || x.createdAt),
            };
          });
        }
      }

      const merged = new Map<string, TimedApp>();
      fsApps.forEach((a) => merged.set(a.applicationId, a));
      serverApps.forEach((srv) => {
        const srvTs = parseUpdatedAtMs(srv.updatedAt || srv.createdAt);
        const existing = merged.get(srv.applicationId);
        if (!existing || srvTs >= (existing._ts || 0)) {
          merged.set(srv.applicationId, {
            ...srv,
            formDetails: srv.formDetails || existing?.formDetails,
            _ts: srvTs,
          });
        } else if (!existing.formDetails && srv.formDetails) {
          merged.set(srv.applicationId, { ...existing, formDetails: srv.formDetails });
        }
      });
      const rows: ServiceApplication[] = Array.from(merged.values()).map(({ _ts, ...rest }) => {
        void _ts;
        return rest;
      });
      setApplications(rows);

      const initialRemarks: Record<string, string> = {};
      rows.forEach((r) => {
        initialRemarks[r.applicationId] = r.remarks || '';
      });
      setDraftRemarks(initialRemarks);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to load office applications.'
      );
    } finally {
      setLoading(false);
    }
  }, [selectedOfficeId, missingOfficeAssignment, user, adminSession, invalidateAdminSession, getUserAuthHeaders]);

  useEffect(() => {
    loadOfficeApplications();
  }, [loadOfficeApplications]);

  const handleUpdateApplicationStatus = async (
    applicationId: string,
    nextStatus: ServiceApplication['status']
  ) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setSavingId(applicationId);
    const nextRemarks = (draftRemarks[applicationId] || '')
      .trim()
      .slice(0, BLUEPRINT_CONSTRAINTS.remarks.max);
    const currentRecord = applications.find((a) => a.applicationId === applicationId);

    try {
      const headers = await getUserAuthHeaders();
      const resp = await fetch(
        `/api/applications/${encodeURIComponent(applicationId)}`,
        {
          method: 'PATCH',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json', ...headers },
          body: JSON.stringify({
            status: nextStatus,
            remarks: nextRemarks,
            ...(currentRecord ? { fallbackRecord: currentRecord } : {}),
          }),
        }
      ).catch(() => null);

      if (resp?.status === 401 && adminSession) {
        invalidateAdminSession('Session expired. Please sign in again.');
      }

      if (resp && !resp.ok && resp.status !== 404) {
        throw new Error(await readApiErrorMessage(resp, 'Failed to update application status.'));
      }

      const expressOk = Boolean(resp?.ok);
      let fsUpdated = false;
      if (user) {
        try {
          const appRef = doc(db, 'applications', applicationId);
          const snap = await getDoc(appRef);
          if (snap.exists()) {
            await updateDoc(appRef, {
              status: nextStatus,
              remarks: nextRemarks,
              updatedAt: serverTimestamp(),
            });
            fsUpdated = true;
          }
        } catch (fsErr) {
          if (!expressOk && !isFirestoreOfflineError(fsErr)) {
            throw fsErr;
          }
        }
      }

      if (!expressOk && !fsUpdated) {
        throw new Error(
          lang === 'bn'
            ? 'সার্ভার বা ডাটাবেজে আবেদনের অবস্থা সংরক্ষণ করা যায়নি।'
            : 'Failed to persist status update to server or Firestore.'
        );
      }

      setApplications((prev) =>
        prev.map((a) =>
          a.applicationId === applicationId
            ? { ...a, status: nextStatus, remarks: nextRemarks }
            : a
        )
      );
      setSuccessMsg(
        lang === 'bn'
          ? 'আবেদনের অবস্থা সফলভাবে হালনাগাদ হয়েছে।'
          : 'Application status updated successfully.'
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Status update failed.');
    } finally {
      setSavingId(null);
    }
  };

  const handleExportCsv = () => {
    const header = ['TrackingCode', 'ApplicantName', 'ServiceId', 'District', 'Status', 'Date', 'Remarks'];
    const escapeCsv = (val: string) => `"${String(val || '').replace(/"/g, '""')}"`;
    const lines = [
      header.join(','),
      ...applications.map((a) =>
        [
          a.trackingCode,
          a.applicantName,
          a.serviceId,
          a.district,
          a.status,
          a.submittedDateLabel,
          a.remarks || '',
        ]
          .map(escapeCsv)
          .join(',')
      ),
    ];
    const blob = new Blob([`\uFEFF${lines.join('\n')}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `dss-office-${selectedOfficeId}-report.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const stats = useMemo(() => {
    const total = applications.length;
    const pending = applications.filter(
      (a) => a.status === 'submitted' || a.status === 'under_review'
    ).length;
    const approved = applications.filter((a) => a.status === 'approved').length;
    const rejected = applications.filter((a) => a.status === 'rejected').length;
    return { total, pending, approved, rejected };
  }, [applications]);

  const navItems: DashboardNavItem[] = [
    { id: 'assigned', label: lang === 'bn' ? 'নির্ধারিত আবেদন' : 'Assigned Applications', Icon: ClipboardList },
    { id: 'pending', label: lang === 'bn' ? 'অপেক্ষমাণ যাচাই' : 'Pending Reviews', Icon: Clock },
    { id: 'local_stats', label: lang === 'bn' ? 'স্থানীয় সেবা পরিসংখ্যান' : 'Local Service Statistics', Icon: BarChart2 },
    { id: 'notices', label: lang === 'bn' ? 'কার্যালয় নোটিশ' : 'Office Notices', Icon: Megaphone },
    { id: 'reports', label: lang === 'bn' ? 'প্রতিবেদন' : 'Reports', Icon: FileSpreadsheet },
  ];

  const queueRows =
    section === 'pending'
      ? applications.filter((r) => r.status === 'submitted' || r.status === 'under_review')
      : applications;

  const publishedNotices = noticesList.filter((n) => n.published !== false);

  return (
    <DashboardLayout
      portalTitle={t.dashboards.office}
      items={navItems}
      activeSection={section}
      onSelectSection={(id) => {
        setSection(id);
        setErrorMsg(null);
        setSuccessMsg(null);
      }}
    >
      <div className="space-y-6">
        {errorMsg && <ErrorAlert message={errorMsg} />}

        {missingOfficeAssignment && (
          <ErrorAlert
            message={
              lang === 'bn'
                ? 'আপনার অ্যাকাউন্টে এখনো কোনো সমাজসেবা কার্যালয় নির্ধারিত হয়নি। অনুগ্রহ করে কেন্দ্রীয় অ্যাডমিনের মাধ্যমে আপনার কার্যালয় (Office ID) নির্ধারণ করুন।'
                : 'No DSS office is assigned to your account yet. Please ask Central Admin to assign your Office ID in Role Management.'
            }
          />
        )}

        {successMsg && (
          <div className="bg-[#EAF5EE] border border-emerald-900/15 rounded-xl px-4 py-3 flex items-center gap-2.5 text-sm text-[#16834A] font-medium">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        <div className="bg-[#EAF5EE]/70 border border-emerald-900/10 rounded-2xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="text-xs font-semibold text-[#16834A]">
              {lang === 'bn' ? 'সক্রিয় কার্যালয় প্যানেল' : 'Active Office Context'}
            </div>
            <h1 className="text-xl font-bold text-[#263B30] mt-1">
              {office ? (lang === 'bn' ? office.nameBn : office.nameEn) : selectedOfficeId}
            </h1>
            {office && (
              <p className="text-xs text-[#263B30]/75 mt-1">
                {office.division} · {office.district} · {office.demoPhone}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {isAdmin && !assignedOfficeId && (
              <select
                value={selectedOfficeId}
                onChange={(e) => setSelectedOfficeId(e.target.value)}
                aria-label="Select Office"
                className="px-3.5 py-2 rounded-lg border border-emerald-900/20 text-xs font-semibold bg-white text-[#263B30]"
              >
                {officesList.map((o) => (
                  <option key={o.officeId} value={o.officeId}>
                    {lang === 'bn' ? o.nameBn : o.nameEn}
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              onClick={loadOfficeApplications}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white border border-emerald-900/15 text-xs font-semibold text-[#263B30] hover:bg-[#EAF5EE]"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>{lang === 'bn' ? 'রিফ্রেশ' : 'Refresh'}</span>
            </button>
          </div>
        </div>

        {(section === 'assigned' || section === 'pending') && (
          <div className="bg-white border border-emerald-900/10 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-4">
              <h2 className="text-lg font-bold text-[#263B30]">
                {section === 'assigned'
                  ? lang === 'bn'
                    ? 'কার্যালয়ে নির্ধারিত আবেদনসমূহ'
                    : 'Assigned Applications'
                  : lang === 'bn'
                    ? 'পর্যালোচনার জন্য অপেক্ষমাণ'
                    : 'Pending Review Queue'}
              </h2>
              <span className="text-xs font-mono font-semibold text-[#16834A] tabular-nums">
                {queueRows.length} {lang === 'bn' ? 'টি আবেদন' : 'records'}
              </span>
            </div>

            {loading ? (
              <LoadingSkeletonRows count={3} />
            ) : queueRows.length === 0 ? (
              <EmptyState
                title={
                  lang === 'bn'
                    ? 'এই কার্যালয়ে কোনো আবেদন পাওয়া যায়নি'
                    : 'No applications assigned to this office'
                }
                description={
                  lang === 'bn'
                    ? 'অনলাইন আবেদন ফরম থেকে এই কার্যালয়ের অধীনে আবেদন জমা দিলে তা এখানে পর্যালোচনা করা যাবে।'
                    : 'Applications submitted for this office will appear here for staff review.'
                }
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-emerald-900/10 text-xs text-[#263B30]/65">
                      <th className="py-3 pr-4 font-semibold">
                        {lang === 'bn' ? 'ট্র্যাকিং ও তারিখ' : 'Tracking & Date'}
                      </th>
                      <th className="py-3 pr-4 font-semibold">
                        {lang === 'bn' ? 'আবেদনকারী ও সেবা' : 'Applicant & Service'}
                      </th>
                      <th className="py-3 pr-4 font-semibold">
                        {lang === 'bn' ? 'যাচাই মন্তব্য' : 'Review Note'}
                      </th>
                      <th className="py-3 pr-4 font-semibold">
                        {lang === 'bn' ? 'অবস্থা' : 'Status'}
                      </th>
                      <th className="py-3 font-semibold text-right">
                        {lang === 'bn' ? 'কার্যক্রম' : 'Actions'}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-emerald-900/10">
                    {queueRows.map((rec) => {
                      const srv = servicesList.find((s) => s.serviceId === rec.serviceId);
                      const isLocked =
                        !isAdmin && (rec.status === 'approved' || rec.status === 'rejected');
                      const isExpanded = expandedAppId === rec.applicationId;
                      return (
                        <React.Fragment key={rec.applicationId}>
                          <tr>
                            <td className="py-3.5 pr-4 align-top">
                              <div className="font-mono text-xs font-bold tabular-nums text-[#263B30]">
                                {rec.trackingCode}
                              </div>
                              <div className="font-mono text-[11px] tabular-nums text-[#263B30]/60">
                                {rec.submittedDateLabel}
                              </div>
                            </td>
                            <td className="py-3.5 pr-4 align-top">
                              <div className="font-semibold text-[#263B30]">
                                {rec.applicantName}
                              </div>
                              <div className="text-xs text-[#263B30]/70">
                                {srv ? (lang === 'bn' ? srv.titleBn : srv.titleEn) : rec.serviceId}
                              </div>
                              {rec.formDetails && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedAppId(isExpanded ? null : rec.applicationId)
                                  }
                                  className="mt-1 text-[11px] font-semibold text-[#16834A] hover:underline"
                                >
                                  {isExpanded
                                    ? lang === 'bn'
                                      ? 'পূর্ণাঙ্গ তথ্য লুকান'
                                      : 'Hide Form Details'
                                    : lang === 'bn'
                                      ? 'পূর্ণাঙ্গ তথ্য দেখুন'
                                      : 'View Form Details'}
                                </button>
                              )}
                            </td>
                            <td className="py-3.5 pr-4 align-top min-w-[180px]">
                              <input
                                type="text"
                                disabled={isLocked || savingId === rec.applicationId}
                                maxLength={300}
                                value={draftRemarks[rec.applicationId] ?? ''}
                                onChange={(e) =>
                                  setDraftRemarks((p) => ({
                                    ...p,
                                    [rec.applicationId]: e.target.value,
                                  }))
                                }
                                className="w-full px-2.5 py-1.5 rounded-lg border border-emerald-900/20 text-xs bg-white disabled:bg-[#F7FAF8]"
                              />
                            </td>
                            <td className="py-3.5 pr-4 align-top">
                              <StatusLabel status={rec.status} lang={lang} />
                            </td>
                            <td className="py-3.5 text-right align-top">
                              <div className="inline-flex flex-wrap justify-end gap-1.5">
                                {(['under_review', 'approved', 'rejected'] as const).map(
                                  (st) => (
                                    <button
                                      key={st}
                                      type="button"
                                      disabled={isLocked || savingId === rec.applicationId}
                                      onClick={() =>
                                        handleUpdateApplicationStatus(rec.applicationId, st)
                                      }
                                      className={`px-2.5 py-1 rounded text-[11px] font-semibold border transition-colors disabled:opacity-40 ${
                                        st === 'approved'
                                          ? 'border-emerald-900/20 bg-[#EAF5EE] text-[#16834A] hover:bg-emerald-100'
                                          : st === 'rejected'
                                            ? 'border-red-900/20 bg-[#FCE8E8] text-[#991B1B] hover:bg-red-100'
                                            : 'border-amber-900/20 bg-[#FFF3CD] text-[#854D0E] hover:bg-amber-100'
                                      }`}
                                    >
                                      {st === 'under_review'
                                        ? lang === 'bn'
                                          ? 'যাচাই'
                                          : 'Review'
                                        : st === 'approved'
                                          ? lang === 'bn'
                                            ? 'অনুমোদন'
                                            : 'Approve'
                                          : lang === 'bn'
                                            ? 'প্রত্যাখ্যান'
                                            : 'Reject'}
                                    </button>
                                  )
                                )}
                              </div>
                            </td>
                          </tr>
                          {isExpanded && rec.formDetails && (
                            <tr>
                              <td colSpan={5} className="pb-4 pt-1">
                                <ApplicationFormDetailsView
                                  details={rec.formDetails}
                                  lang={lang}
                                  division={rec.division}
                                  district={rec.district}
                                />
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {section === 'local_stats' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { labelBn: 'মোট গৃহীত আবেদন', labelEn: 'Total Received', val: stats.total },
              { labelBn: 'যাচাই চলমান', labelEn: 'Pending / In Review', val: stats.pending },
              { labelBn: 'অনুমোদিত', labelEn: 'Approved', val: stats.approved },
              { labelBn: 'প্রত্যাখ্যাত', labelEn: 'Rejected', val: stats.rejected },
            ].map((s) => (
              <div key={s.labelEn} className="bg-white border border-emerald-900/10 rounded-xl p-5">
                <div className="text-2xl font-bold text-[#16834A] tabular-nums">{s.val}</div>
                <div className="text-xs font-semibold text-[#263B30] mt-1">
                  {lang === 'bn' ? s.labelBn : s.labelEn}
                </div>
              </div>
            ))}
          </div>
        )}

        {section === 'notices' && (
          <div className="bg-white border border-emerald-900/10 rounded-2xl p-6 space-y-3">
            <h2 className="text-lg font-bold text-[#263B30]">
              {lang === 'bn' ? 'কার্যালয় নোটিশ বোর্ড' : 'Office Notices'}
            </h2>
            {publishedNotices.map((n) => (
              <div key={n.noticeId} className="p-4 rounded-xl bg-[#F7FAF8] border border-emerald-900/10 space-y-1">
                <div className="text-xs font-mono text-[#263B30]/60 tabular-nums">{n.publishedDate}</div>
                <div className="text-sm font-bold text-[#263B30]">
                  {lang === 'bn' ? n.titleBn : n.titleEn}
                </div>
                <p className="text-xs text-[#263B30]/75">
                  {lang === 'bn' ? n.summaryBn : n.summaryEn}
                </p>
              </div>
            ))}
          </div>
        )}

        {section === 'reports' && (
          <div className="bg-white border border-emerald-900/10 rounded-2xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-bold text-[#263B30]">
                  {lang === 'bn' ? 'মাসিক কার্যালয় প্রতিবেদন' : 'Monthly Office Reports'}
                </h2>
                <p className="text-xs text-[#263B30]/75 mt-1">
                  {lang === 'bn'
                    ? 'বর্তমান কার্যালয়ের সকল আবেদনের সারসংক্ষেপ CSV আকারে ডাউনলোড করুন।'
                    : 'Download a live CSV summary of applications assigned to this office.'}
                </p>
              </div>
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#16834A] text-white text-xs font-semibold hover:bg-[#126B3C]"
              >
                <Download className="w-4 h-4" />
                <span>{lang === 'bn' ? 'CSV ডাউনলোড করুন' : 'Export CSV Report'}</span>
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 text-xs">
              <div className="bg-[#F7FAF8] rounded-xl p-4">
                <div className="text-[#263B30]/65">{lang === 'bn' ? 'মোট' : 'Total'}</div>
                <div className="text-lg font-bold text-[#263B30] tabular-nums">{stats.total}</div>
              </div>
              <div className="bg-[#FFF3CD]/60 rounded-xl p-4">
                <div className="text-[#854D0E]">{lang === 'bn' ? 'অপেক্ষমাণ' : 'Pending'}</div>
                <div className="text-lg font-bold text-[#854D0E] tabular-nums">{stats.pending}</div>
              </div>
              <div className="bg-[#EAF5EE] rounded-xl p-4">
                <div className="text-[#16834A]">{lang === 'bn' ? 'অনুমোদিত' : 'Approved'}</div>
                <div className="text-lg font-bold text-[#16834A] tabular-nums">{stats.approved}</div>
              </div>
              <div className="bg-[#FCE8E8] rounded-xl p-4">
                <div className="text-[#991B1B]">{lang === 'bn' ? 'প্রত্যাখ্যাত' : 'Rejected'}</div>
                <div className="text-lg font-bold text-[#991B1B] tabular-nums">{stats.rejected}</div>
              </div>
            </div>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
