import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  User,
  FileText,
  Activity,
  Bell,
  FolderOpen,
  MessageSquareWarning,
  PlusCircle,
  Save,
  CheckCircle2,
  Send,
  Upload,
} from 'lucide-react';
import {
  collection,
  deleteField,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { useApp } from '../../context/AppContext';
import { db, isFirestoreOfflineError } from '../../lib/firebase';
import {
  BLUEPRINT_CONSTRAINTS,
  CitizenComplaint,
  CitizenDocumentMeta,
  ServiceApplication,
} from '../../types/dss';
import { DashboardLayout, DashboardNavItem } from '../../components/layout/DashboardLayout';
import {
  EmptyState,
  ErrorAlert,
  LoadingSkeletonRows,
  StatusLabel,
} from '../../components/ui/StateDisplay';
import { ApplicationFormDetailsView } from '../../components/ui/ApplicationFormDetailsView';
import { parseApiResult, parseJsonResponse, readApiErrorMessage } from '../../lib/http';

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

function formatTimestampDate(raw: unknown, fallback = ''): string {
  if (
    raw &&
    typeof raw === 'object' &&
    'toDate' in raw &&
    typeof (raw as { toDate?: () => Date }).toDate === 'function'
  ) {
    return (raw as { toDate: () => Date }).toDate().toISOString().slice(0, 10);
  }
  if (typeof raw === 'string' && raw.length >= 10) {
    return raw.slice(0, 10);
  }
  return fallback || new Date().toISOString().slice(0, 10);
}

export function CitizenDashboard() {
  const {
    lang,
    user,
    adminSession,
    invalidateAdminSession,
    getUserAuthHeaders,
    servicesList,
    officesList,
    noticesList,
    t,
  } = useApp();
  const navigate = useNavigate();

  const [section, setSection] = useState('profile');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [applications, setApplications] = useState<ServiceApplication[]>([]);
  const [complaints, setComplaints] = useState<CitizenComplaint[]>([]);
  const [documents, setDocuments] = useState<CitizenDocumentMeta[]>([]);

  // Profile fields
  const [displayName, setDisplayName] = useState('');
  const [division, setDivision] = useState('Dhaka');
  const [district, setDistrict] = useState('Dhaka');
  const [privateEmail, setPrivateEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');

  // Inline application remarks edit
  const [editingAppId, setEditingAppId] = useState<string | null>(null);
  const [editingRemarks, setEditingRemarks] = useState('');
  const [expandedAppId, setExpandedAppId] = useState<string | null>(null);

  // Document form fields
  const [docAppId, setDocAppId] = useState('');
  const [docType, setDocType] = useState<CitizenDocumentMeta['docType']>('nid_copy');
  const [docFileName, setDocFileName] = useState('');

  // Complaint form fields
  const activeOffices = officesList.filter((o) => o.isActive !== false);
  const [cmpOfficeId, setCmpOfficeId] = useState(
    activeOffices[0]?.officeId || 'off-dhaka-metro'
  );
  const [cmpSubject, setCmpSubject] = useState('');
  const [cmpDescription, setCmpDescription] = useState('');

  useEffect(() => {
    if (
      activeOffices.length > 0 &&
      !activeOffices.some((o) => o.officeId === cmpOfficeId)
    ) {
      setCmpOfficeId(activeOffices[0].officeId);
    }
  }, [activeOffices, cmpOfficeId]);

  const navItems: DashboardNavItem[] = [
    { id: 'profile', label: lang === 'bn' ? 'ব্যক্তিগত প্রোফাইল' : 'Personal Profile', Icon: User },
    { id: 'applications', label: lang === 'bn' ? 'আমার আবেদনসমূহ' : 'Applications', Icon: FileText },
    { id: 'status', label: lang === 'bn' ? 'আবেদনের অবস্থা' : 'Application Status', Icon: Activity },
    { id: 'notifications', label: lang === 'bn' ? 'নোটিফিকেশন' : 'Notifications', Icon: Bell },
    { id: 'documents', label: lang === 'bn' ? 'নথিপত্র' : 'Documents', Icon: FolderOpen },
    { id: 'complaints', label: lang === 'bn' ? 'অভিযোগ ও প্রতিকার' : 'Complaints', Icon: MessageSquareWarning },
  ];

  const loadCitizenData = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const headers = await getUserAuthHeaders();
      const hasAuthSession =
        Boolean(adminSession && adminSession.expiresAt > Date.now()) ||
        Boolean(headers.Authorization) ||
        Boolean(headers['X-Firebase-Id-Token']);

      let serverApps: ServiceApplication[] = [];
      let serverComplaints: CitizenComplaint[] = [];
      let serverDocs: CitizenDocumentMeta[] = [];

      if (hasAuthSession) {
        const [appResp, cmpResp, docResp] = await Promise.all([
          fetch('/api/applications', { headers, credentials: 'same-origin' }).catch(() => null),
          fetch('/api/complaints', { headers, credentials: 'same-origin' }).catch(() => null),
          fetch('/api/documents', { headers, credentials: 'same-origin' }).catch(() => null),
        ]);
        if (
          adminSession &&
          (appResp?.status === 401 || cmpResp?.status === 401 || docResp?.status === 401)
        ) {
          invalidateAdminSession(
            lang === 'bn'
              ? 'সেশনের মেয়াদ শেষ হয়েছে। অনুগ্রহ করে পুনরায় লগইন করুন।'
              : 'Session expired. Please sign in again.'
          );
        }
        if (appResp?.ok) {
          const data = await parseJsonResponse<{
            applications?: (ServiceApplication & { updatedAt?: string; createdAt?: string })[];
          }>(appResp);
          serverApps = Array.isArray(data?.applications) ? data.applications : [];
        }
        if (cmpResp?.ok) {
          const data = await parseJsonResponse<{
            complaints?: (CitizenComplaint & { updatedAt?: string; createdAt?: string })[];
          }>(cmpResp);
          serverComplaints = Array.isArray(data?.complaints) ? data.complaints : [];
        }
        if (docResp?.ok) {
          const data = await parseJsonResponse<{
            documents?: (CitizenDocumentMeta & { updatedAt?: string; createdAt?: string })[];
          }>(docResp);
          serverDocs = Array.isArray(data?.documents) ? data.documents : [];
        }
      }

      if (!user) {
        setDisplayName(adminSession?.username || '');
        setApplications(serverApps);
        setComplaints(serverComplaints);
        setDocuments(serverDocs);
        if (serverApps.length > 0) {
          setDocAppId((prev) =>
            prev && serverApps.some((a) => a.applicationId === prev)
              ? prev
              : serverApps[0].applicationId
          );
        }
        return;
      }

      const [userSnap, privSnap, appSnap, cmpSnap, docSnap] = await Promise.all([
        getDoc(doc(db, 'users', user.uid)).catch(() => null),
        getDoc(doc(db, 'users', user.uid, 'private', 'details')).catch(() => null),
        getDocs(
          query(
            collection(db, 'applications'),
            where('applicantUid', '==', user.uid),
            limit(30)
          )
        ).catch(() => null),
        getDocs(
          query(
            collection(db, 'complaints'),
            where('citizenUid', '==', user.uid),
            limit(30)
          )
        ).catch(() => null),
        getDocs(
          query(
            collection(db, 'documents'),
            where('ownerUid', '==', user.uid),
            limit(30)
          )
        ).catch(() => null),
      ]);

      if (userSnap?.exists()) {
        const u = userSnap.data();
        setDisplayName(String(u.displayName || user.displayName || ''));
        setDivision(String(u.division || 'Dhaka'));
        setDistrict(String(u.district || 'Dhaka'));
      } else {
        setDisplayName(user.displayName || '');
      }

      if (privSnap?.exists()) {
        const p = privSnap.data();
        setPrivateEmail(String(p.email || user.email || ''));
        setPhone(String(p.phone || ''));
        setAddress(String(p.address || ''));
      } else {
        setPrivateEmail(user.email || '');
      }

      type TimedApp = ServiceApplication & { _ts?: number };
      const fsApps: TimedApp[] = appSnap
        ? appSnap.docs.map((d) => {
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
              remarks: x.remarks,
              submittedDateLabel: formatTimestampDate(x.createdAt),
              ...(x.formDetails ? { formDetails: x.formDetails } : {}),
              _ts: parseUpdatedAtMs(x.updatedAt || x.createdAt),
            };
          })
        : [];

      type TimedCmp = CitizenComplaint & { _ts?: number };
      const fsComplaints: TimedCmp[] = cmpSnap
        ? cmpSnap.docs.map((d) => {
            const x = d.data();
            return {
              complaintId: x.complaintId,
              citizenUid: x.citizenUid,
              officeId: x.officeId,
              subject: x.subject,
              description: x.description,
              status: x.status,
              createdDateLabel: formatTimestampDate(x.createdAt),
              _ts: parseUpdatedAtMs(x.updatedAt || x.createdAt),
            };
          })
        : [];

      type TimedDoc = CitizenDocumentMeta & { _ts?: number };
      const fsDocs: TimedDoc[] = docSnap
        ? docSnap.docs.map((d) => {
            const x = d.data();
            return {
              documentId: x.documentId,
              ownerUid: x.ownerUid,
              applicationId: x.applicationId,
              docType: x.docType,
              fileName: x.fileName,
              verifiedStatus: x.verifiedStatus,
              uploadedDateLabel: formatTimestampDate(x.createdAt),
              _ts: parseUpdatedAtMs(x.updatedAt || x.createdAt),
            };
          })
        : [];

      // Merge & deduplicate by keeping the newer updatedAt record while preserving formDetails
      const appMap = new Map<string, TimedApp>();
      fsApps.forEach((a) => appMap.set(a.applicationId, a));
      (serverApps as (ServiceApplication & { updatedAt?: string; createdAt?: string })[]).forEach((srv) => {
        const srvTs = parseUpdatedAtMs(srv.updatedAt || srv.createdAt);
        const existing = appMap.get(srv.applicationId);
        if (!existing || srvTs >= (existing._ts || 0)) {
          appMap.set(srv.applicationId, {
            ...srv,
            formDetails: srv.formDetails || existing?.formDetails,
            _ts: srvTs,
          });
        } else if (!existing.formDetails && srv.formDetails) {
          appMap.set(srv.applicationId, { ...existing, formDetails: srv.formDetails });
        }
      });
      const mergedApps: ServiceApplication[] = Array.from(appMap.values()).map(({ _ts, ...rest }) => {
        void _ts;
        return rest;
      });
      setApplications(mergedApps);
      if (mergedApps.length > 0) {
        setDocAppId((prev) =>
          prev && mergedApps.some((a) => a.applicationId === prev)
            ? prev
            : mergedApps[0].applicationId
        );
      }

      const cmpMap = new Map<string, TimedCmp>();
      fsComplaints.forEach((c) => cmpMap.set(c.complaintId, c));
      (serverComplaints as (CitizenComplaint & { updatedAt?: string; createdAt?: string })[]).forEach((srv) => {
        const srvTs = parseUpdatedAtMs(srv.updatedAt || srv.createdAt);
        const existing = cmpMap.get(srv.complaintId);
        if (!existing || srvTs >= (existing._ts || 0)) {
          cmpMap.set(srv.complaintId, { ...srv, _ts: srvTs });
        }
      });
      setComplaints(
        Array.from(cmpMap.values()).map(({ _ts, ...rest }) => {
          void _ts;
          return rest;
        })
      );

      const docMap = new Map<string, TimedDoc>();
      fsDocs.forEach((d) => docMap.set(d.documentId, d));
      (serverDocs as (CitizenDocumentMeta & { updatedAt?: string; createdAt?: string })[]).forEach((srv) => {
        const srvTs = parseUpdatedAtMs(srv.updatedAt || srv.createdAt);
        const existing = docMap.get(srv.documentId);
        if (!existing || srvTs >= (existing._ts || 0)) {
          docMap.set(srv.documentId, { ...srv, _ts: srvTs });
        }
      });
      setDocuments(
        Array.from(docMap.values()).map(({ _ts, ...rest }) => {
          void _ts;
          return rest;
        })
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to load citizen portal records.'
      );
    } finally {
      setLoading(false);
    }
  }, [user, adminSession, invalidateAdminSession, getUserAuthHeaders, lang]);

  useEffect(() => {
    loadCitizenData();
  }, [loadCitizenData]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setErrorMsg(null);
    setSuccessMsg(null);

    const cleanName = displayName.trim();
    const cleanDiv = division.trim();
    const cleanDist = district.trim();
    const cleanPhone = phone.trim();
    const cleanAddress = address.trim();

    if (
      cleanName.length < BLUEPRINT_CONSTRAINTS.displayName.min ||
      cleanName.length > BLUEPRINT_CONSTRAINTS.displayName.max
    ) {
      setErrorMsg(
        lang === 'bn'
          ? 'নাম ২ থেকে ১০০ অক্ষরের মধ্যে হতে হবে।'
          : 'Display name must be 2-100 characters.'
      );
      return;
    }
    if (cleanDist.length < 2 || cleanDist.length > 60) {
      setErrorMsg(
        lang === 'bn'
          ? 'জেলার নাম ২ থেকে ৬০ অক্ষরের মধ্যে হতে হবে।'
          : 'District must be 2-60 characters.'
      );
      return;
    }
    if (cleanPhone && (cleanPhone.length < 6 || cleanPhone.length > 24)) {
      setErrorMsg(
        lang === 'bn'
          ? 'ফোন নম্বর ৬ থেকে ২৪ অক্ষরের মধ্যে হতে হবে।'
          : 'Phone number must be 6-24 characters.'
      );
      return;
    }
    if (cleanAddress && (cleanAddress.length < 2 || cleanAddress.length > 240)) {
      setErrorMsg(
        lang === 'bn'
          ? 'ঠিকানা ২ থেকে ২৪০ অক্ষরের মধ্যে হতে হবে।'
          : 'Address must be 2-240 characters.'
      );
      return;
    }

    setSaving(true);
    try {
      const userRef = doc(db, 'users', user.uid);
      const userSnap = await getDoc(userRef);
      if (userSnap.exists()) {
        await updateDoc(userRef, {
          displayName: cleanName,
          preferredLang: lang,
          division: cleanDiv.slice(0, 60),
          district: cleanDist.slice(0, 60),
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(userRef, {
          uid: user.uid,
          displayName: cleanName,
          preferredLang: lang,
          division: cleanDiv.slice(0, 60),
          district: cleanDist.slice(0, 60),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      const privateRef = doc(db, 'users', user.uid, 'private', 'details');
      const privPayload: Record<string, unknown> = {
        uid: user.uid,
        email: (privateEmail || user.email || 'citizen@example.com').slice(0, 150),
        phone: cleanPhone ? cleanPhone : deleteField(),
        address: cleanAddress ? cleanAddress : deleteField(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(privateRef, privPayload, { merge: true });

      setSuccessMsg(
        lang === 'bn'
          ? 'আপনার ব্যক্তিগত প্রোফাইল সফলভাবে সংরক্ষিত হয়েছে।'
          : 'Citizen profile updated securely.'
      );
    } catch (err) {
      setErrorMsg(
        isFirestoreOfflineError(err)
          ? lang === 'bn'
            ? 'নেটওয়ার্ক বিচ্ছিন্ন থাকায় প্রোফাইল সংরক্ষণ করা যায়নি।'
            : 'Unable to reach Firestore right now. Check connection and try again.'
          : err instanceof Error
            ? err.message
            : 'Unable to save profile.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateRemarks = async (applicationId: string) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    const cleanRemarks = editingRemarks.trim().slice(0, BLUEPRINT_CONSTRAINTS.remarks.max);
    setSaving(true);
    try {
      const headers = await getUserAuthHeaders();
      const resp = await fetch(`/api/applications/${encodeURIComponent(applicationId)}`, {
        method: 'PATCH',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({ remarks: cleanRemarks }),
      }).catch(() => null);

      if (resp?.status === 401 && adminSession) {
        invalidateAdminSession('Session expired. Please sign in again.');
      }

      if (resp && !resp.ok && resp.status !== 404) {
        throw new Error(await readApiErrorMessage(resp, 'Failed to update remarks'));
      }

      let fsUpdated = false;
      if (user) {
        try {
          const appRef = doc(db, 'applications', applicationId);
          const snap = await getDoc(appRef);
          if (snap.exists()) {
            await updateDoc(appRef, {
              remarks: cleanRemarks,
              updatedAt: serverTimestamp(),
            });
            fsUpdated = true;
          }
        } catch (fsErr) {
          if (!resp?.ok && !isFirestoreOfflineError(fsErr)) {
            throw fsErr;
          }
        }
      }

      if (!resp?.ok && !fsUpdated) {
        throw new Error(
          lang === 'bn'
            ? 'আবেদন মন্তব্য সার্ভারে সংরক্ষণ করা সম্ভব হয়নি।'
            : 'Unable to persist remarks on server or Firestore.'
        );
      }

      setApplications((prev) =>
        prev.map((a) =>
          a.applicationId === applicationId ? { ...a, remarks: cleanRemarks } : a
        )
      );
      setEditingAppId(null);
      setSuccessMsg(
        lang === 'bn' ? 'আবেদনের মন্তব্য হালনাগাদ হয়েছে।' : 'Application note updated.'
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Update failed.');
    } finally {
      setSaving(false);
    }
  };

  const handleSubmitDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    const cleanFileName = docFileName.trim().slice(0, 120);
    if (!docAppId || cleanFileName.length < 3) {
      setErrorMsg(
        lang === 'bn'
          ? 'অনুগ্রহ করে আবেদন নির্বাচন করুন এবং কমপক্ষে ৩ অক্ষরের ফাইলের নাম দিন।'
          : 'Select an application and enter a valid file reference (min 3 chars).'
      );
      return;
    }

    setSaving(true);
    const documentId = `doc-${Date.now()}-${Math.floor(Math.random() * 900 + 100)}`;
    try {
      const headers = await getUserAuthHeaders();
      const resp = await fetch('/api/documents', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({
          documentId,
          applicationId: docAppId,
          docType,
          fileName: cleanFileName,
        }),
      });
      const { data: resData, errorMessage } = await parseApiResult<{
        error?: string;
        document?: CitizenDocumentMeta;
      }>(resp, 'Failed to attach document metadata.');
      if (resp.status === 401 && adminSession) {
        invalidateAdminSession('Session expired. Please sign in again.');
      }
      if (!resp.ok || !resData?.document) {
        throw new Error(errorMessage);
      }

      if (user) {
        try {
          const appSnap = await getDoc(doc(db, 'applications', docAppId));
          if (appSnap.exists()) {
            await setDoc(doc(db, 'documents', documentId), {
              documentId,
              ownerUid: user.uid,
              applicationId: docAppId,
              docType,
              fileName: cleanFileName,
              verifiedStatus: 'pending',
              createdAt: serverTimestamp(),
            });
          }
        } catch (fsErr) {
          if (!isFirestoreOfflineError(fsErr)) {
            console.warn('Firestore document mirror skipped:', fsErr);
          }
        }
      }

      setDocuments((prev) => [resData.document!, ...prev]);
      setDocFileName('');
      setSuccessMsg(
        lang === 'bn'
          ? 'নথির রেফারেন্স সফলভাবে যুক্ত হয়েছে।'
          : 'Document reference attached.'
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Document submit failed.');
    } finally {
      setSaving(false);
    }
  };

  const handleSubmitComplaint = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    const cleanSub = cmpSubject.trim();
    const cleanDesc = cmpDescription.trim();
    if (cleanSub.length < 3 || cleanSub.length > 140) {
      setErrorMsg(
        lang === 'bn'
          ? 'অভিযোগের বিষয় ৩ থেকে ১৪০ অক্ষরের মধ্যে হতে হবে।'
          : 'Subject must be 3-140 characters.'
      );
      return;
    }
    if (cleanDesc.length < 10 || cleanDesc.length > 1000) {
      setErrorMsg(
        lang === 'bn'
          ? 'বিস্তারিত বিবরণ ১০ থেকে ১০০০ অক্ষরের মধ্যে হতে হবে।'
          : 'Description must be 10-1000 characters.'
      );
      return;
    }

    setSaving(true);
    const complaintId = `cmp-${Date.now()}-${Math.floor(Math.random() * 900 + 100)}`;
    try {
      const headers = await getUserAuthHeaders();
      const resp = await fetch('/api/complaints', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({
          complaintId,
          officeId: cmpOfficeId,
          subject: cleanSub,
          description: cleanDesc,
        }),
      });
      const { data: resData, errorMessage } = await parseApiResult<{
        error?: string;
        complaint?: CitizenComplaint;
      }>(resp, 'Failed to submit complaint.');
      if (resp.status === 401 && adminSession) {
        invalidateAdminSession('Session expired. Please sign in again.');
      }
      if (!resp.ok || !resData?.complaint) {
        throw new Error(errorMessage);
      }

      if (user) {
        try {
          const offSnap = await getDoc(doc(db, 'offices', cmpOfficeId));
          if (offSnap.exists()) {
            await setDoc(doc(db, 'complaints', complaintId), {
              complaintId,
              citizenUid: user.uid,
              officeId: cmpOfficeId,
              subject: cleanSub,
              description: cleanDesc,
              status: 'open',
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        } catch (fsErr) {
          if (!isFirestoreOfflineError(fsErr)) {
            console.warn('Firestore complaint mirror skipped:', fsErr);
          }
        }
      }

      setComplaints((prev) => [resData.complaint!, ...prev]);
      setCmpSubject('');
      setCmpDescription('');
      setSuccessMsg(
        lang === 'bn'
          ? 'অভিযোগ সফলভাবে দাখিল হয়েছে।'
          : 'Complaint submitted successfully.'
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Complaint submission failed.');
    } finally {
      setSaving(false);
    }
  };

  const publishedNotices = noticesList.filter((n) => n.published !== false);

  return (
    <DashboardLayout
      portalTitle={t.dashboards.citizen}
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

        {section === 'profile' && (
          <div className="bg-white border border-emerald-900/10 rounded-2xl p-6 sm:p-8 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h1 className="text-xl font-bold text-[#263B30]">
                  {lang === 'bn' ? 'নাগরিক প্রোফাইল (সুরক্ষিত)' : 'Citizen Profile (Protected)'}
                </h1>
                <p className="text-xs text-[#263B30]/70 mt-1">
                  {user
                    ? lang === 'bn'
                      ? 'ব্যক্তিগত তথ্য ফায়ারস্টোরের আলাদা প্রাইভেট সাব-কালেকশনে সংরক্ষিত।'
                      : 'PII is isolated inside your private Firestore subcollection.'
                    : lang === 'bn'
                      ? 'অ্যাডমিন সেশন প্রিভিউ মোড সক্রিয় — ব্যক্তিগত প্রোফাইল সম্পাদনা করতে Google অ্যাকাউন্ট দিয়ে সাইন-ইন করুন।'
                      : 'Admin preview session active — sign in with Google to edit a citizen PII profile.'}
                </p>
              </div>
              <Link
                to="/apply"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#16834A] text-white text-xs font-semibold hover:bg-[#126B3C]"
              >
                <PlusCircle className="w-4 h-4" />
                <span>{lang === 'bn' ? 'নতুন আবেদন' : 'New Application'}</span>
              </Link>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 bg-[#EAF5EE]/60 rounded-xl p-5 text-sm">
              <div>
                <div className="text-xs text-[#263B30]/65">
                  {lang === 'bn' ? 'যাচাইকৃত ইমেইল / আইডি' : 'Verified Email / ID'}
                </div>
                <div className="font-mono text-xs text-[#263B30] mt-0.5 break-all">
                  {privateEmail || user?.email || adminSession?.username || '-'}
                </div>
              </div>
              <div>
                <div className="text-xs text-[#263B30]/65">UID</div>
                <div className="font-mono text-xs text-[#263B30]/80 mt-0.5 break-all">
                  {user?.uid || `admin:${adminSession?.username || 'session'}`}
                </div>
              </div>
              <div>
                <div className="text-xs text-[#263B30]/65">
                  {lang === 'bn' ? 'মোট আবেদন' : 'Submitted Applications'}
                </div>
                <div className="font-bold text-[#16834A] tabular-nums mt-0.5">
                  {applications.length}
                </div>
              </div>
            </div>

            {user && (
              <form onSubmit={handleSaveProfile} className="space-y-4 pt-2 border-t border-emerald-900/10">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-[#263B30]">
                      {lang === 'bn' ? 'পূর্ণ নাম' : 'Display Name'}
                    </label>
                    <input
                      type="text"
                      required
                      minLength={2}
                      maxLength={100}
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      className="w-full px-3.5 py-2 rounded-lg border border-emerald-900/20 text-sm focus:border-[#16834A] outline-none"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-[#263B30]">
                      {lang === 'bn' ? 'ফোন নম্বর (প্রাইভেট)' : 'Phone Number (Private)'}
                    </label>
                    <input
                      type="text"
                      maxLength={24}
                      placeholder="+8801XXXXXXXXX"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className="w-full px-3.5 py-2 rounded-lg border border-emerald-900/20 text-sm font-mono focus:border-[#16834A] outline-none"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-[#263B30]">
                      {lang === 'bn' ? 'বিভাগ' : 'Division'}
                    </label>
                    <select
                      value={division}
                      onChange={(e) => setDivision(e.target.value)}
                      className="w-full px-3.5 py-2 rounded-lg border border-emerald-900/20 text-sm bg-white focus:border-[#16834A] outline-none"
                    >
                      {['Dhaka', 'Chattogram', 'Rajshahi', 'Khulna', 'Sylhet', 'Rangpur', 'Barishal', 'Mymensingh'].map(
                        (d) => (
                          <option key={d} value={d}>
                            {d}
                          </option>
                        )
                      )}
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-[#263B30]">
                      {lang === 'bn' ? 'জেলা' : 'District'}
                    </label>
                    <input
                      type="text"
                      required
                      minLength={2}
                      maxLength={60}
                      value={district}
                      onChange={(e) => setDistrict(e.target.value)}
                      className="w-full px-3.5 py-2 rounded-lg border border-emerald-900/20 text-sm focus:border-[#16834A] outline-none"
                    />
                  </div>
                  <div className="space-y-1.5 sm:col-span-2">
                    <label className="block text-xs font-semibold text-[#263B30]">
                      {lang === 'bn' ? 'বর্তমান ঠিকানা (প্রাইভেট)' : 'Address (Private)'}
                    </label>
                    <input
                      type="text"
                      maxLength={240}
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      className="w-full px-3.5 py-2 rounded-lg border border-emerald-900/20 text-sm focus:border-[#16834A] outline-none"
                    />
                  </div>
                </div>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-[#16834A] text-white text-xs font-semibold hover:bg-[#126B3C] disabled:opacity-60"
                  >
                    <Save className="w-4 h-4" />
                    <span>{lang === 'bn' ? 'প্রোফাইল সংরক্ষণ করুন' : 'Save Profile'}</span>
                  </button>
                </div>
              </form>
            )}
          </div>
        )}

        {(section === 'applications' || section === 'status') && (
          <div className="bg-white border border-emerald-900/10 rounded-2xl p-6 sm:p-8 space-y-5">
            <div className="flex items-center justify-between gap-4">
              <h1 className="text-xl font-bold text-[#263B30]">
                {section === 'applications'
                  ? lang === 'bn'
                    ? 'আমার আবেদনসমূহ'
                    : 'My Applications'
                  : lang === 'bn'
                    ? 'আবেদনের বর্তমান অবস্থা'
                    : 'Application Status Tracker'}
              </h1>
              <Link
                to="/apply"
                className="text-xs font-semibold text-[#16834A] hover:underline"
              >
                {lang === 'bn' ? '+ নতুন আবেদন' : '+ New Application'}
              </Link>
            </div>

            {loading ? (
              <LoadingSkeletonRows count={3} />
            ) : applications.length === 0 ? (
              <EmptyState
                title={lang === 'bn' ? 'এখনো কোনো আবেদন জমা হয়নি' : 'No applications submitted yet'}
                description={
                  lang === 'bn'
                    ? 'আপনি অনলাইন আবেদন ফরম ব্যবহার করে প্রথম আবেদন জমা দিতে পারেন।'
                    : 'Submit your first application using the online intake form.'
                }
                actionLabel={lang === 'bn' ? 'আবেদন ফরমে যান' : 'Open Application Form'}
                onAction={() => navigate('/apply')}
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-emerald-900/10 text-[#263B30]/65 text-xs">
                      <th className="py-3 pr-4 font-semibold">
                        {lang === 'bn' ? 'ট্র্যাকিং কোড' : 'Tracking Code'}
                      </th>
                      <th className="py-3 pr-4 font-semibold">
                        {lang === 'bn' ? 'সেবা ও কার্যালয়' : 'Service & Office'}
                      </th>
                      <th className="py-3 pr-4 font-semibold">
                        {lang === 'bn' ? 'তারিখ' : 'Date'}
                      </th>
                      <th className="py-3 pr-4 font-semibold">
                        {lang === 'bn' ? 'মন্তব্য' : 'Remarks'}
                      </th>
                      <th className="py-3 font-semibold text-right">
                        {lang === 'bn' ? 'অবস্থা' : 'Status'}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-emerald-900/10">
                    {applications.map((app) => {
                      const srv = servicesList.find((s) => s.serviceId === app.serviceId);
                      const off = officesList.find((o) => o.officeId === app.officeId);
                      const isEditingThis = editingAppId === app.applicationId;
                      const isExpanded = expandedAppId === app.applicationId;
                      return (
                        <React.Fragment key={app.applicationId}>
                          <tr>
                            <td className="py-3.5 pr-4 font-mono text-xs font-bold tabular-nums align-top">
                              <Link to="/tracking" className="text-[#16834A] hover:underline">
                                {app.trackingCode}
                              </Link>
                            </td>
                            <td className="py-3.5 pr-4 align-top">
                              <div className="font-medium text-[#263B30]">
                                {srv ? (lang === 'bn' ? srv.titleBn : srv.titleEn) : app.serviceId}
                              </div>
                              <div className="text-xs text-[#263B30]/65">
                                {off ? (lang === 'bn' ? off.nameBn : off.nameEn) : app.district}
                              </div>
                              {app.formDetails && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedAppId(isExpanded ? null : app.applicationId)
                                  }
                                  className="mt-1 text-[11px] font-semibold text-[#16834A] hover:underline"
                                >
                                  {isExpanded
                                    ? lang === 'bn'
                                      ? 'আবেদনপত্র লুকান'
                                      : 'Hide Form'
                                    : lang === 'bn'
                                      ? 'আবেদনপত্র দেখুন'
                                      : 'View Form'}
                                </button>
                              )}
                            </td>
                            <td className="py-3.5 pr-4 font-mono text-xs tabular-nums text-[#263B30]/75 align-top">
                              {app.submittedDateLabel}
                            </td>
                            <td className="py-3.5 pr-4 text-xs text-[#263B30]/80 align-top max-w-xs">
                              {isEditingThis ? (
                                <div className="flex items-center gap-1.5">
                                  <input
                                    type="text"
                                    maxLength={300}
                                    value={editingRemarks}
                                    onChange={(e) => setEditingRemarks(e.target.value)}
                                    className="px-2.5 py-1 rounded border border-emerald-900/20 text-xs w-full"
                                  />
                                  <button
                                    type="button"
                                    disabled={saving}
                                    onClick={() => handleUpdateRemarks(app.applicationId)}
                                    className="px-2.5 py-1 rounded bg-[#16834A] text-white text-xs font-semibold shrink-0"
                                  >
                                    {lang === 'bn' ? 'সংরক্ষণ' : 'Save'}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={saving}
                                    onClick={() => {
                                      setEditingAppId(null);
                                      setEditingRemarks('');
                                    }}
                                    className="px-2 py-1 rounded border border-emerald-900/20 text-xs font-semibold text-[#263B30] hover:bg-[#F7FAF8] shrink-0"
                                  >
                                    {lang === 'bn' ? 'বাতিল' : 'Cancel'}
                                  </button>
                                </div>
                              ) : (
                                <div className="space-y-1">
                                  <p>{app.remarks || '-'}</p>
                                  {app.status === 'submitted' && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingAppId(app.applicationId);
                                        setEditingRemarks(app.remarks || '');
                                      }}
                                      className="text-[11px] font-semibold text-[#16834A] hover:underline"
                                    >
                                      {lang === 'bn' ? 'মন্তব্য সংশোধন' : 'Edit note'}
                                    </button>
                                  )}
                                </div>
                              )}
                            </td>
                            <td className="py-3.5 text-right align-top">
                              <StatusLabel status={app.status} lang={lang} />
                            </td>
                          </tr>
                          {isExpanded && app.formDetails && (
                            <tr>
                              <td colSpan={5} className="pb-4 pt-1">
                                <ApplicationFormDetailsView
                                  details={app.formDetails}
                                  lang={lang}
                                  division={app.division}
                                  district={app.district}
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

        {section === 'notifications' && (
          <div className="bg-white border border-emerald-900/10 rounded-2xl p-6 sm:p-8 space-y-4">
            <h1 className="text-xl font-bold text-[#263B30]">
              {lang === 'bn' ? 'নাগরিক নোটিফিকেশন ও ঘোষণা' : 'Citizen Notifications'}
            </h1>
            <div className="space-y-3">
              {publishedNotices.map((n) => (
                <div
                  key={n.noticeId}
                  className="bg-[#EAF5EE]/60 border border-emerald-900/10 rounded-xl p-4 space-y-1"
                >
                  <div className="text-xs font-mono text-[#263B30]/60 tabular-nums">
                    {n.publishedDate}
                  </div>
                  <div className="text-sm font-bold text-[#263B30]">
                    {lang === 'bn' ? n.titleBn : n.titleEn}
                  </div>
                  <p className="text-xs text-[#263B30]/75">
                    {lang === 'bn' ? n.summaryBn : n.summaryEn}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}

        {section === 'documents' && (
          <div className="space-y-6">
            <div className="bg-white border border-emerald-900/10 rounded-2xl p-6 sm:p-8 space-y-5">
              <div>
                <h1 className="text-xl font-bold text-[#263B30]">
                  {lang === 'bn' ? 'নথিপত্র ও সনদ সংযুক্তি' : 'Application Documents'}
                </h1>
                <p className="text-xs text-[#263B30]/70 mt-1">
                  {lang === 'bn'
                    ? 'আপনার আবেদনের সাথে জাতীয় পরিচয়পত্র, সনদ বা ছবির নথি রেফারেন্স যুক্ত করুন।'
                    : 'Attach verified document metadata references linked to your applications.'}
                </p>
              </div>

              {applications.length === 0 ? (
                <EmptyState
                  title={lang === 'bn' ? 'প্রথমে একটি আবেদন জমা দিন' : 'Submit an application first'}
                  description={
                    lang === 'bn'
                      ? 'নথিপত্র সংযুক্ত করার জন্য অন্তত একটি সক্রিয় আবেদন থাকা প্রয়োজন।'
                      : 'You need at least one submitted application before attaching document references.'
                  }
                  actionLabel={lang === 'bn' ? 'আবেদন করুন' : 'Open Application Form'}
                  onAction={() => navigate('/apply')}
                />
              ) : (
                <form onSubmit={handleSubmitDocument} className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end bg-[#F7FAF8] p-4 rounded-xl border border-emerald-900/10">
                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-[#263B30]">
                      {lang === 'bn' ? 'আবেদন কোড' : 'Application'}
                    </label>
                    <select
                      value={docAppId}
                      onChange={(e) => setDocAppId(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-emerald-900/20 text-xs bg-white"
                    >
                      {applications.map((a) => (
                        <option key={a.applicationId} value={a.applicationId}>
                          {a.trackingCode}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-[#263B30]">
                      {lang === 'bn' ? 'নথির ধরন' : 'Document Type'}
                    </label>
                    <select
                      value={docType}
                      onChange={(e) => setDocType(e.target.value as CitizenDocumentMeta['docType'])}
                      className="w-full px-3 py-2 rounded-lg border border-emerald-900/20 text-xs bg-white"
                    >
                      <option value="nid_copy">
                        {lang === 'bn' ? 'এনআইডি কপি' : 'NID Copy'}
                      </option>
                      <option value="birth_cert">
                        {lang === 'bn' ? 'জন্ম নিবন্ধন সনদ' : 'Birth Certificate'}
                      </option>
                      <option value="income_cert">
                        {lang === 'bn' ? 'আয়ের সনদ' : 'Income Certificate'}
                      </option>
                      <option value="medical_cert">
                        {lang === 'bn' ? 'চিকিৎসা সনদ' : 'Medical Certificate'}
                      </option>
                      <option value="photo">
                        {lang === 'bn' ? 'আবেদনকারীর ছবি' : 'Applicant Photo'}
                      </option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-[#263B30]">
                      {lang === 'bn' ? 'ফাইল/সনদের নাম' : 'File Reference Name'}
                    </label>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        required
                        minLength={3}
                        maxLength={120}
                        placeholder="e.g., nid_front_back.pdf"
                        value={docFileName}
                        onChange={(e) => setDocFileName(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-emerald-900/20 text-xs bg-white"
                      />
                      <label
                        className="cursor-pointer p-2 rounded-lg bg-[#EAF5EE] text-[#16834A] hover:bg-emerald-100 shrink-0"
                        title={lang === 'bn' ? 'ফাইল বাছাই' : 'Choose file'}
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <input
                          type="file"
                          className="sr-only"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) setDocFileName(file.name.slice(0, 120));
                          }}
                        />
                      </label>
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-[#16834A] text-white text-xs font-semibold hover:bg-[#126B3C] disabled:opacity-60"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>{lang === 'bn' ? 'যুক্ত করুন' : 'Attach'}</span>
                  </button>
                </form>
              )}

              {documents.length > 0 && (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-emerald-900/10 text-xs text-[#263B30]/65">
                        <th className="py-2.5 pr-4 font-semibold">
                          {lang === 'bn' ? 'ফাইলের নাম' : 'File Name'}
                        </th>
                        <th className="py-2.5 pr-4 font-semibold">
                          {lang === 'bn' ? 'নথির ধরন' : 'Type'}
                        </th>
                        <th className="py-2.5 pr-4 font-semibold">
                          {lang === 'bn' ? 'তারিখ' : 'Date'}
                        </th>
                        <th className="py-2.5 font-semibold text-right">
                          {lang === 'bn' ? 'যাচাই অবস্থা' : 'Verification'}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-emerald-900/10">
                      {documents.map((docItem) => {
                        const docTypeLabel =
                          docItem.docType === 'nid_copy'
                            ? lang === 'bn'
                              ? 'এনআইডি কপি'
                              : 'NID Copy'
                            : docItem.docType === 'birth_cert'
                              ? lang === 'bn'
                                ? 'জন্ম নিবন্ধন'
                                : 'Birth Certificate'
                              : docItem.docType === 'income_cert'
                                ? lang === 'bn'
                                  ? 'আয়ের সনদ'
                                  : 'Income Certificate'
                                : docItem.docType === 'medical_cert'
                                  ? lang === 'bn'
                                    ? 'চিকিৎসা সনদ'
                                    : 'Medical Certificate'
                                  : lang === 'bn'
                                    ? 'ছবি'
                                    : 'Applicant Photo';
                        return (
                          <tr key={docItem.documentId}>
                            <td className="py-3 pr-4 font-medium text-[#263B30]">
                              {docItem.fileName}
                            </td>
                            <td className="py-3 pr-4 text-xs text-[#263B30]/75">
                              {docTypeLabel}
                            </td>
                            <td className="py-3 pr-4 font-mono text-xs text-[#263B30]/70 tabular-nums">
                              {docItem.uploadedDateLabel}
                            </td>
                            <td className="py-3 text-right">
                              <StatusLabel status={docItem.verifiedStatus} lang={lang} />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {section === 'complaints' && (
          <div className="bg-white border border-emerald-900/10 rounded-2xl p-6 sm:p-8 space-y-6">
            <div>
              <h1 className="text-xl font-bold text-[#263B30]">
                {lang === 'bn' ? 'অভিযোগ ও মতামত ব্যবস্থাপনা' : 'Citizen Complaints & Grievances'}
              </h1>
              <p className="text-xs text-[#263B30]/70 mt-1">
                {lang === 'bn'
                  ? 'সেবা সংক্রান্ত কোনো অভিযোগ সরাসরি সংশ্লিষ্ট কার্যালয় ও কেন্দ্রীয় অ্যাডমিনের নিকট প্রেরণ করুন।'
                  : 'Submit grievances directly to the relevant DSS office and central oversight team.'}
              </p>
            </div>

            <form onSubmit={handleSubmitComplaint} className="space-y-4 bg-[#F7FAF8] p-5 rounded-xl border border-emerald-900/10">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-[#263B30]">
                    {lang === 'bn' ? 'সংশ্লিষ্ট কার্যালয়' : 'Target DSS Office'}
                  </label>
                  <select
                    value={cmpOfficeId}
                    onChange={(e) => setCmpOfficeId(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-emerald-900/20 text-sm bg-white"
                  >
                    {activeOffices.map((o) => (
                      <option key={o.officeId} value={o.officeId}>
                        {lang === 'bn' ? o.nameBn : o.nameEn}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-[#263B30]">
                    {lang === 'bn' ? 'অভিযোগের বিষয়' : 'Subject'}
                  </label>
                  <input
                    type="text"
                    required
                    minLength={3}
                    maxLength={140}
                    value={cmpSubject}
                    onChange={(e) => setCmpSubject(e.target.value)}
                    placeholder={lang === 'bn' ? 'সংক্ষিপ্ত শিরোনাম' : 'Brief subject'}
                    className="w-full px-3 py-2 rounded-lg border border-emerald-900/20 text-sm bg-white"
                  />
                </div>
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-[#263B30]">
                  {lang === 'bn' ? 'বিস্তারিত বিবরণ' : 'Detailed Description'}
                </label>
                <textarea
                  rows={3}
                  required
                  minLength={10}
                  maxLength={1000}
                  value={cmpDescription}
                  onChange={(e) => setCmpDescription(e.target.value)}
                  placeholder={lang === 'bn' ? 'কমপক্ষে ১০ অক্ষরে বিস্তারিত লিখুন...' : 'Describe the issue (min 10 characters)...'}
                  className="w-full px-3 py-2 rounded-lg border border-emerald-900/20 text-sm bg-white"
                />
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-[#16834A] text-white text-xs font-semibold hover:bg-[#126B3C] disabled:opacity-60"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{lang === 'bn' ? 'অভিযোগ জমা দিন' : 'Submit Complaint'}</span>
                </button>
              </div>
            </form>

            {complaints.length === 0 ? (
              <EmptyState
                title={lang === 'bn' ? 'কোনো অভিযোগ দায়ের করা হয়নি' : 'No active complaints'}
                description={
                  lang === 'bn'
                    ? 'উপরের ফরম ব্যবহার করে দাখিলকৃত অভিযোগ এখানে প্রদর্শিত হবে।'
                    : 'Your submitted complaints and resolution progress will appear here.'
                }
              />
            ) : (
              <div className="space-y-3">
                {complaints.map((c) => {
                  const off = officesList.find((o) => o.officeId === c.officeId);
                  return (
                    <div
                      key={c.complaintId}
                      className="border border-emerald-900/10 rounded-xl p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <div className="text-xs text-[#263B30]/60 font-mono">
                          {c.createdDateLabel} · {off ? (lang === 'bn' ? off.nameBn : off.nameEn) : c.officeId}
                        </div>
                        <div className="text-sm font-bold text-[#263B30]">{c.subject}</div>
                        <p className="text-xs text-[#263B30]/75">{c.description}</p>
                      </div>
                      <StatusLabel status={c.status} lang={lang} />
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
