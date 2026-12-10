import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Globe2,
  MapPin,
  Layers,
  BarChart3,
  Download,
  Save,
  CheckCircle2,
} from 'lucide-react';
import {
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { useApp } from '../../context/AppContext';
import { db, isFirestoreOfflineError } from '../../lib/firebase';
import { ServiceApplication, StatisticsSummary } from '../../types/dss';
import { DashboardLayout, DashboardNavItem } from '../../components/layout/DashboardLayout';
import { ErrorAlert } from '../../components/ui/StateDisplay';
import { parseJsonResponse, readApiErrorMessage } from '../../lib/http';

export function ResearchDashboard() {
  const {
    lang,
    user,
    isResearcher,
    adminSession,
    invalidateAdminSession,
    officesList,
    statisticsList,
    setStatisticsListState,
    refreshPublicCatalog,
    getUserAuthHeaders,
    t,
  } = useApp();
  const [section, setSection] = useState('national');
  const [liveApps, setLiveApps] = useState<ServiceApplication[]>([]);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [editStatId, setEditStatId] = useState(statisticsList[0]?.statId || 'stat-dhaka');
  const [editAppsVal, setEditAppsVal] = useState(String(statisticsList[0]?.totalApplications ?? 0));
  const [editBenVal, setEditBenVal] = useState(String(statisticsList[0]?.activeBeneficiaries ?? 0));

  useEffect(() => {
    const found = statisticsList.find((s) => s.statId === editStatId) || statisticsList[0];
    if (found) {
      if (found.statId !== editStatId) setEditStatId(found.statId);
      setEditAppsVal(String(found.totalApplications));
      setEditBenVal(String(found.activeBeneficiaries));
    }
  }, [statisticsList, editStatId]);

  const loadAnalyticsData = useCallback(async () => {
    try {
      await refreshPublicCatalog();

      if (isResearcher) {
        const headers = await getUserAuthHeaders();
        const resp = await fetch('/api/applications', {
          headers,
          credentials: 'same-origin',
        }).catch(() => null);
        if (resp?.status === 401 && adminSession) {
          invalidateAdminSession(
            lang === 'bn'
              ? 'সেশনের মেয়াদ শেষ হয়েছে। অনুগ্রহ করে পুনরায় লগইন করুন।'
              : 'Session expired. Please sign in again.'
          );
        }
        if (resp?.ok) {
          const data = await parseJsonResponse<{ applications?: ServiceApplication[] }>(resp);
          if (Array.isArray(data?.applications)) {
            setLiveApps(data.applications);
          }
        }
      }
    } catch {
      // Fallback cleanly to baseline statistics
    }
  }, [refreshPublicCatalog, isResearcher, adminSession, invalidateAdminSession, getUserAuthHeaders]);

  useEffect(() => {
    loadAnalyticsData();
  }, [loadAnalyticsData]);

  const totals = useMemo(() => {
    const apps = statisticsList.reduce((sum, s) => sum + s.totalApplications, 0);
    const bens = statisticsList.reduce((sum, s) => sum + s.activeBeneficiaries, 0);
    const coverage = apps > 0 ? Math.round((bens / apps) * 100) : 0;
    return { apps, bens, coverage };
  }, [statisticsList]);

  const maxApps = Math.max(1, ...statisticsList.map((s) => s.totalApplications));

  const districtRows = useMemo(() => {
    const byDistrict = new Map<
      string,
      { district: string; division: string; officesCount: number; liveAppsCount: number; approvedCount: number }
    >();
    officesList.forEach((o) => {
      const existing = byDistrict.get(o.district) || {
        district: o.district,
        division: o.division,
        officesCount: 0,
        liveAppsCount: 0,
        approvedCount: 0,
      };
      existing.officesCount += 1;
      byDistrict.set(o.district, existing);
    });
    liveApps.forEach((a) => {
      const existing = byDistrict.get(a.district) || {
        district: a.district,
        division: a.division,
        officesCount: 0,
        liveAppsCount: 0,
        approvedCount: 0,
      };
      existing.liveAppsCount += 1;
      if (a.status === 'approved') existing.approvedCount += 1;
      byDistrict.set(a.district, existing);
    });
    return Array.from(byDistrict.values());
  }, [officesList, liveApps]);

  const handleSaveDivisionStat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user && !adminSession) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    const target = statisticsList.find((s) => s.statId === editStatId);
    if (!target) return;

    const totalApplications = Math.max(0, Math.round(Number(editAppsVal) || 0));
    const activeBeneficiaries = Math.max(0, Math.round(Number(editBenVal) || 0));
    if (activeBeneficiaries > totalApplications) {
      setErrorMsg(
        lang === 'bn'
          ? 'সক্রিয় উপকারভোগীর সংখ্যা মোট আবেদনের চেয়ে বেশি হতে পারে না।'
          : 'Active beneficiaries cannot exceed total applications.'
      );
      return;
    }
    const pct = totalApplications > 0 ? Math.round((activeBeneficiaries / totalApplications) * 100) : 0;

    const nextList: StatisticsSummary[] = statisticsList.map((s) =>
      s.statId === target.statId
        ? {
            ...s,
            totalApplications,
            activeBeneficiaries,
            coverageRateLabel: `${pct}%`,
          }
        : s
    );

    setSaving(true);
    try {
      const headers = await getUserAuthHeaders();
      const resp = await fetch('/api/cms/statistics', {
        method: 'PUT',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({ statistics: nextList }),
      }).catch(() => null);

      if (resp?.status === 401 && adminSession) {
        invalidateAdminSession('Session expired. Please sign in again.');
      }
      if (resp && !resp.ok && !user) {
        throw new Error(
          await readApiErrorMessage(resp, 'Failed to persist statistics on server.')
        );
      }

      let fsSaved = false;
      if (user) {
        try {
          const statRef = doc(db, 'statistics', target.statId);
          const snap = await getDoc(statRef).catch(() => null);
          if (snap?.exists()) {
            await updateDoc(statRef, {
              totalApplications,
              activeBeneficiaries,
              updatedAt: serverTimestamp(),
            });
          } else {
            await setDoc(statRef, {
              statId: target.statId,
              scope: target.scope,
              regionNameBn: target.regionNameBn,
              regionNameEn: target.regionNameEn,
              totalApplications,
              activeBeneficiaries,
              coverageRateLabel: `${pct}%`,
              updatedAt: serverTimestamp(),
            });
          }
          fsSaved = true;
        } catch (fsErr) {
          if (!resp?.ok && !isFirestoreOfflineError(fsErr)) {
            throw fsErr;
          }
        }
      }

      if (!resp?.ok && !fsSaved) {
        throw new Error(
          lang === 'bn'
            ? 'পরিসংখ্যান সার্ভার বা ডাটাবেজে সংরক্ষণ করা যায়নি।'
            : 'Unable to save statistics to server or Firestore.'
        );
      }

      setStatisticsListState(nextList);
      setSuccessMsg(
        lang === 'bn'
          ? 'বিভাগীয় পরিসংখ্যান সফলভাবে হালনাগাদ হয়েছে।'
          : 'Division statistics updated successfully.'
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save statistics.');
    } finally {
      setSaving(false);
    }
  };

  const handleExportCsv = () => {
    const header = ['StatId', 'Scope', 'RegionBn', 'RegionEn', 'TotalApplications', 'ActiveBeneficiaries', 'Coverage'];
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = [
      header.join(','),
      ...statisticsList.map((s) =>
        [
          s.statId,
          s.scope,
          s.regionNameBn,
          s.regionNameEn,
          s.totalApplications,
          s.activeBeneficiaries,
          s.coverageRateLabel,
        ]
          .map(esc)
          .join(',')
      ),
    ];
    const blob = new Blob([`\uFEFF${rows.join('\n')}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'dss-research-analytics.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const navItems: DashboardNavItem[] = [
    { id: 'national', label: lang === 'bn' ? 'জাতীয় পরিসংখ্যান' : 'National Statistics', Icon: Globe2 },
    { id: 'division', label: lang === 'bn' ? 'বিভাগ ভিত্তিক তথ্য' : 'Division-Wise Data', Icon: Layers },
    { id: 'district', label: lang === 'bn' ? 'জেলা ভিত্তিক তথ্য' : 'District-Wise Data', Icon: MapPin },
    { id: 'charts', label: lang === 'bn' ? 'প্রতিবেদন ও চার্ট' : 'Reports & Charts', Icon: BarChart3 },
  ];

  return (
    <DashboardLayout
      portalTitle={t.dashboards.research}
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

        {successMsg && (
          <div className="bg-[#EAF5EE] border border-emerald-900/15 rounded-xl px-4 py-3 flex items-center gap-2.5 text-sm text-[#16834A] font-medium">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        <div className="bg-white border border-emerald-900/10 rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-xl font-bold text-[#263B30]">
              {navItems.find((i) => i.id === section)?.label}
            </h1>
            <p className="text-xs text-[#263B30]/70">
              {lang === 'bn'
                ? 'গবেষণা ও বিশ্লেষণ ড্যাশবোর্ড (জাতীয় ও লাইভ পরিসংখ্যান)'
                : 'Research & analytics workspace (regional & live portal metrics)'}
            </p>
          </div>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-emerald-900/15 text-xs font-semibold text-[#16834A] hover:bg-[#EAF5EE]"
          >
            <Download className="w-4 h-4" />
            <span>{lang === 'bn' ? 'রিপোর্ট CSV ডাউনলোড' : 'Export Analytics CSV'}</span>
          </button>
        </div>

        {/* TAB 1: NATIONAL */}
        {section === 'national' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                {
                  labelBn: 'মোট জাতীয় আবেদন',
                  labelEn: 'National Applications',
                  val: totals.apps.toLocaleString(),
                },
                {
                  labelBn: 'সক্রিয় উপকারভোগী',
                  labelEn: 'Active Beneficiaries',
                  val: totals.bens.toLocaleString(),
                },
                {
                  labelBn: 'গড় কভারেজ অনুপাত',
                  labelEn: 'Mean Coverage Ratio',
                  val: `${totals.coverage}%`,
                },
                {
                  labelBn: 'লাইভ পোর্টাল আবেদন',
                  labelEn: 'Live Portal Submissions',
                  val: liveApps.length.toLocaleString(),
                },
              ].map((kpi) => (
                <div
                  key={kpi.labelEn}
                  className="bg-[#EAF5EE]/70 border border-emerald-900/10 rounded-xl p-5"
                >
                  <div className="text-2xl font-bold text-[#16834A] tabular-nums">
                    {kpi.val}
                  </div>
                  <div className="text-xs font-semibold text-[#263B30] mt-1">
                    {lang === 'bn' ? kpi.labelBn : kpi.labelEn}
                  </div>
                </div>
              ))}
            </div>

            <div className="bg-white border border-emerald-900/10 rounded-2xl p-6 space-y-5">
              <h2 className="text-base font-bold text-[#263B30]">
                {lang === 'bn'
                  ? 'জাতীয় পর্যায়ের আবেদন ও উপকারভোগী তুলনা'
                  : 'National Application vs Beneficiary Coverage'}
              </h2>
              <div className="space-y-4">
                {statisticsList.map((stat) => {
                  const appPct = Math.round((stat.totalApplications / maxApps) * 100);
                  const benPct = Math.round((stat.activeBeneficiaries / maxApps) * 100);
                  return (
                    <div key={stat.statId} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-[#263B30]">
                          {lang === 'bn' ? stat.regionNameBn : stat.regionNameEn}
                        </span>
                        <span className="font-mono tabular-nums text-[#263B30]/75">
                          {stat.activeBeneficiaries.toLocaleString()} / {stat.totalApplications.toLocaleString()} ({stat.coverageRateLabel})
                        </span>
                      </div>
                      <div className="h-3 w-full bg-[#F7FAF8] rounded-full overflow-hidden border border-emerald-900/10 relative">
                        <div
                          className="h-full bg-[#EAF5EE] rounded-full"
                          style={{ width: `${appPct}%` }}
                        />
                        <div
                          className="h-full bg-[#16834A] rounded-full absolute top-0 left-0"
                          style={{ width: `${benPct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: DIVISION */}
        {section === 'division' && (
          <div className="space-y-6">
            {isResearcher && (
              <form
                onSubmit={handleSaveDivisionStat}
                className="bg-white border border-emerald-900/10 rounded-2xl p-6 grid grid-cols-1 sm:grid-cols-4 gap-4 items-end"
              >
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-[#263B30]">
                    {lang === 'bn' ? 'বিভাগ নির্বাচন করুন' : 'Select Division'}
                  </label>
                  <select
                    value={editStatId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setEditStatId(nextId);
                      const found = statisticsList.find((s) => s.statId === nextId);
                      if (found) {
                        setEditAppsVal(String(found.totalApplications));
                        setEditBenVal(String(found.activeBeneficiaries));
                      }
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-emerald-900/20 text-xs bg-white"
                  >
                    {statisticsList.map((s) => (
                      <option key={s.statId} value={s.statId}>
                        {lang === 'bn' ? s.regionNameBn : s.regionNameEn}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-[#263B30]">
                    {lang === 'bn' ? 'মোট আবেদন' : 'Total Applications'}
                  </label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={editAppsVal}
                    onChange={(e) => setEditAppsVal(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-emerald-900/20 text-xs font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-[#263B30]">
                    {lang === 'bn' ? 'সক্রিয় উপকারভোগী' : 'Active Beneficiaries'}
                  </label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={editBenVal}
                    onChange={(e) => setEditBenVal(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-emerald-900/20 text-xs font-mono"
                  />
                </div>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-[#16834A] text-white text-xs font-semibold hover:bg-[#126B3C] disabled:opacity-60"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{lang === 'bn' ? 'তথ্য আপডেট' : 'Save Metric'}</span>
                </button>
              </form>
            )}

            <div className="bg-white border border-emerald-900/10 rounded-2xl p-6 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-emerald-900/10 text-xs text-[#263B30]/65">
                    <th className="py-3 pr-4 font-semibold">
                      {lang === 'bn' ? 'বিভাগ' : 'Division'}
                    </th>
                    <th className="py-3 pr-4 font-semibold text-right">
                      {lang === 'bn' ? 'মোট আবেদন' : 'Applications'}
                    </th>
                    <th className="py-3 pr-4 font-semibold text-right">
                      {lang === 'bn' ? 'সক্রিয় উপকারভোগী' : 'Beneficiaries'}
                    </th>
                    <th className="py-3 font-semibold text-right">
                      {lang === 'bn' ? 'কভারেজ' : 'Coverage'}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-emerald-900/10">
                  {statisticsList.map((row) => (
                    <tr key={row.statId} className="hover:bg-[#F7FAF8]">
                      <td className="py-3.5 pr-4 font-semibold text-[#263B30]">
                        {lang === 'bn' ? row.regionNameBn : row.regionNameEn}
                      </td>
                      <td className="py-3.5 pr-4 text-right font-mono tabular-nums">
                        {row.totalApplications.toLocaleString()}
                      </td>
                      <td className="py-3.5 pr-4 text-right font-mono tabular-nums text-[#16834A] font-semibold">
                        {row.activeBeneficiaries.toLocaleString()}
                      </td>
                      <td className="py-3.5 text-right font-mono tabular-nums">
                        {row.coverageRateLabel}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 3: DISTRICT */}
        {section === 'district' && (
          <div className="bg-white border border-emerald-900/10 rounded-2xl p-6 space-y-4">
            <h2 className="text-base font-bold text-[#263B30]">
              {lang === 'bn'
                ? 'জেলা ভিত্তিক কার্যালয় ও লাইভ আবেদন চিত্র'
                : 'District-Wise Offices & Live Portal Intake'}
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-emerald-900/10 text-xs text-[#263B30]/65">
                    <th className="py-3 pr-4 font-semibold">
                      {lang === 'bn' ? 'জেলা' : 'District'}
                    </th>
                    <th className="py-3 pr-4 font-semibold">
                      {lang === 'bn' ? 'বিভাগ' : 'Division'}
                    </th>
                    <th className="py-3 pr-4 font-semibold text-right">
                      {lang === 'bn' ? 'সক্রিয় কার্যালয়' : 'Active Offices'}
                    </th>
                    <th className="py-3 pr-4 font-semibold text-right">
                      {lang === 'bn' ? 'লাইভ আবেদন' : 'Live Submissions'}
                    </th>
                    <th className="py-3 font-semibold text-right">
                      {lang === 'bn' ? 'অনুমোদিত' : 'Approved'}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-emerald-900/10">
                  {districtRows.map((row) => (
                    <tr key={row.district} className="hover:bg-[#F7FAF8]">
                      <td className="py-3 pr-4 font-semibold text-[#263B30]">{row.district}</td>
                      <td className="py-3 pr-4 text-[#263B30]/75">{row.division}</td>
                      <td className="py-3 pr-4 text-right font-mono tabular-nums">
                        {row.officesCount}
                      </td>
                      <td className="py-3 pr-4 text-right font-mono tabular-nums text-[#16834A] font-semibold">
                        {row.liveAppsCount}
                      </td>
                      <td className="py-3 text-right font-mono tabular-nums">
                        {row.approvedCount}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 4: CHARTS */}
        {section === 'charts' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white border border-emerald-900/10 rounded-2xl p-6 space-y-4">
              <h2 className="text-base font-bold text-[#263B30]">
                {lang === 'bn' ? 'বিভাগ ভিত্তিক কভারেজ অনুপাত (%)' : 'Division Coverage Ratio (%)'}
              </h2>
              <div className="space-y-3.5">
                {statisticsList.map((stat) => {
                  const pct =
                    stat.totalApplications > 0
                      ? Math.min(100, Math.round((stat.activeBeneficiaries / stat.totalApplications) * 100))
                      : 0;
                  return (
                    <div key={stat.statId} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="font-medium text-[#263B30]">
                          {lang === 'bn' ? stat.regionNameBn : stat.regionNameEn}
                        </span>
                        <span className="font-mono font-bold text-[#16834A] tabular-nums">
                          {pct}%
                        </span>
                      </div>
                      <div className="h-2.5 bg-[#EAF5EE] rounded-full overflow-hidden">
                        <div className="h-full bg-[#16834A] rounded-full" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="bg-white border border-emerald-900/10 rounded-2xl p-6 space-y-4">
              <h2 className="text-base font-bold text-[#263B30]">
                {lang === 'bn' ? 'লাইভ পোর্টাল আবেদনের অবস্থা' : 'Live Portal Status Distribution'}
              </h2>
              <div className="space-y-3">
                {(['submitted', 'under_review', 'approved', 'rejected'] as const).map((statusKey) => {
                  const count = liveApps.filter((a) => a.status === statusKey).length;
                  const pct = liveApps.length > 0 ? Math.round((count / liveApps.length) * 100) : 0;
                  const statusLabel =
                    statusKey === 'submitted'
                      ? lang === 'bn'
                        ? 'দাখিলকৃত'
                        : 'Submitted'
                      : statusKey === 'under_review'
                        ? lang === 'bn'
                          ? 'যাচাই চলমান'
                          : 'Under Review'
                        : statusKey === 'approved'
                          ? lang === 'bn'
                            ? 'অনুমোদিত'
                            : 'Approved'
                          : lang === 'bn'
                            ? 'প্রত্যাখ্যাত'
                            : 'Rejected';
                  return (
                    <div key={statusKey} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="font-semibold text-[#263B30]">{statusLabel}</span>
                        <span className="font-mono font-bold text-[#263B30] tabular-nums">
                          {count} ({pct}%)
                        </span>
                      </div>
                      <div className="h-2.5 bg-[#F7FAF8] border border-emerald-900/10 rounded-full overflow-hidden">
                        <div className="h-full bg-[#16834A] rounded-full" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
