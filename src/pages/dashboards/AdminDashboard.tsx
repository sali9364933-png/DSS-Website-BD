import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  LayoutDashboard,
  FileText,
  FileStack,
  Users,
  Building2,
  Briefcase,
  Megaphone,
  FileBarChart,
  Settings,
  Database,
  CheckCircle2,
  Save,
  RotateCcw,
  Plus,
  Trash2,
  Edit3,
  KeyRound,
  Eye,
  EyeOff,
  ShieldCheck,
  Download,
  RefreshCw,
  Image as ImageIcon,
  UserPlus,
} from 'lucide-react';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { useApp } from '../../context/AppContext';
import {
  db,
  firebaseArchitectureReadiness,
  isFirestoreOfflineError,
} from '../../lib/firebase';
import { DEFAULT_SITE_CONTENT } from '../../data/defaultSiteContent';
import {
  BLUEPRINT_CONSTRAINTS,
  CitizenComplaint,
  CitizenDocumentMeta,
  DssOffice,
  DssService,
  PublicNotice,
  RoleAssignment,
  ServiceApplication,
  SiteContentDocument,
  SiteLocaleContent,
  SiteMediaConfig,
  UserAccount,
  UserRole,
} from '../../types/dss';
import {
  DashboardLayout,
  DashboardNavItem,
} from '../../components/layout/DashboardLayout';
import { parseJsonResponse, readApiErrorMessage } from '../../lib/http';
import { EmptyState, ErrorAlert, LoadingSkeletonRows, StatusLabel } from '../../components/ui/StateDisplay';
import { ApplicationFormDetailsView } from '../../components/ui/ApplicationFormDetailsView';
import { MediaManagerSection } from '../../components/admin/MediaManagerSection';

type CmsGroup = 'contact' | 'hero_about' | 'sections' | 'metrics' | 'emergency';
type CitizenTab = 'complaints' | 'documents' | 'inquiries' | 'roles';

interface ContactInquiry {
  inquiryId: string;
  name: string;
  email: string;
  message: string;
  createdAt: string;
}

function formatTsDate(raw: unknown): string {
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

function parseUpdatedAtMs(raw: unknown): number {
  if (
    raw &&
    typeof raw === 'object' &&
    'toMillis' in raw &&
    typeof (raw as { toMillis?: () => number }).toMillis === 'function'
  ) {
    return (raw as { toMillis: () => number }).toMillis();
  }
  if (
    raw &&
    typeof raw === 'object' &&
    'toDate' in raw &&
    typeof (raw as { toDate?: () => Date }).toDate === 'function'
  ) {
    return (raw as { toDate: () => Date }).toDate().getTime();
  }
  if (typeof raw === 'string') {
    const t = Date.parse(raw);
    return Number.isNaN(t) ? 0 : t;
  }
  return 0;
}

export function AdminDashboard() {
  const {
    lang,
    user,
    role,
    adminSession,
    adminAuthStatus,
    invalidateAdminSession,
    setupAdminCredentials,
    updateAdminCredentials,
    addAdminAccount,
    removeAdminAccount,
    getAdminAuthHeaders,
    t,
    siteContent,
    setSiteContentState,
    servicesList,
    setServicesListState,
    officesList,
    setOfficesListState,
    noticesList,
    setNoticesListState,
    statisticsList,
    refreshPublicCatalog,
  } = useApp();

  const [section, setSection] = useState('site_content');
  const [cmsGroup, setCmsGroup] = useState<CmsGroup>('contact');
  const [editLang, setEditLang] = useState<'bn' | 'en'>('bn');
  const [draft, setDraft] = useState<SiteContentDocument>(siteContent);
  const isCmsDirtyRef = useRef(false);

  const [saving, setSaving] = useState(false);
  const [opsLoading, setOpsLoading] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [seeding, setSeeding] = useState(false);
  const [seedDone, setSeedDone] = useState(false);

  // Admin Login Credentials & Multi-Admin state
  const [credMode, setCredMode] = useState<'add' | 'update'>(() =>
    adminAuthStatus?.setupRequired ? 'update' : 'add'
  );
  const [addAdminUsername, setAddAdminUsername] = useState('');
  const [addAdminPassword, setAddAdminPassword] = useState('');
  const [addAdminConfirmPassword, setAddAdminConfirmPassword] = useState('');
  const [showAddPasswords, setShowAddPasswords] = useState(false);
  const [confirmRemoveUsername, setConfirmRemoveUsername] = useState<string | null>(null);
  const [credCurrentPassword, setCredCurrentPassword] = useState('');
  const [credNewUsername, setCredNewUsername] = useState('');
  const [credNewPassword, setCredNewPassword] = useState('');
  const [credConfirmPassword, setCredConfirmPassword] = useState('');
  const [showCredPasswords, setShowCredPasswords] = useState(false);

  // Quick editor states for Services, Offices, Notices
  const [editingService, setEditingService] = useState<DssService | null>(null);
  const [editingOffice, setEditingOffice] = useState<DssOffice | null>(null);
  const [editingNotice, setEditingNotice] = useState<PublicNotice | null>(null);

  // Operational data states
  const [applications, setApplications] = useState<ServiceApplication[]>([]);
  const [appStatusFilter, setAppStatusFilter] = useState<'all' | ServiceApplication['status']>('all');
  const [appSearch, setAppSearch] = useState('');
  const [appRemarksDraft, setAppRemarksDraft] = useState<Record<string, string>>({});
  const [expandedAppId, setExpandedAppId] = useState<string | null>(null);

  const [citizenTab, setCitizenTab] = useState<CitizenTab>('complaints');
  const [complaints, setComplaints] = useState<CitizenComplaint[]>([]);
  const [documents, setDocuments] = useState<CitizenDocumentMeta[]>([]);
  const [inquiries, setInquiries] = useState<ContactInquiry[]>([]);
  const [usersList, setUsersList] = useState<UserAccount[]>([]);
  const [rolesMap, setRolesMap] = useState<Record<string, RoleAssignment>>({});
  const [roleUidInput, setRoleUidInput] = useState('');
  const [roleSelectInput, setRoleSelectInput] = useState<UserRole>('office_staff');
  const [roleOfficeInput, setRoleOfficeInput] = useState(
    officesList.find((o) => o.level !== 'headquarters')?.officeId ||
      officesList[0]?.officeId ||
      'off-dhaka-metro'
  );
  const [confirmRbacAction, setConfirmRbacAction] = useState<{
    uid: string;
    action: 'demote' | 'delete';
  } | null>(null);

  useEffect(() => {
    if (!isCmsDirtyRef.current) {
      setDraft(siteContent);
    }
  }, [siteContent]);

  useEffect(() => {
    setSeedDone(false);
  }, [servicesList, officesList, noticesList]);

  useEffect(() => {
    if (
      officesList.length > 0 &&
      !officesList.some((o) => o.officeId === roleOfficeInput)
    ) {
      setRoleOfficeInput(
        officesList.find((o) => o.level !== 'headquarters')?.officeId ||
          officesList[0].officeId
      );
    }
  }, [officesList, roleOfficeInput]);

  const credUsernameInitializedRef = useRef(false);
  useEffect(() => {
    const initialUsername = adminSession?.username || adminAuthStatus?.username;
    if (!credUsernameInitializedRef.current && initialUsername) {
      setCredNewUsername(initialUsername);
      credUsernameInitializedRef.current = true;
    }
    if (adminAuthStatus?.setupRequired) {
      setCredMode('update');
    }
  }, [adminAuthStatus?.username, adminAuthStatus?.setupRequired, adminSession?.username]);

  const loadOperationalData = useCallback(async () => {
    if (!user && !adminSession) return;
    setOpsLoading(true);
    try {
      const headers = await getAdminAuthHeaders();
      const [appResp, cmpResp, docResp, contactResp] = await Promise.all([
        fetch('/api/applications', { headers, credentials: 'same-origin' }).catch(() => null),
        fetch('/api/complaints', { headers, credentials: 'same-origin' }).catch(() => null),
        fetch('/api/documents', { headers, credentials: 'same-origin' }).catch(() => null),
        fetch('/api/contact', { headers, credentials: 'same-origin' }).catch(() => null),
      ]);

      if (
        adminSession &&
        (appResp?.status === 401 ||
          cmpResp?.status === 401 ||
          docResp?.status === 401 ||
          contactResp?.status === 401)
      ) {
        invalidateAdminSession(
          lang === 'bn'
            ? 'অ্যাডমিন সেশনের মেয়াদ শেষ হয়েছে। অনুগ্রহ করে পুনরায় লগইন করুন।'
            : 'Admin session expired. Please sign in again.'
        );
        return;
      }

      type ServerAppRow = ServiceApplication & { updatedAt?: string; createdAt?: string };
      type ServerCmpRow = CitizenComplaint & { updatedAt?: string; createdAt?: string };
      type ServerDocRow = CitizenDocumentMeta & { updatedAt?: string; createdAt?: string };

      let serverApps: ServerAppRow[] = [];
      let serverCmps: ServerCmpRow[] = [];
      let serverDocs: ServerDocRow[] = [];

      if (appResp?.ok) {
        const d = await parseJsonResponse<{ applications?: ServerAppRow[] }>(appResp);
        serverApps = Array.isArray(d?.applications) ? d.applications : [];
      }
      if (cmpResp?.ok) {
        const d = await parseJsonResponse<{ complaints?: ServerCmpRow[] }>(cmpResp);
        serverCmps = Array.isArray(d?.complaints) ? d.complaints : [];
      }
      if (docResp?.ok) {
        const d = await parseJsonResponse<{ documents?: ServerDocRow[] }>(docResp);
        serverDocs = Array.isArray(d?.documents) ? d.documents : [];
      }
      if (contactResp?.ok) {
        const d = await parseJsonResponse<{ contacts?: ContactInquiry[] }>(contactResp);
        setInquiries(Array.isArray(d?.contacts) ? d.contacts : []);
      }

      let fsApps: (ServiceApplication & { updatedAtMs: number })[] = [];
      let fsCmps: (CitizenComplaint & { updatedAtMs: number })[] = [];
      let fsDocs: (CitizenDocumentMeta & { updatedAtMs: number })[] = [];

      if (user && role === 'central_admin') {
        const [aSnap, cSnap, dSnap, uSnap, rSnap] = await Promise.all([
          getDocs(query(collection(db, 'applications'), limit(100))).catch(() => null),
          getDocs(query(collection(db, 'complaints'), limit(100))).catch(() => null),
          getDocs(query(collection(db, 'documents'), limit(100))).catch(() => null),
          getDocs(query(collection(db, 'users'), limit(100))).catch(() => null),
          getDocs(query(collection(db, 'roles'), limit(100))).catch(() => null),
        ]);

        if (aSnap) {
          fsApps = aSnap.docs.map((x) => {
            const data = x.data();
            return {
              applicationId: data.applicationId,
              trackingCode: data.trackingCode,
              applicantUid: data.applicantUid,
              serviceId: data.serviceId,
              officeId: data.officeId,
              applicantName: data.applicantName,
              division: data.division,
              district: data.district,
              status: data.status,
              remarks: data.remarks || '',
              submittedDateLabel: formatTsDate(data.createdAt),
              ...(data.formDetails ? { formDetails: data.formDetails } : {}),
              updatedAtMs: parseUpdatedAtMs(data.updatedAt || data.createdAt),
            };
          });
        }
        if (cSnap) {
          fsCmps = cSnap.docs.map((x) => {
            const data = x.data();
            return {
              complaintId: data.complaintId,
              citizenUid: data.citizenUid,
              officeId: data.officeId,
              subject: data.subject,
              description: data.description,
              status: data.status,
              createdDateLabel: formatTsDate(data.createdAt),
              updatedAtMs: parseUpdatedAtMs(data.updatedAt || data.createdAt),
            };
          });
        }
        if (dSnap) {
          fsDocs = dSnap.docs.map((x) => {
            const data = x.data();
            return {
              documentId: data.documentId,
              ownerUid: data.ownerUid,
              applicationId: data.applicationId,
              docType: data.docType,
              fileName: data.fileName,
              verifiedStatus: data.verifiedStatus,
              uploadedDateLabel: formatTsDate(data.createdAt),
              updatedAtMs: parseUpdatedAtMs(data.updatedAt || data.createdAt),
            };
          });
        }
        if (uSnap) {
          const baseUsers: UserAccount[] = uSnap.docs.map((x) => {
            const data = x.data();
            return {
              uid: data.uid,
              displayName: data.displayName,
              preferredLang: data.preferredLang || 'bn',
              division: data.division,
              district: data.district,
            };
          });
          const withEmails = await Promise.all(
            baseUsers.map(async (u, idx) => {
              if (idx >= 30 || !u.uid) return u;
              try {
                const privSnap = await getDoc(
                  doc(db, 'users', u.uid, 'private', 'details')
                );
                if (privSnap.exists()) {
                  const privData = privSnap.data();
                  if (typeof privData.email === 'string') {
                    return { ...u, email: privData.email };
                  }
                }
              } catch {
                // Private email lookup optional
              }
              return u;
            })
          );
          setUsersList(withEmails);
        }
        if (rSnap) {
          const map: Record<string, RoleAssignment> = {};
          rSnap.docs.forEach((x) => {
            const data = x.data();
            map[data.uid] = {
              uid: data.uid,
              role: data.role,
              officeId: data.officeId,
              assignedBy: data.assignedBy,
            };
          });
          setRolesMap(map);
        }
      }

      const appMap = new Map<string, ServiceApplication & { updatedAtMs: number }>();
      fsApps.forEach((a) => appMap.set(a.applicationId, a));
      serverApps.forEach((a) => {
        const srvMs = parseUpdatedAtMs(a.updatedAt || a.createdAt);
        const existing = appMap.get(a.applicationId);
        if (!existing || srvMs >= existing.updatedAtMs) {
          appMap.set(a.applicationId, {
            ...a,
            formDetails: a.formDetails || existing?.formDetails,
            updatedAtMs: srvMs,
          });
        } else if (a.formDetails && !existing.formDetails) {
          appMap.set(a.applicationId, {
            ...existing,
            formDetails: a.formDetails,
          });
        }
      });
      const mergedApps: ServiceApplication[] = Array.from(appMap.values()).map(
        ({ updatedAtMs: _ignore, ...rest }) => rest
      );
      setApplications(mergedApps);
      const remarksInit: Record<string, string> = {};
      mergedApps.forEach((a) => {
        remarksInit[a.applicationId] = a.remarks || '';
      });
      setAppRemarksDraft(remarksInit);

      const cmpMap = new Map<string, CitizenComplaint & { updatedAtMs: number }>();
      fsCmps.forEach((c) => cmpMap.set(c.complaintId, c));
      serverCmps.forEach((c) => {
        const srvMs = parseUpdatedAtMs(c.updatedAt || c.createdAt);
        const existing = cmpMap.get(c.complaintId);
        if (!existing || srvMs >= existing.updatedAtMs) {
          cmpMap.set(c.complaintId, { ...c, updatedAtMs: srvMs });
        }
      });
      setComplaints(
        Array.from(cmpMap.values()).map(({ updatedAtMs: _ignore, ...rest }) => rest)
      );

      const docMap = new Map<string, CitizenDocumentMeta & { updatedAtMs: number }>();
      fsDocs.forEach((d) => docMap.set(d.documentId, d));
      serverDocs.forEach((d) => {
        const srvMs = parseUpdatedAtMs(d.updatedAt || d.createdAt);
        const existing = docMap.get(d.documentId);
        if (!existing || srvMs >= existing.updatedAtMs) {
          docMap.set(d.documentId, { ...d, updatedAtMs: srvMs });
        }
      });
      setDocuments(
        Array.from(docMap.values()).map(({ updatedAtMs: _ignore, ...rest }) => rest)
      );
    } finally {
      setOpsLoading(false);
    }
  }, [user, role, lang, adminSession, getAdminAuthHeaders, invalidateAdminSession]);

  useEffect(() => {
    loadOperationalData();
  }, [loadOperationalData]);

  const navItems: DashboardNavItem[] = [
    {
      id: 'site_content',
      label: lang === 'bn' ? 'সাইট কনটেন্ট ও টেক্সট কন্ট্রোল' : 'Site Content & Text Control',
      Icon: FileText,
    },
    {
      id: 'media',
      label: lang === 'bn' ? 'ছবি ও মিডিয়া ম্যানেজার' : 'Images & Media Manager',
      Icon: ImageIcon,
    },
    {
      id: 'credentials',
      label: lang === 'bn' ? 'অ্যাডমিন অ্যাকাউন্ট ও পাসওয়ার্ড' : 'Admin Accounts & Passwords',
      Icon: KeyRound,
    },
    {
      id: 'overview',
      label: lang === 'bn' ? 'সার্বিক পরিসংখ্যান' : 'Overview Statistics',
      Icon: LayoutDashboard,
    },
    {
      id: 'services',
      label: lang === 'bn' ? 'সেবা ব্যবস্থাপনা' : 'Service Management',
      Icon: Briefcase,
    },
    {
      id: 'offices',
      label: lang === 'bn' ? 'কার্যালয় ও যোগাযোগ' : 'Office Directory',
      Icon: Building2,
    },
    {
      id: 'notices',
      label: lang === 'bn' ? 'নোটিশ ব্যবস্থাপনা' : 'Notice Management',
      Icon: Megaphone,
    },
    {
      id: 'applications',
      label: lang === 'bn' ? 'আবেদন ব্যবস্থাপনা' : 'Application Management',
      Icon: FileStack,
    },
    {
      id: 'citizens',
      label: lang === 'bn' ? 'নাগরিক ব্যবস্থাপনা' : 'Citizen Management',
      Icon: Users,
    },
    {
      id: 'reports',
      label: lang === 'bn' ? 'প্রতিবেদন' : 'Reports',
      Icon: FileBarChart,
    },
    {
      id: 'settings',
      label: lang === 'bn' ? 'সিস্টেম সেটিংস' : 'System Settings',
      Icon: Settings,
    },
  ];

  const updateLocaleField = <K extends keyof SiteLocaleContent>(
    locale: 'bn' | 'en',
    key: K,
    value: SiteLocaleContent[K]
  ) => {
    isCmsDirtyRef.current = true;
    setDraft((prev) => ({
      ...prev,
      [locale]: {
        ...prev[locale],
        [key]: value,
      },
    }));
  };

  const handleSaveCredentials = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSaveSuccess(null);

    const trimmedUser = credNewUsername.trim();
    if (trimmedUser.length < 3) {
      setErrorMsg(
        lang === 'bn'
          ? 'ইউজারনেম কমপক্ষে ৩ অক্ষরের হতে হবে।'
          : 'Username must be at least 3 characters.'
      );
      return;
    }
    if (credNewPassword.length < 6) {
      setErrorMsg(
        lang === 'bn'
          ? 'নতুন পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।'
          : 'New password must be at least 6 characters.'
      );
      return;
    }
    if (credNewPassword !== credConfirmPassword) {
      setErrorMsg(
        lang === 'bn'
          ? 'নতুন পাসওয়ার্ড এবং নিশ্চিতকরণ পাসওয়ার্ড মিলছে না।'
          : 'New password and confirmation do not match.'
      );
      return;
    }

    setSaving(true);
    try {
      const credRes = adminAuthStatus?.setupRequired
        ? await setupAdminCredentials(trimmedUser, credNewPassword)
        : await updateAdminCredentials({
            currentPassword: credCurrentPassword || undefined,
            newUsername: trimmedUser,
            newPassword: credNewPassword,
          });
      setCredCurrentPassword('');
      setCredNewPassword('');
      setCredConfirmPassword('');
      const isServerlessWithoutEnv =
        Boolean(credRes?.serverless || adminAuthStatus?.serverless) &&
        !adminAuthStatus?.envConfigured;
      setSaveSuccess(
        isServerlessWithoutEnv
          ? lang === 'bn'
            ? 'অ্যাডমিন ইউজারনেম ও পাসওয়ার্ড বর্তমান সার্ভার সেশনের জন্য সংরক্ষিত হয়েছে। Vercel-এ স্থায়ীভাবে সেভ রাখতে Environment Variables-এ ADMIN_USERNAME ও ADMIN_PASSWORD যোগ করুন।'
            : 'Admin credentials saved for the active server session. To make them permanent across Vercel restarts, set ADMIN_USERNAME and ADMIN_PASSWORD in Vercel Environment Variables.'
          : lang === 'bn'
            ? 'অ্যাডমিন ইউজারনেম ও পাসওয়ার্ড সফলভাবে সংরক্ষিত হয়েছে।'
            : 'Admin username and password have been updated successfully.'
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Failed to update credentials'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleAddAdminAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSaveSuccess(null);

    const trimmedUser = addAdminUsername.trim();
    if (trimmedUser.length < 3) {
      setErrorMsg(
        lang === 'bn'
          ? 'নতুন অ্যাডমিন ইউজারনেম কমপক্ষে ৩ অক্ষরের হতে হবে।'
          : 'New admin username must be at least 3 characters.'
      );
      return;
    }
    if (addAdminPassword.length < 6) {
      setErrorMsg(
        lang === 'bn'
          ? 'পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।'
          : 'Password must be at least 6 characters.'
      );
      return;
    }
    if (addAdminPassword !== addAdminConfirmPassword) {
      setErrorMsg(
        lang === 'bn'
          ? 'পাসওয়ার্ড এবং নিশ্চিতকরণ পাসওয়ার্ড মিলছে না।'
          : 'Password and confirmation do not match.'
      );
      return;
    }

    setSaving(true);
    try {
      const res = await addAdminAccount(trimmedUser, addAdminPassword);
      setAddAdminUsername('');
      setAddAdminPassword('');
      setAddAdminConfirmPassword('');
      const isServerlessWithoutEnv =
        Boolean(res.serverless || adminAuthStatus?.serverless) &&
        !adminAuthStatus?.envConfigured;
      setSaveSuccess(
        isServerlessWithoutEnv
          ? lang === 'bn'
            ? `নতুন অ্যাডমিন "${res.username}" বর্তমান সার্ভার সেশনে যুক্ত হয়েছে। Vercel-এ স্থায়ী অ্যাক্সেস দিতে নিচের Google RBAC অপশন ব্যবহার করুন।`
            : `Admin "${res.username}" added for active server sessions. For permanent access on Vercel, also grant Google Admin RBAC below.`
          : lang === 'bn'
            ? `নতুন অ্যাডমিন "${res.username}" সফলভাবে যুক্ত করা হয়েছে। এখন এই ইউজারনেম ও পাসওয়ার্ড দিয়ে লগইন করা যাবে।`
            : `New admin "${res.username}" added successfully. They can now sign in with this username and password.`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Failed to add admin account'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleRemoveAdminAccount = async (targetUsername: string) => {
    setErrorMsg(null);
    setSaveSuccess(null);
    setSaving(true);
    try {
      await removeAdminAccount(targetUsername);
      setConfirmRemoveUsername(null);
      setSaveSuccess(
        lang === 'bn'
          ? `অ্যাডমিন "${targetUsername}" মুছে ফেলা হয়েছে।`
          : `Admin "${targetUsername}" removed.`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Failed to remove admin account'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleSaveSiteContent = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!user && !adminSession) return;
    setErrorMsg(null);
    setSaveSuccess(null);

    if (
      draft.contact.phone.trim().length < 3 ||
      draft.contact.email.trim().length < 5 ||
      draft.contact.addressBn.trim().length < 2 ||
      draft.contact.addressEn.trim().length < 2
    ) {
      setErrorMsg(
        lang === 'bn'
          ? 'ফোন নম্বর, ইমেইল এবং ঠিকানা সঠিকভাবে পূরণ করুন।'
          : 'Please provide valid phone, email, and address fields.'
      );
      return;
    }

    setSaving(true);
    try {
      const cleanContact = {
        phone: draft.contact.phone.trim().slice(0, 40),
        email: draft.contact.email.trim().slice(0, 150),
        addressBn: draft.contact.addressBn.trim().slice(0, 240),
        addressEn: draft.contact.addressEn.trim().slice(0, 240),
        officeHoursBn: draft.contact.officeHoursBn.trim().slice(0, 140),
        officeHoursEn: draft.contact.officeHoursEn.trim().slice(0, 140),
      };

      const actorLabel = user?.uid || adminSession?.username || 'admin';
      const authHeaders = await getAdminAuthHeaders();
      const resp = await fetch('/api/cms/site-content', {
        method: 'PUT',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          ...authHeaders,
        },
        body: JSON.stringify({
          docId: 'main',
          contact: cleanContact,
          bn: draft.bn,
          en: draft.en,
          media: draft.media,
        }),
      });
      if (!resp.ok) {
        if (resp.status === 401 && adminSession) {
          invalidateAdminSession(
            lang === 'bn'
              ? 'অ্যাডমিন সেশনের মেয়াদ শেষ হয়েছে। অনুগ্রহ করে পুনরায় লগইন করুন।'
              : 'Admin session expired. Please sign in again.'
          );
        }
        if (!(resp.status === 404 && user && role === 'central_admin')) {
          throw new Error(await readApiErrorMessage(resp, 'Failed to save site content'));
        }
      }

      isCmsDirtyRef.current = false;
      setSiteContentState({
        docId: 'main',
        contact: cleanContact,
        bn: draft.bn,
        en: draft.en,
        media: draft.media,
        updatedBy: actorLabel,
        updatedAt: new Date().toISOString(),
      });

      if (user && role === 'central_admin') {
        try {
          const firestorePayload = {
            docId: 'main',
            contact: cleanContact,
            bn: draft.bn,
            en: draft.en,
            media: draft.media,
            updatedBy: user.uid,
            updatedAt: serverTimestamp(),
          };
          await setDoc(doc(db, 'siteContent', 'main'), firestorePayload);

          const logId = `log-cms-${Date.now()}`;
          await setDoc(doc(db, 'auditLogs', logId), {
            logId,
            actorUid: user.uid,
            action: 'UPDATE_SITE_CONTENT',
            targetCollection: 'siteContent',
            targetId: 'main',
            createdAt: serverTimestamp(),
          });
        } catch (fsErr) {
          if (!isFirestoreOfflineError(fsErr)) throw fsErr;
        }
      }

      setSaveSuccess(
        lang === 'bn'
          ? 'সব পরিবর্তন সফলভাবে সেভ হয়েছে এবং লাইভ ওয়েবসাইটে আপডেট হয়েছে।'
          : 'All site content changes have been saved and published live.'
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateAndSaveMedia = async (
    nextMedia: SiteMediaConfig,
    customSuccess?: string
  ) => {
    if (!user && !adminSession) return;
    setErrorMsg(null);
    if (customSuccess) {
      setSaveSuccess(null);
    }
    setDraft((prev) => ({ ...prev, media: nextMedia }));
    setSaving(true);
    try {
      const actorLabel = user?.uid || adminSession?.username || 'admin';
      const authHeaders = await getAdminAuthHeaders();
      const resp = await fetch('/api/cms/site-content', {
        method: 'PUT',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          ...authHeaders,
        },
        body: JSON.stringify({
          docId: 'main',
          contact: draft.contact,
          bn: draft.bn,
          en: draft.en,
          media: nextMedia,
        }),
      });
      if (!resp.ok) {
        if (resp.status === 401 && adminSession) {
          invalidateAdminSession(
            lang === 'bn'
              ? 'অ্যাডমিন সেশনের মেয়াদ শেষ হয়েছে। অনুগ্রহ করে পুনরায় লগইন করুন।'
              : 'Admin session expired. Please sign in again.'
          );
        }
        if (!(resp.status === 404 && user && role === 'central_admin')) {
          throw new Error(
            await readApiErrorMessage(resp, 'Failed to save media configuration')
          );
        }
      }

      isCmsDirtyRef.current = false;
      setSiteContentState({
        docId: 'main',
        contact: draft.contact,
        bn: draft.bn,
        en: draft.en,
        media: nextMedia,
        updatedBy: actorLabel,
        updatedAt: new Date().toISOString(),
      });

      if (user && role === 'central_admin') {
        try {
          await setDoc(doc(db, 'siteContent', 'main'), {
            docId: 'main',
            contact: draft.contact,
            bn: draft.bn,
            en: draft.en,
            media: nextMedia,
            updatedBy: user.uid,
            updatedAt: serverTimestamp(),
          });
        } catch (fsErr) {
          if (!isFirestoreOfflineError(fsErr)) throw fsErr;
        }
      }

      if (customSuccess) {
        setSaveSuccess(customSuccess);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save images');
    } finally {
      setSaving(false);
    }
  };

  const syncServerCatalog = async (next: {
    services?: DssService[];
    offices?: DssOffice[];
    notices?: PublicNotice[];
  }) => {
    const authHeaders = await getAdminAuthHeaders();
    const resp = await fetch('/api/cms/catalog', {
      method: 'PUT',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        ...authHeaders,
      },
      body: JSON.stringify(next),
    });
    if (!resp.ok) {
      if (resp.status === 401 && adminSession) {
        invalidateAdminSession(
          lang === 'bn'
            ? 'অ্যাডমিন সেশনের মেয়াদ শেষ হয়েছে। অনুগ্রহ করে পুনরায় লগইন করুন।'
            : 'Admin session expired. Please sign in again.'
        );
      }
      if (!(resp.status === 404 && user && role === 'central_admin')) {
        throw new Error(await readApiErrorMessage(resp, 'Failed to sync catalog'));
      }
    }
  };

  const handleSeedDemoCatalog = async () => {
    if (!user && !adminSession) return;
    setSeeding(true);
    setErrorMsg(null);
    try {
      const authHeaders = await getAdminAuthHeaders();
      const seedResp = await fetch('/api/cms/seed', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          ...authHeaders,
        },
        body: JSON.stringify({
          services: servicesList,
          offices: officesList,
          notices: noticesList,
        }),
      });
      if (!seedResp.ok) {
        if (seedResp.status === 401 && adminSession) {
          invalidateAdminSession(
            lang === 'bn'
              ? 'অ্যাডমিন সেশনের মেয়াদ শেষ হয়েছে। অনুগ্রহ করে পুনরায় লগইন করুন।'
              : 'Admin session expired. Please sign in again.'
          );
        }
        if (!(seedResp.status === 404 && user && role === 'central_admin')) {
          throw new Error(
            await readApiErrorMessage(seedResp, 'Failed to seed catalog on server')
          );
        }
      }

      if (user && role === 'central_admin') {
        try {
          const batch = writeBatch(db);
          servicesList.forEach((s) => {
            batch.set(doc(db, 'services', s.serviceId), {
              serviceId: s.serviceId,
              titleBn: s.titleBn,
              titleEn: s.titleEn,
              category: s.category,
              summaryBn: s.summaryBn,
              summaryEn: s.summaryEn,
              eligibilityBn: s.eligibilityBn || '',
              eligibilityEn: s.eligibilityEn || '',
              isOnlineEnabled: s.isOnlineEnabled,
            });
          });
          officesList.forEach((o) => {
            batch.set(doc(db, 'offices', o.officeId), {
              officeId: o.officeId,
              nameBn: o.nameBn,
              nameEn: o.nameEn,
              level: o.level,
              division: o.division,
              district: o.district,
              demoPhone: o.demoPhone,
              demoEmail: o.demoEmail,
              isActive: o.isActive,
            });
          });
          noticesList.forEach((n) => {
            batch.set(doc(db, 'notices', n.noticeId), {
              noticeId: n.noticeId,
              titleBn: n.titleBn,
              titleEn: n.titleEn,
              summaryBn: n.summaryBn || '',
              summaryEn: n.summaryEn || '',
              category: n.category,
              priority: n.priority,
              published: n.published,
              publishedDate: n.publishedDate,
              authorUid: user.uid,
            });
          });
          batch.set(doc(db, 'settings', 'public'), {
            settingId: 'public',
            isPublic: true,
            maintenanceMode: false,
            defaultLang: 'bn',
            updatedAt: serverTimestamp(),
          });
          await batch.commit();
        } catch (fsErr) {
          if (!isFirestoreOfflineError(fsErr)) throw fsErr;
        }
      }
      await refreshPublicCatalog();
      setSeedDone(true);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to seed catalog');
    } finally {
      setSeeding(false);
    }
  };

  const handleSaveService = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingService || (!user && !adminSession)) return;
    const id = editingService.serviceId.trim() || `srv-${Date.now()}`;
    if (!BLUEPRINT_CONSTRAINTS.idPattern.test(id)) {
      setErrorMsg(lang === 'bn' ? 'অবৈধ সেবা আইডি।' : 'Invalid service ID.');
      return;
    }
    if (
      editingService.titleBn.trim().length < 2 ||
      editingService.titleEn.trim().length < 2 ||
      editingService.summaryBn.trim().length < 4 ||
      editingService.summaryEn.trim().length < 4
    ) {
      setErrorMsg(
        lang === 'bn'
          ? 'সেবার শিরোনাম (কমপক্ষে ২ অক্ষর) ও সারসংক্ষেপ (কমপক্ষে ৪ অক্ষর) পূরণ করুন।'
          : 'Service titles (min 2 chars) and summaries (min 4 chars) are required.'
      );
      return;
    }
    setSaving(true);
    setErrorMsg(null);
    try {
      const cleanService: DssService = {
        serviceId: id,
        titleBn: editingService.titleBn.trim().slice(0, 140),
        titleEn: editingService.titleEn.trim().slice(0, 140),
        category: editingService.category,
        summaryBn: editingService.summaryBn.trim().slice(0, 400),
        summaryEn: editingService.summaryEn.trim().slice(0, 400),
        eligibilityBn: editingService.eligibilityBn.trim().slice(0, 400),
        eligibilityEn: editingService.eligibilityEn.trim().slice(0, 400),
        isOnlineEnabled: editingService.isOnlineEnabled,
      };
      const exists = servicesList.some((s) => s.serviceId === id);
      const nextServices = exists
        ? servicesList.map((s) => (s.serviceId === id ? cleanService : s))
        : [...servicesList, cleanService];
      await syncServerCatalog({ services: nextServices });
      setServicesListState(nextServices);

      if (user && role === 'central_admin') {
        try {
          await setDoc(doc(db, 'services', id), cleanService);
        } catch (fsErr) {
          if (!isFirestoreOfflineError(fsErr)) throw fsErr;
        }
      }
      await refreshPublicCatalog();
      setEditingService(null);
      setSaveSuccess(lang === 'bn' ? 'সেবা সংরক্ষিত হয়েছে।' : 'Service saved.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save service');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteService = async (serviceId: string) => {
    if (!user && !adminSession) return;
    setErrorMsg(null);
    try {
      const nextServices = servicesList.filter((s) => s.serviceId !== serviceId);
      await syncServerCatalog({ services: nextServices });
      setServicesListState(nextServices);
      if (user && role === 'central_admin') {
        try {
          await deleteDoc(doc(db, 'services', serviceId));
        } catch (fsErr) {
          if (!isFirestoreOfflineError(fsErr)) throw fsErr;
        }
      }
      await refreshPublicCatalog();
      setSaveSuccess(lang === 'bn' ? 'সেবা মুছে ফেলা হয়েছে।' : 'Service removed.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Delete failed');
    }
  };

  const handleSaveOffice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingOffice || (!user && !adminSession)) return;
    const id = editingOffice.officeId.trim() || `off-${Date.now()}`;
    if (!BLUEPRINT_CONSTRAINTS.idPattern.test(id)) {
      setErrorMsg(lang === 'bn' ? 'অবৈধ কার্যালয় আইডি।' : 'Invalid office ID.');
      return;
    }
    if (
      editingOffice.nameBn.trim().length < 2 ||
      editingOffice.nameEn.trim().length < 2 ||
      editingOffice.division.trim().length < 2 ||
      editingOffice.district.trim().length < 2 ||
      editingOffice.demoPhone.trim().length < 5 ||
      editingOffice.demoEmail.trim().length < 5
    ) {
      setErrorMsg(
        lang === 'bn'
          ? 'কার্যালয়ের নাম, বিভাগ ও জেলা (নূন্যতম ২ অক্ষর), ফোন এবং ইমেইল (নূন্যতম ৫ অক্ষর) পূরণ করুন।'
          : 'Please provide office names, division & district (min 2 chars), phone, and email (min 5 chars).'
      );
      return;
    }
    setSaving(true);
    setErrorMsg(null);
    try {
      const cleanOffice: DssOffice = {
        officeId: id,
        nameBn: editingOffice.nameBn.trim().slice(0, 140),
        nameEn: editingOffice.nameEn.trim().slice(0, 140),
        level: editingOffice.level,
        division: editingOffice.division.trim().slice(0, 60),
        district: editingOffice.district.trim().slice(0, 60),
        demoPhone: editingOffice.demoPhone.trim().slice(0, 32),
        demoEmail: editingOffice.demoEmail.trim().slice(0, 120),
        isActive: editingOffice.isActive,
      };
      const exists = officesList.some((o) => o.officeId === id);
      const nextOffices = exists
        ? officesList.map((o) => (o.officeId === id ? cleanOffice : o))
        : [...officesList, cleanOffice];
      await syncServerCatalog({ offices: nextOffices });
      setOfficesListState(nextOffices);

      if (user && role === 'central_admin') {
        try {
          await setDoc(doc(db, 'offices', id), cleanOffice);
        } catch (fsErr) {
          if (!isFirestoreOfflineError(fsErr)) throw fsErr;
        }
      }
      await refreshPublicCatalog();
      setEditingOffice(null);
      setSaveSuccess(lang === 'bn' ? 'কার্যালয় তথ্য সংরক্ষিত হয়েছে।' : 'Office saved.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save office');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteOffice = async (officeId: string) => {
    if (!user && !adminSession) return;
    setErrorMsg(null);
    try {
      const nextOffices = officesList.filter((o) => o.officeId !== officeId);
      await syncServerCatalog({ offices: nextOffices });
      setOfficesListState(nextOffices);
      if (user && role === 'central_admin') {
        try {
          await deleteDoc(doc(db, 'offices', officeId));
        } catch (fsErr) {
          if (!isFirestoreOfflineError(fsErr)) throw fsErr;
        }
      }
      await refreshPublicCatalog();
      setSaveSuccess(lang === 'bn' ? 'কার্যালয় মুছে ফেলা হয়েছে।' : 'Office deleted.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Delete failed');
    }
  };

  const handleSaveNotice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingNotice || (!user && !adminSession)) return;
    const id = editingNotice.noticeId.trim() || `not-${Date.now()}`;
    if (!BLUEPRINT_CONSTRAINTS.idPattern.test(id)) {
      setErrorMsg(lang === 'bn' ? 'অবৈধ নোটিশ আইডি।' : 'Invalid notice ID.');
      return;
    }
    if (
      editingNotice.titleBn.trim().length < 3 ||
      editingNotice.titleEn.trim().length < 3 ||
      editingNotice.publishedDate.trim().length < 8
    ) {
      setErrorMsg(
        lang === 'bn'
          ? 'নোটিশের বাংলা ও ইংরেজি শিরোনাম (কমপক্ষে ৩ অক্ষর) এবং প্রকাশের তারিখ (কমপক্ষে ৮ অক্ষর) লিখুন।'
          : 'Notice Bengali & English titles (min 3 chars) and published date (min 8 chars) are required.'
      );
      return;
    }
    setSaving(true);
    setErrorMsg(null);
    try {
      const safeAuthor =
        user?.uid ||
        (adminSession?.username &&
        BLUEPRINT_CONSTRAINTS.idPattern.test(adminSession.username)
          ? adminSession.username
          : 'admin');
      const cleanNotice: PublicNotice = {
        noticeId: id,
        titleBn: editingNotice.titleBn.trim().slice(0, 180),
        titleEn: editingNotice.titleEn.trim().slice(0, 180),
        summaryBn: editingNotice.summaryBn.trim().slice(0, 600),
        summaryEn: editingNotice.summaryEn.trim().slice(0, 600),
        category: editingNotice.category,
        priority: editingNotice.priority,
        published: editingNotice.published,
        publishedDate: editingNotice.publishedDate.trim().slice(0, 32),
        authorUid: safeAuthor,
      };
      const exists = noticesList.some((n) => n.noticeId === id);
      const nextNotices = exists
        ? noticesList.map((n) => (n.noticeId === id ? cleanNotice : n))
        : [...noticesList, cleanNotice];
      await syncServerCatalog({ notices: nextNotices });
      setNoticesListState(nextNotices);

      if (user && role === 'central_admin') {
        try {
          await setDoc(doc(db, 'notices', id), cleanNotice);
        } catch (fsErr) {
          if (!isFirestoreOfflineError(fsErr)) throw fsErr;
        }
      }
      await refreshPublicCatalog();
      setEditingNotice(null);
      setSaveSuccess(lang === 'bn' ? 'নোটিশ প্রকাশিত হয়েছে।' : 'Notice saved.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save notice');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteNotice = async (noticeId: string) => {
    if (!user && !adminSession) return;
    setErrorMsg(null);
    try {
      const nextNotices = noticesList.filter((n) => n.noticeId !== noticeId);
      await syncServerCatalog({ notices: nextNotices });
      setNoticesListState(nextNotices);
      if (user && role === 'central_admin') {
        try {
          await deleteDoc(doc(db, 'notices', noticeId));
        } catch (fsErr) {
          if (!isFirestoreOfflineError(fsErr)) throw fsErr;
        }
      }
      await refreshPublicCatalog();
      setSaveSuccess(lang === 'bn' ? 'নোটিশ মুছে ফেলা হয়েছে।' : 'Notice deleted.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Delete failed');
    }
  };

  const handleUpdateApplication = async (
    applicationId: string,
    status: ServiceApplication['status']
  ) => {
    setErrorMsg(null);
    setSaveSuccess(null);
    setSaving(true);
    const nextRemarks = (appRemarksDraft[applicationId] || '').trim().slice(0, 300);
    const existingApp = applications.find((a) => a.applicationId === applicationId);
    try {
      const headers = await getAdminAuthHeaders();
      const resp = await fetch(
        `/api/applications/${encodeURIComponent(applicationId)}`,
        {
          method: 'PATCH',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json', ...headers },
          body: JSON.stringify({
            status,
            remarks: nextRemarks,
            ...(existingApp ? { fallbackRecord: existingApp } : {}),
          }),
        }
      ).catch(() => null);

      if (resp?.status === 401 && adminSession) {
        invalidateAdminSession(
          lang === 'bn'
            ? 'অ্যাডমিন সেশনের মেয়াদ শেষ হয়েছে। অনুগ্রহ করে পুনরায় লগইন করুন।'
            : 'Admin session expired. Please sign in again.'
        );
        return;
      }

      if (resp && !resp.ok && resp.status !== 404) {
        throw new Error(await readApiErrorMessage(resp, 'Failed to update application'));
      }

      const expressOk = Boolean(resp?.ok);
      let fsUpdated = false;

      if (user && role === 'central_admin') {
        try {
          const appRef = doc(db, 'applications', applicationId);
          const snap = await getDoc(appRef);
          if (snap.exists()) {
            await updateDoc(appRef, {
              status,
              remarks: nextRemarks,
              updatedAt: serverTimestamp(),
            });
            fsUpdated = true;
          }
          const logId = `log-app-${Date.now()}`;
          await setDoc(doc(db, 'auditLogs', logId), {
            logId,
            actorUid: user.uid,
            action: `APPLICATION_${status.toUpperCase()}`,
            targetCollection: 'applications',
            targetId: applicationId,
            createdAt: serverTimestamp(),
          }).catch(() => undefined);
        } catch (fsErr) {
          if (!isFirestoreOfflineError(fsErr)) throw fsErr;
        }
      }

      if (!expressOk && !fsUpdated) {
        throw new Error(
          lang === 'bn'
            ? 'আবেদনটি সার্ভারে বা ডেটাবেসে সংরক্ষণ করা যায়নি।'
            : 'Application could not be updated on server or database.'
        );
      }

      setApplications((prev) =>
        prev.map((a) =>
          a.applicationId === applicationId
            ? { ...a, status, remarks: nextRemarks }
            : a
        )
      );
      setSaveSuccess(
        lang === 'bn' ? 'আবেদন হালনাগাদ হয়েছে।' : 'Application status updated.'
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Application update failed');
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateComplaintStatus = async (
    complaintId: string,
    status: CitizenComplaint['status']
  ) => {
    setErrorMsg(null);
    setSaving(true);
    const existingCmp = complaints.find((c) => c.complaintId === complaintId);
    try {
      const headers = await getAdminAuthHeaders();
      const resp = await fetch(`/api/complaints/${encodeURIComponent(complaintId)}`, {
        method: 'PATCH',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({
          status,
          ...(existingCmp ? { fallbackRecord: existingCmp } : {}),
        }),
      }).catch(() => null);

      if (resp?.status === 401 && adminSession) {
        invalidateAdminSession(
          lang === 'bn'
            ? 'অ্যাডমিন সেশনের মেয়াদ শেষ হয়েছে। অনুগ্রহ করে পুনরায় লগইন করুন।'
            : 'Admin session expired. Please sign in again.'
        );
        return;
      }

      if (resp && !resp.ok && resp.status !== 404) {
        throw new Error(await readApiErrorMessage(resp, 'Failed to update complaint'));
      }

      const expressOk = Boolean(resp?.ok);
      let fsUpdated = false;

      if (user && role === 'central_admin') {
        try {
          const cmpRef = doc(db, 'complaints', complaintId);
          const snap = await getDoc(cmpRef);
          if (snap.exists()) {
            await updateDoc(cmpRef, { status, updatedAt: serverTimestamp() });
            fsUpdated = true;
          }
        } catch (fsErr) {
          if (!isFirestoreOfflineError(fsErr)) throw fsErr;
        }
      }

      if (!expressOk && !fsUpdated) {
        throw new Error(
          lang === 'bn'
            ? 'অভিযোগের অবস্থা সংরক্ষণ করা যায়নি।'
            : 'Complaint status could not be persisted.'
        );
      }

      setComplaints((prev) =>
        prev.map((c) => (c.complaintId === complaintId ? { ...c, status } : c))
      );
      setSaveSuccess(lang === 'bn' ? 'অভিযোগ অবস্থা আপডেট হয়েছে।' : 'Complaint status updated.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Complaint update failed');
    } finally {
      setSaving(false);
    }
  };

  const handleVerifyDocument = async (
    documentId: string,
    verifiedStatus: CitizenDocumentMeta['verifiedStatus']
  ) => {
    setErrorMsg(null);
    setSaving(true);
    const existingDoc = documents.find((d) => d.documentId === documentId);
    try {
      const headers = await getAdminAuthHeaders();
      const resp = await fetch(`/api/documents/${encodeURIComponent(documentId)}`, {
        method: 'PATCH',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({
          verifiedStatus,
          ...(existingDoc ? { fallbackRecord: existingDoc } : {}),
        }),
      }).catch(() => null);

      if (resp?.status === 401 && adminSession) {
        invalidateAdminSession(
          lang === 'bn'
            ? 'অ্যাডমিন সেশনের মেয়াদ শেষ হয়েছে। অনুগ্রহ করে পুনরায় লগইন করুন।'
            : 'Admin session expired. Please sign in again.'
        );
        return;
      }

      if (resp && !resp.ok && resp.status !== 404) {
        throw new Error(await readApiErrorMessage(resp, 'Failed to verify document'));
      }

      const expressOk = Boolean(resp?.ok);
      let fsUpdated = false;

      if (user && role === 'central_admin') {
        try {
          const docRef = doc(db, 'documents', documentId);
          const snap = await getDoc(docRef);
          if (snap.exists()) {
            await updateDoc(docRef, { verifiedStatus });
            fsUpdated = true;
          }
        } catch (fsErr) {
          if (!isFirestoreOfflineError(fsErr)) throw fsErr;
        }
      }

      if (!expressOk && !fsUpdated) {
        throw new Error(
          lang === 'bn'
            ? 'নথির তথ্য সংরক্ষণ করা যায়নি।'
            : 'Document status could not be persisted.'
        );
      }

      setDocuments((prev) =>
        prev.map((d) =>
          d.documentId === documentId ? { ...d, verifiedStatus } : d
        )
      );
      setSaveSuccess(lang === 'bn' ? 'নথি যাচাই সম্পন্ন হয়েছে।' : 'Document status updated.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Document update failed');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteInquiry = async (inquiryId: string) => {
    setErrorMsg(null);
    try {
      const headers = await getAdminAuthHeaders();
      const resp = await fetch(`/api/contact/${encodeURIComponent(inquiryId)}`, {
        method: 'DELETE',
        credentials: 'same-origin',
        headers,
      });
      if (resp.status === 401 && adminSession) {
        invalidateAdminSession(
          lang === 'bn'
            ? 'অ্যাডমিন সেশনের মেয়াদ শেষ হয়েছে। অনুগ্রহ করে পুনরায় লগইন করুন।'
            : 'Admin session expired. Please sign in again.'
        );
        return;
      }
      if (!resp.ok) {
        throw new Error(await readApiErrorMessage(resp, 'Failed to remove contact message'));
      }
      setInquiries((prev) => prev.filter((i) => i.inquiryId !== inquiryId));
      setSaveSuccess(lang === 'bn' ? 'বার্তা মুছে ফেলা হয়েছে।' : 'Inquiry removed.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Delete failed');
    }
  };

  const isProtectedAdminUsername = (uname: string): boolean => {
    const lower = uname.trim().toLowerCase();
    return lower === 'safix' || lower === 'safix532@gmail.com';
  };

  const isProtectedSafixUser = (u: {
    uid?: string;
    email?: string;
    displayName?: string;
  }): boolean => {
    const emailLower = (u.email || '').trim().toLowerCase();
    const nameLower = (u.displayName || '').trim().toLowerCase();
    return (
      emailLower === 'safix532@gmail.com' ||
      nameLower === 'safix'
    );
  };

  const handleAssignUserRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || role !== 'central_admin') return;
    const targetUid = roleUidInput.trim();
    if (!targetUid || !BLUEPRINT_CONSTRAINTS.idPattern.test(targetUid)) {
      setErrorMsg(
        lang === 'bn'
          ? 'সঠিক ব্যবহারকারী UID (শুধুমাত্র ইংরেজি অক্ষর, সংখ্যা, - বা _) দিন।'
          : 'Please enter a valid User UID (alphanumeric, -, or _).'
      );
      return;
    }

    const matchedTarget = usersList.find((u) => u.uid === targetUid);
    const isTargetingSafix =
      (matchedTarget && isProtectedSafixUser(matchedTarget)) ||
      (targetUid === user.uid &&
        isProtectedSafixUser({
          uid: user.uid,
          email: user.email || '',
          displayName: user.displayName || '',
        }));
    if (isTargetingSafix && roleSelectInput !== 'central_admin') {
      setErrorMsg(
        lang === 'bn'
          ? 'Safix (safix532@gmail.com) স্থায়ী মূল অ্যাডমিন — এই নাম বা অ্যাডমিন ভূমিকা কখনোই বাদ বা পরিবর্তন করা যাবে না।'
          : 'Safix (safix532@gmail.com) is the protected primary admin and can never be downgraded or removed.'
      );
      return;
    }

    const cleanOfficeId = roleOfficeInput.trim();
    if (
      roleSelectInput === 'office_staff' &&
      (!cleanOfficeId || !BLUEPRINT_CONSTRAINTS.idPattern.test(cleanOfficeId))
    ) {
      setErrorMsg(
        lang === 'bn'
          ? 'অফিস কর্মকর্তার জন্য সঠিক কার্যালয় নির্বাচন করুন।'
          : 'Please select a valid office for office staff.'
      );
      return;
    }

    setErrorMsg(null);
    setSaving(true);
    try {
      const payload: Record<string, unknown> = {
        uid: targetUid,
        role: roleSelectInput,
        assignedBy: user.uid,
        updatedAt: serverTimestamp(),
      };
      if (roleSelectInput === 'office_staff' && cleanOfficeId) {
        payload.officeId = cleanOfficeId;
      }
      await setDoc(doc(db, 'roles', targetUid), payload);
      setRolesMap((prev) => ({
        ...prev,
        [targetUid]: {
          uid: targetUid,
          role: roleSelectInput,
          officeId: roleSelectInput === 'office_staff' ? cleanOfficeId : undefined,
          assignedBy: user.uid,
        },
      }));
      setRoleUidInput('');
      setSaveSuccess(
        lang === 'bn' ? 'ব্যবহারকারীর ভূমিকা (Role) সংরক্ষিত হয়েছে।' : 'User role assignment saved.'
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to assign role');
    } finally {
      setSaving(false);
    }
  };

  const handleQuickMakeAdmin = async (targetUid: string, displayLabel: string) => {
    if (!user || role !== 'central_admin') return;
    setErrorMsg(null);
    setSaveSuccess(null);
    setSaving(true);
    try {
      await setDoc(doc(db, 'roles', targetUid), {
        uid: targetUid,
        role: 'central_admin',
        assignedBy: user.uid,
        updatedAt: serverTimestamp(),
      });
      setRolesMap((prev) => ({
        ...prev,
        [targetUid]: {
          uid: targetUid,
          role: 'central_admin',
          assignedBy: user.uid,
        },
      }));
      setSaveSuccess(
        lang === 'bn'
          ? `"${displayLabel}" এখন স্থায়ী Google অ্যাডমিন হিসেবে নির্ধারিত হয়েছেন।`
          : `"${displayLabel}" has been granted permanent Google Admin access.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to assign admin role');
    } finally {
      setSaving(false);
    }
  };

  const handleRemoveAdminOrRole = async (targetUser: UserAccount) => {
    if (!user || role !== 'central_admin') return;
    if (isProtectedSafixUser(targetUser)) {
      setErrorMsg(
        lang === 'bn'
          ? 'Safix (safix532@gmail.com) স্থায়ী মূল অ্যাডমিন — এই নামটি কখনোই বাদ দেওয়া যাবে না।'
          : 'Safix (safix532@gmail.com) is the protected primary admin and cannot be removed.'
      );
      setConfirmRbacAction(null);
      return;
    }
    setErrorMsg(null);
    setSaveSuccess(null);
    setSaving(true);
    try {
      await Promise.all([
        deleteDoc(doc(db, 'roles', targetUser.uid)).catch(() => undefined),
        deleteDoc(doc(db, 'admins', targetUser.uid)).catch(() => undefined),
      ]);
      setRolesMap((prev) => {
        const next = { ...prev };
        delete next[targetUser.uid];
        return next;
      });
      setConfirmRbacAction(null);
      setSaveSuccess(
        lang === 'bn'
          ? `"${targetUser.email || targetUser.displayName}"-এর অ্যাডমিন/বিশেষ রোল বাতিল করা হয়েছে।`
          : `Admin/special role removed for "${targetUser.email || targetUser.displayName}".`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to remove admin role');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteRbacUser = async (targetUser: UserAccount) => {
    if (!user || role !== 'central_admin') return;
    if (isProtectedSafixUser(targetUser)) {
      setErrorMsg(
        lang === 'bn'
          ? 'Safix (safix532@gmail.com) স্থায়ী মূল অ্যাডমিন — এই নামটি কোনোভাবেই মুছে ফেলা যাবে না।'
          : 'Safix (safix532@gmail.com) is protected and can never be deleted.'
      );
      setConfirmRbacAction(null);
      return;
    }
    if (targetUser.uid === user.uid) {
      setErrorMsg(
        lang === 'bn'
          ? 'নিজের সক্রিয় লগইন অ্যাকাউন্টটি এখান থেকে মুছে ফেলা যাবে না।'
          : 'You cannot delete your own active signed-in account from this list.'
      );
      setConfirmRbacAction(null);
      return;
    }
    setErrorMsg(null);
    setSaveSuccess(null);
    setSaving(true);
    try {
      await deleteDoc(doc(db, 'roles', targetUser.uid)).catch(() => undefined);
      await deleteDoc(doc(db, 'admins', targetUser.uid)).catch(() => undefined);
      await deleteDoc(doc(db, 'users', targetUser.uid, 'private', 'details')).catch(() => undefined);
      await deleteDoc(doc(db, 'users', targetUser.uid));
      setRolesMap((prev) => {
        const next = { ...prev };
        delete next[targetUser.uid];
        return next;
      });
      setUsersList((prev) => prev.filter((item) => item.uid !== targetUser.uid));
      setConfirmRbacAction(null);
      setSaveSuccess(
        lang === 'bn'
          ? `"${targetUser.email || targetUser.displayName}"-কে তালিকা ও অ্যাডমিন অ্যাক্সেস থেকে মুছে ফেলা হয়েছে।`
          : `Removed "${targetUser.email || targetUser.displayName}" and revoked access.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to delete admin/user record');
    } finally {
      setSaving(false);
    }
  };

  const handleExportAdminCsv = () => {
    const header = [
      'TrackingCode',
      'ApplicantName',
      'FatherName',
      'NidOrBirthReg',
      'MobileNumber',
      'ServiceId',
      'OfficeId',
      'District',
      'MonthlyIncome',
      'PaymentMethod',
      'AccountNumber',
      'Status',
      'Date',
      'Remarks',
    ];
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = [
      header.join(','),
      ...applications.map((a) =>
        [
          a.trackingCode,
          a.applicantName,
          a.formDetails?.fatherName || '',
          a.formDetails?.nidOrBirthReg || '',
          a.formDetails?.mobileNumber || '',
          a.serviceId,
          a.officeId,
          a.district,
          a.formDetails?.monthlyIncome ?? '',
          a.formDetails?.paymentMethod || '',
          a.formDetails?.accountNumber || '',
          a.status,
          a.submittedDateLabel,
          a.remarks || '',
        ]
          .map(esc)
          .join(',')
      ),
    ];
    const blob = new Blob([`\uFEFF${rows.join('\n')}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'dss-central-admin-report.csv';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const filteredApplications = useMemo(() => {
    const q = appSearch.trim().toLowerCase();
    return applications.filter((a) => {
      if (appStatusFilter !== 'all' && a.status !== appStatusFilter) return false;
      if (!q) return true;
      return (
        a.trackingCode.toLowerCase().includes(q) ||
        a.applicantName.toLowerCase().includes(q) ||
        a.district.toLowerCase().includes(q) ||
        a.serviceId.toLowerCase().includes(q) ||
        (a.formDetails?.mobileNumber || '').toLowerCase().includes(q) ||
        (a.formDetails?.nidOrBirthReg || '').toLowerCase().includes(q)
      );
    });
  }, [applications, appStatusFilter, appSearch]);

  return (
    <DashboardLayout
      portalTitle={t.dashboards.admin}
      items={navItems}
      activeSection={section}
      onSelectSection={(id) => {
        setSection(id);
        setSaveSuccess(null);
        setErrorMsg(null);
      }}
    >
      <div className="space-y-6">
        {errorMsg && <ErrorAlert message={errorMsg} />}

        {saveSuccess && (
          <div className="bg-[#EAF5EE] border border-emerald-900/15 rounded-xl px-4 py-3 flex items-center gap-2.5 text-sm text-[#16834A] font-medium">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{saveSuccess}</span>
          </div>
        )}

        {/* 1. SITE CONTENT & TEXT CONTROL */}
        {section === 'site_content' && (
          <form onSubmit={handleSaveSiteContent} className="space-y-6">
            <div className="bg-white border border-emerald-900/10 rounded-2xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <h1 className="text-xl font-bold text-[#263B30]">
                  {lang === 'bn'
                    ? 'সম্পূর্ণ ওয়েবসাইট কনটেন্ট ও যোগাযোগ কন্ট্রোল'
                    : 'Full Website Content & Contact Control'}
                </h1>
                <p className="text-xs text-[#263B30]/70 mt-1">
                  {lang === 'bn'
                    ? 'ফোন নাম্বার, ইমেইল, ঠিকানা, শিরোনাম, বাটন ও ফুটারসহ ওয়েবসাইটের সমস্ত লেখা এখান থেকে সরাসরি পরিবর্তন করুন।'
                    : 'Edit phone numbers, email addresses, addresses, headlines, section copy, and footer text live.'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    isCmsDirtyRef.current = true;
                    setDraft(DEFAULT_SITE_CONTENT);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-emerald-900/15 text-xs font-semibold text-[#263B30] hover:bg-[#EAF5EE]"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{lang === 'bn' ? 'ডিফল্ট রিসেট' : 'Reset Defaults'}</span>
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-[#16834A] text-white text-xs font-semibold hover:bg-[#126B3C] disabled:opacity-60"
                >
                  <Save className="w-4 h-4" />
                  <span>
                    {saving
                      ? lang === 'bn'
                        ? 'সংরক্ষণ হচ্ছে...'
                        : 'Saving...'
                      : lang === 'bn'
                        ? 'সব পরিবর্তন সেভ করুন'
                        : 'Save All Changes'}
                  </span>
                </button>
              </div>
            </div>

            {/* Sub-group Selector + Edit Language Selector */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex flex-wrap gap-1.5 p-1 bg-white border border-emerald-900/10 rounded-xl w-fit">
                {[
                  { id: 'contact', bn: 'যোগাযোগ, ব্র্যান্ড ও ফুটার', en: 'Contact, Brand & Footer' },
                  { id: 'emergency', bn: 'জরুরী সেবা হেল্পলাইন', en: 'Emergency Helplines' },
                  { id: 'hero_about', bn: 'হিরো ও পরিচিতি', en: 'Hero & About' },
                  { id: 'sections', bn: 'সকল সেকশন শিরোনাম', en: 'All Section Copy' },
                  { id: 'metrics', bn: 'পরিসংখ্যান কার্ড (৪টি)', en: 'KPI Metrics (4)' },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setCmsGroup(tab.id as CmsGroup)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                      cmsGroup === tab.id
                        ? 'bg-[#16834A] text-white'
                        : 'text-[#263B30]/75 hover:text-[#16834A]'
                    }`}
                  >
                    {lang === 'bn' ? tab.bn : tab.en}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1 p-1 bg-white border border-emerald-900/10 rounded-xl w-fit">
                <button
                  type="button"
                  onClick={() => setEditLang('bn')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                    editLang === 'bn'
                      ? 'bg-[#EAF5EE] text-[#16834A]'
                      : 'text-[#263B30]/70'
                  }`}
                >
                  বাংলা টেক্সট (BN)
                </button>
                <button
                  type="button"
                  onClick={() => setEditLang('en')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                    editLang === 'en'
                      ? 'bg-[#EAF5EE] text-[#16834A]'
                      : 'text-[#263B30]/70'
                  }`}
                >
                  English Text (EN)
                </button>
              </div>
            </div>

            {/* Group 1: Contact, Brand & Footer */}
            {cmsGroup === 'contact' && (
              <div className="bg-white border border-emerald-900/10 rounded-2xl p-6 space-y-6">
                <h2 className="text-base font-bold text-[#263B30]">
                  {lang === 'bn'
                    ? 'যোগাযোগের ফোন নাম্বার, ইমেইল ও ঠিকানা'
                    : 'Global Phone, Email & Address'}
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-[#263B30]">
                      {lang === 'bn' ? 'ফোন নাম্বার' : 'Phone Number'}
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={40}
                      value={draft.contact.phone}
                      onChange={(e) => {
                        isCmsDirtyRef.current = true;
                        setDraft((p) => ({
                          ...p,
                          contact: { ...p.contact, phone: e.target.value },
                        }));
                      }}
                      className="w-full px-3.5 py-2 rounded-lg border border-emerald-900/20 text-sm font-mono focus:border-[#16834A] outline-none"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-[#263B30]">
                      {lang === 'bn' ? 'ইমেইল অ্যাড্রেস' : 'Email Address'}
                    </label>
                    <input
                      type="email"
                      required
                      maxLength={150}
                      value={draft.contact.email}
                      onChange={(e) => {
                        isCmsDirtyRef.current = true;
                        setDraft((p) => ({
                          ...p,
                          contact: { ...p.contact, email: e.target.value },
                        }));
                      }}
                      className="w-full px-3.5 py-2 rounded-lg border border-emerald-900/20 text-sm font-mono focus:border-[#16834A] outline-none"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-[#263B30]">
                      ঠিকানা (বাংলা)
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={240}
                      value={draft.contact.addressBn}
                      onChange={(e) => {
                        isCmsDirtyRef.current = true;
                        setDraft((p) => ({
                          ...p,
                          contact: { ...p.contact, addressBn: e.target.value },
                        }));
                      }}
                      className="w-full px-3.5 py-2 rounded-lg border border-emerald-900/20 text-sm focus:border-[#16834A] outline-none"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-[#263B30]">
                      Address (English)
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={240}
                      value={draft.contact.addressEn}
                      onChange={(e) => {
                        isCmsDirtyRef.current = true;
                        setDraft((p) => ({
                          ...p,
                          contact: { ...p.contact, addressEn: e.target.value },
                        }));
                      }}
                      className="w-full px-3.5 py-2 rounded-lg border border-emerald-900/20 text-sm focus:border-[#16834A] outline-none"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-[#263B30]">
                      অফিস সময় (বাংলা)
                    </label>
                    <input
                      type="text"
                      maxLength={140}
                      value={draft.contact.officeHoursBn}
                      onChange={(e) => {
                        isCmsDirtyRef.current = true;
                        setDraft((p) => ({
                          ...p,
                          contact: { ...p.contact, officeHoursBn: e.target.value },
                        }));
                      }}
                      className="w-full px-3.5 py-2 rounded-lg border border-emerald-900/20 text-sm focus:border-[#16834A] outline-none"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-[#263B30]">
                      Office Hours (English)
                    </label>
                    <input
                      type="text"
                      maxLength={140}
                      value={draft.contact.officeHoursEn}
                      onChange={(e) => {
                        isCmsDirtyRef.current = true;
                        setDraft((p) => ({
                          ...p,
                          contact: { ...p.contact, officeHoursEn: e.target.value },
                        }));
                      }}
                      className="w-full px-3.5 py-2 rounded-lg border border-emerald-900/20 text-sm focus:border-[#16834A] outline-none"
                    />
                  </div>
                </div>

                <div className="pt-4 border-t border-emerald-900/10 space-y-4">
                  <h3 className="text-sm font-bold text-[#263B30]">
                    {editLang === 'bn'
                      ? 'ব্র্যান্ড ও ফুটার লেখা (বাংলা)'
                      : 'Brand & Footer Copy (English)'}
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label className="block text-xs font-semibold text-[#263B30]">
                        Brand Name ({editLang.toUpperCase()})
                      </label>
                      <input
                        type="text"
                        value={draft[editLang].brand}
                        onChange={(e) =>
                          updateLocaleField(editLang, 'brand', e.target.value)
                        }
                        className="w-full px-3.5 py-2 rounded-lg border border-emerald-900/20 text-sm focus:border-[#16834A] outline-none"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="block text-xs font-semibold text-[#263B30]">
                        Tagline ({editLang.toUpperCase()})
                      </label>
                      <input
                        type="text"
                        value={draft[editLang].tagline}
                        onChange={(e) =>
                          updateLocaleField(editLang, 'tagline', e.target.value)
                        }
                        className="w-full px-3.5 py-2 rounded-lg border border-emerald-900/20 text-sm focus:border-[#16834A] outline-none"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="block text-xs font-semibold text-[#263B30]">
                        Footer Developed By ({editLang.toUpperCase()})
                      </label>
                      <input
                        type="text"
                        value={draft[editLang].footerDevelopedBy}
                        onChange={(e) =>
                          updateLocaleField(
                            editLang,
                            'footerDevelopedBy',
                            e.target.value
                          )
                        }
                        className="w-full px-3.5 py-2 rounded-lg border border-emerald-900/20 text-sm focus:border-[#16834A] outline-none"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="block text-xs font-semibold text-[#263B30]">
                        Footer Copyright ({editLang.toUpperCase()})
                      </label>
                      <input
                        type="text"
                        value={draft[editLang].footerCopyright}
                        onChange={(e) =>
                          updateLocaleField(
                            editLang,
                            'footerCopyright',
                            e.target.value
                          )
                        }
                        className="w-full px-3.5 py-2 rounded-lg border border-emerald-900/20 text-sm focus:border-[#16834A] outline-none"
                      />
                    </div>
                    <div className="space-y-1.5 sm:col-span-2">
                      <label className="block text-xs font-semibold text-[#263B30]">
                        Footer Disclaimer / Notice ({editLang.toUpperCase()})
                      </label>
                      <input
                        type="text"
                        value={draft[editLang].footerNotice}
                        onChange={(e) =>
                          updateLocaleField(
                            editLang,
                            'footerNotice',
                            e.target.value
                          )
                        }
                        className="w-full px-3.5 py-2 rounded-lg border border-emerald-900/20 text-sm focus:border-[#16834A] outline-none"
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Group 2: Hero & About */}
            {cmsGroup === 'hero_about' && (
              <div className="bg-white border border-emerald-900/10 rounded-2xl p-6 space-y-5">
                <h2 className="text-base font-bold text-[#263B30]">
                  Hero Banner & About Section ({editLang.toUpperCase()})
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5 sm:col-span-2">
                    <label className="block text-xs font-semibold text-[#263B30]">
                      Hero Eyebrow
                    </label>
                    <input
                      type="text"
                      value={draft[editLang].heroEyebrow}
                      onChange={(e) =>
                        updateLocaleField(editLang, 'heroEyebrow', e.target.value)
                      }
                      className="w-full px-3.5 py-2 rounded-lg border border-emerald-900/20 text-sm focus:border-[#16834A] outline-none"
                    />
                  </div>
                  <div className="space-y-1.5 sm:col-span-2">
                    <label className="block text-xs font-semibold text-[#263B30]">
                      Hero Headline
                    </label>
                    <input
                      type="text"
                      value={draft[editLang].heroTitle}
                      onChange={(e) =>
                        updateLocaleField(editLang, 'heroTitle', e.target.value)
                      }
                      className="w-full px-3.5 py-2 rounded-lg border border-emerald-900/20 text-sm focus:border-[#16834A] outline-none"
                    />
                  </div>
                  <div className="space-y-1.5 sm:col-span-2">
                    <label className="block text-xs font-semibold text-[#263B30]">
                      Hero Subtitle
                    </label>
                    <textarea
                      rows={3}
                      value={draft[editLang].heroSubtitle}
                      onChange={(e) =>
                        updateLocaleField(editLang, 'heroSubtitle', e.target.value)
                      }
                      className="w-full px-3.5 py-2 rounded-lg border border-emerald-900/20 text-sm focus:border-[#16834A] outline-none"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-[#263B30]">
                      Primary CTA Button
                    </label>
                    <input
                      type="text"
                      value={draft[editLang].heroPrimaryCta}
                      onChange={(e) =>
                        updateLocaleField(
                          editLang,
                          'heroPrimaryCta',
                          e.target.value
                        )
                      }
                      className="w-full px-3.5 py-2 rounded-lg border border-emerald-900/20 text-sm focus:border-[#16834A] outline-none"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-[#263B30]">
                      Secondary CTA Button
                    </label>
                    <input
                      type="text"
                      value={draft[editLang].heroSecondaryCta}
                      onChange={(e) =>
                        updateLocaleField(
                          editLang,
                          'heroSecondaryCta',
                          e.target.value
                        )
                      }
                      className="w-full px-3.5 py-2 rounded-lg border border-emerald-900/20 text-sm focus:border-[#16834A] outline-none"
                    />
                  </div>
                  <div className="space-y-1.5 sm:col-span-2">
                    <label className="block text-xs font-semibold text-[#263B30]">
                      About Title
                    </label>
                    <input
                      type="text"
                      value={draft[editLang].aboutTitle}
                      onChange={(e) =>
                        updateLocaleField(editLang, 'aboutTitle', e.target.value)
                      }
                      className="w-full px-3.5 py-2 rounded-lg border border-emerald-900/20 text-sm focus:border-[#16834A] outline-none"
                    />
                  </div>
                  <div className="space-y-1.5 sm:col-span-2">
                    <label className="block text-xs font-semibold text-[#263B30]">
                      About Body Description
                    </label>
                    <textarea
                      rows={3}
                      value={draft[editLang].aboutBody}
                      onChange={(e) =>
                        updateLocaleField(editLang, 'aboutBody', e.target.value)
                      }
                      className="w-full px-3.5 py-2 rounded-lg border border-emerald-900/20 text-sm focus:border-[#16834A] outline-none"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Group 3: All Section Copy */}
            {cmsGroup === 'sections' && (
              <div className="bg-white border border-emerald-900/10 rounded-2xl p-6 space-y-4">
                <h2 className="text-base font-bold text-[#263B30]">
                  Section Headings & Subtitles ({editLang.toUpperCase()})
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {(
                    [
                      ['servicesTitle', 'Services Title'],
                      ['servicesSubtitle', 'Services Subtitle'],
                      ['allowancesTitle', 'Allowances Title'],
                      ['allowancesSubtitle', 'Allowances Subtitle'],
                      ['applyOnlineTitle', 'Online Apply Title'],
                      ['applyOnlineSubtitle', 'Online Apply Subtitle'],
                      ['trackingTitle', 'Tracking Title'],
                      ['trackingSubtitle', 'Tracking Subtitle'],
                      ['noticesTitle', 'Notices Title'],
                      ['noticesSubtitle', 'Notices Subtitle'],
                      ['newsTitle', 'News & Events Title'],
                      ['lawsTitle', 'Laws & Policies Title'],
                      ['charterTitle', 'Citizen Charter Title'],
                      ['researchTitle', 'Research Title'],
                      ['researchSubtitle', 'Research Subtitle'],
                      ['directoryTitle', 'Office Directory Title'],
                      ['directorySubtitle', 'Office Directory Subtitle'],
                      ['linksTitle', 'Important Links Title'],
                      ['contactTitle', 'Contact Title'],
                      ['contactSubtitle', 'Contact Subtitle'],
                    ] as [keyof SiteLocaleContent, string][]
                  ).map(([fieldKey, label]) => (
                    <div key={fieldKey} className="space-y-1.5">
                      <label className="block text-xs font-semibold text-[#263B30]">
                        {label}
                      </label>
                      <input
                        type="text"
                        value={String(draft[editLang][fieldKey] ?? '')}
                        onChange={(e) =>
                          updateLocaleField(editLang, fieldKey, e.target.value)
                        }
                        className="w-full px-3.5 py-2 rounded-lg border border-emerald-900/20 text-sm focus:border-[#16834A] outline-none"
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Group 4: KPI Metrics */}
            {cmsGroup === 'metrics' && (
              <div className="bg-white border border-emerald-900/10 rounded-2xl p-6 space-y-5">
                <h2 className="text-base font-bold text-[#263B30]">
                  Hero KPI Metrics ({editLang.toUpperCase()})
                </h2>
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-[#263B30]">
                    Metrics Section Caption
                  </label>
                  <input
                    type="text"
                    value={draft[editLang].metricsNote}
                    onChange={(e) =>
                      updateLocaleField(editLang, 'metricsNote', e.target.value)
                    }
                    className="w-full px-3.5 py-2 rounded-lg border border-emerald-900/20 text-sm focus:border-[#16834A] outline-none"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {draft[editLang].metrics.map((m, idx) => (
                    <div
                      key={idx}
                      className="bg-[#F7FAF8] border border-emerald-900/10 rounded-xl p-4 space-y-2.5"
                    >
                      <div className="text-xs font-mono font-bold text-[#16834A]">
                        KPI 0{idx + 1}
                      </div>
                      <input
                        type="text"
                        placeholder="Value"
                        value={m.value}
                        onChange={(e) => {
                          const next = [...draft[editLang].metrics];
                          next[idx] = { ...next[idx], value: e.target.value };
                          updateLocaleField(editLang, 'metrics', next);
                        }}
                        className="w-full px-3 py-1.5 rounded-lg border border-emerald-900/20 text-sm font-bold"
                      />
                      <input
                        type="text"
                        placeholder="Label"
                        value={m.label}
                        onChange={(e) => {
                          const next = [...draft[editLang].metrics];
                          next[idx] = { ...next[idx], label: e.target.value };
                          updateLocaleField(editLang, 'metrics', next);
                        }}
                        className="w-full px-3 py-1.5 rounded-lg border border-emerald-900/20 text-sm"
                      />
                      <input
                        type="text"
                        placeholder="Context"
                        value={m.context}
                        onChange={(e) => {
                          const next = [...draft[editLang].metrics];
                          next[idx] = { ...next[idx], context: e.target.value };
                          updateLocaleField(editLang, 'metrics', next);
                        }}
                        className="w-full px-3 py-1.5 rounded-lg border border-emerald-900/20 text-xs"
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Group 5: Emergency Helplines */}
            {cmsGroup === 'emergency' && (
              <div className="bg-white border border-emerald-900/10 rounded-2xl p-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="text-base font-bold text-[#263B30]">
                    {lang === 'bn'
                      ? `জরুরী সেবা ও হেল্পলাইন নিয়ন্ত্রণ (${editLang.toUpperCase()})`
                      : `Emergency Helplines Control (${editLang.toUpperCase()})`}
                  </h2>
                  <button
                    type="button"
                    onClick={() => {
                      const next = [
                        ...(draft[editLang].emergencyHelplines || []),
                        {
                          title: editLang === 'bn' ? 'নতুন জরুরী সেবা' : 'New Helpline',
                          number: '999',
                          description: editLang === 'bn' ? 'সেবার বিবরণ' : 'Service description',
                        },
                      ];
                      updateLocaleField(editLang, 'emergencyHelplines', next);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#EAF5EE] text-[#16834A] text-xs font-semibold hover:bg-emerald-100"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{lang === 'bn' ? 'হেল্পলাইন যুক্ত করুন' : 'Add Helpline'}</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-[#263B30]">
                      {lang === 'bn' ? 'সেকশন শিরোনাম' : 'Section Title'}
                    </label>
                    <input
                      type="text"
                      value={draft[editLang].emergencyTitle}
                      onChange={(e) =>
                        updateLocaleField(editLang, 'emergencyTitle', e.target.value)
                      }
                      className="w-full px-3.5 py-2 rounded-lg border border-emerald-900/20 text-sm focus:border-[#16834A] outline-none"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-[#263B30]">
                      {lang === 'bn' ? 'উপ-শিরোনাম' : 'Section Subtitle'}
                    </label>
                    <input
                      type="text"
                      value={draft[editLang].emergencySubtitle}
                      onChange={(e) =>
                        updateLocaleField(editLang, 'emergencySubtitle', e.target.value)
                      }
                      className="w-full px-3.5 py-2 rounded-lg border border-emerald-900/20 text-sm focus:border-[#16834A] outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {(draft[editLang].emergencyHelplines || []).map((item, idx) => (
                    <div
                      key={idx}
                      className="bg-[#F7FAF8] border border-emerald-900/10 rounded-xl p-4 space-y-2.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-mono font-bold text-[#16834A]">
                          #{idx + 1}
                        </span>
                        {(draft[editLang].emergencyHelplines || []).length > 1 && (
                          <button
                            type="button"
                            onClick={() => {
                              const next = (draft[editLang].emergencyHelplines || []).filter(
                                (_, i) => i !== idx
                              );
                              updateLocaleField(editLang, 'emergencyHelplines', next);
                            }}
                            className="text-xs text-[#991B1B] hover:underline"
                          >
                            {lang === 'bn' ? 'মুছুন' : 'Remove'}
                          </button>
                        )}
                      </div>
                      <input
                        type="text"
                        placeholder={lang === 'bn' ? 'হেল্পলাইন নম্বর' : 'Number (e.g. 333)'}
                        value={item.number}
                        onChange={(e) => {
                          const next = [...(draft[editLang].emergencyHelplines || [])];
                          next[idx] = { ...next[idx], number: e.target.value };
                          updateLocaleField(editLang, 'emergencyHelplines', next);
                        }}
                        className="w-full px-3 py-1.5 rounded-lg border border-emerald-900/20 text-sm font-mono font-bold"
                      />
                      <input
                        type="text"
                        placeholder={lang === 'bn' ? 'সেবার নাম' : 'Service Title'}
                        value={item.title}
                        onChange={(e) => {
                          const next = [...(draft[editLang].emergencyHelplines || [])];
                          next[idx] = { ...next[idx], title: e.target.value };
                          updateLocaleField(editLang, 'emergencyHelplines', next);
                        }}
                        className="w-full px-3 py-1.5 rounded-lg border border-emerald-900/20 text-sm"
                      />
                      <textarea
                        rows={2}
                        placeholder={lang === 'bn' ? 'সংক্ষিপ্ত বিবরণ' : 'Short Description'}
                        value={item.description}
                        onChange={(e) => {
                          const next = [...(draft[editLang].emergencyHelplines || [])];
                          next[idx] = { ...next[idx], description: e.target.value };
                          updateLocaleField(editLang, 'emergencyHelplines', next);
                        }}
                        className="w-full px-3 py-1.5 rounded-lg border border-emerald-900/20 text-xs"
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}
          </form>
        )}

        {/* 1B. IMAGES & MEDIA MANAGER */}
        {section === 'media' && (
          <MediaManagerSection
            lang={lang}
            media={draft.media || DEFAULT_SITE_CONTENT.media}
            saving={saving}
            onUpdateAndSave={handleUpdateAndSaveMedia}
            getAdminAuthHeaders={getAdminAuthHeaders}
            onError={setErrorMsg}
          />
        )}

        {/* 2. OVERVIEW */}
        {section === 'overview' && (
          <div className="space-y-6">
            <div className="bg-white border border-emerald-900/10 rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h1 className="text-xl font-bold text-[#263B30]">
                  {t.dashboards.admin}
                </h1>
                <p className="text-xs text-[#263B30]/70 mt-1">
                  {lang === 'bn'
                    ? 'ফায়ারস্টোর ক্যাটালগ ইনিশিয়ালাইজেশন ও কেন্দ্রীয় তদারকি প্যানেল'
                    : 'Firestore catalog initialization and central oversight workspace'}
                </p>
              </div>
              <button
                type="button"
                disabled={seeding || seedDone}
                onClick={handleSeedDemoCatalog}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#16834A] text-white text-xs font-semibold hover:bg-[#126B3C] disabled:opacity-60 whitespace-nowrap"
              >
                {seedDone ? (
                  <CheckCircle2 className="w-4 h-4" />
                ) : (
                  <Database className="w-4 h-4" />
                )}
                <span>
                  {seedDone
                    ? lang === 'bn'
                      ? 'ক্যাটালগ সিড সম্পন্ন'
                      : 'Catalog Seeded'
                    : seeding
                      ? lang === 'bn'
                        ? 'সংরক্ষণ হচ্ছে...'
                        : 'Seeding...'
                      : lang === 'bn'
                        ? 'ফায়ারস্টোর ক্যাটালগ সিড করুন'
                        : 'Seed Catalog to Firestore'}
                </span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                { labelBn: 'নাগরিক সেবা', labelEn: 'Services', val: servicesList.length },
                { labelBn: 'সক্রিয় কার্যালয়', labelEn: 'Offices', val: officesList.length },
                { labelBn: 'নোটিশ', labelEn: 'Notices', val: noticesList.length },
                { labelBn: 'বিভাগীয় ডেটাসেট', labelEn: 'Division Datasets', val: statisticsList.length },
                { labelBn: 'মোট প্রাপ্ত আবেদন', labelEn: 'Submitted Applications', val: applications.length },
                { labelBn: 'অপেক্ষমাণ আবেদন', labelEn: 'Pending Review', val: applications.filter((a) => a.status === 'submitted' || a.status === 'under_review').length },
                { labelBn: 'খোলা অভিযোগ', labelEn: 'Open Complaints', val: complaints.filter((c) => c.status !== 'resolved').length },
                { labelBn: 'যোগাযোগ বার্তা', labelEn: 'Contact Inquiries', val: inquiries.length },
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
          </div>
        )}

        {/* 3. SERVICES CRUD */}
        {section === 'services' && (
          <div className="space-y-6">
            <div className="bg-white border border-emerald-900/10 rounded-2xl p-6 flex items-center justify-between gap-4">
              <h1 className="text-xl font-bold text-[#263B30]">
                {lang === 'bn' ? 'নাগরিক সেবা ব্যবস্থাপনা' : 'Citizen Services Management'}
              </h1>
              <button
                type="button"
                onClick={() =>
                  setEditingService({
                    serviceId: `srv-${Date.now()}`,
                    titleBn: '',
                    titleEn: '',
                    category: 'allowance',
                    summaryBn: '',
                    summaryEn: '',
                    eligibilityBn: '',
                    eligibilityEn: '',
                    isOnlineEnabled: true,
                  })
                }
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#16834A] text-white text-xs font-semibold hover:bg-[#126B3C]"
              >
                <Plus className="w-4 h-4" />
                <span>{lang === 'bn' ? 'নতুন সেবা যোগ করুন' : 'Add Service'}</span>
              </button>
            </div>

            {editingService && (
              <form
                onSubmit={handleSaveService}
                className="bg-white border border-emerald-900/15 rounded-2xl p-6 space-y-4"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <input
                    type="text"
                    required
                    minLength={2}
                    placeholder="Title (বাংলা)"
                    value={editingService.titleBn}
                    onChange={(e) =>
                      setEditingService({ ...editingService, titleBn: e.target.value })
                    }
                    className="px-3.5 py-2 rounded-lg border border-emerald-900/20 text-sm"
                  />
                  <input
                    type="text"
                    required
                    minLength={2}
                    placeholder="Title (English)"
                    value={editingService.titleEn}
                    onChange={(e) =>
                      setEditingService({ ...editingService, titleEn: e.target.value })
                    }
                    className="px-3.5 py-2 rounded-lg border border-emerald-900/20 text-sm"
                  />
                  <textarea
                    rows={2}
                    required
                    minLength={4}
                    placeholder="Summary (বাংলা)"
                    value={editingService.summaryBn}
                    onChange={(e) =>
                      setEditingService({ ...editingService, summaryBn: e.target.value })
                    }
                    className="px-3.5 py-2 rounded-lg border border-emerald-900/20 text-sm"
                  />
                  <textarea
                    rows={2}
                    required
                    minLength={4}
                    placeholder="Summary (English)"
                    value={editingService.summaryEn}
                    onChange={(e) =>
                      setEditingService({ ...editingService, summaryEn: e.target.value })
                    }
                    className="px-3.5 py-2 rounded-lg border border-emerald-900/20 text-sm"
                  />
                  <input
                    type="text"
                    placeholder="Eligibility (বাংলা)"
                    value={editingService.eligibilityBn}
                    onChange={(e) =>
                      setEditingService({ ...editingService, eligibilityBn: e.target.value })
                    }
                    className="px-3.5 py-2 rounded-lg border border-emerald-900/20 text-sm"
                  />
                  <input
                    type="text"
                    placeholder="Eligibility (English)"
                    value={editingService.eligibilityEn}
                    onChange={(e) =>
                      setEditingService({ ...editingService, eligibilityEn: e.target.value })
                    }
                    className="px-3.5 py-2 rounded-lg border border-emerald-900/20 text-sm"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <select
                    value={editingService.category}
                    onChange={(e) =>
                      setEditingService({
                        ...editingService,
                        category: e.target.value as DssService['category'],
                      })
                    }
                    className="px-3 py-2 rounded-lg border border-emerald-900/20 text-sm bg-white"
                  >
                    <option value="allowance">{lang === 'bn' ? 'ভাতা কর্মসূচি' : 'Allowance'}</option>
                    <option value="disability">{lang === 'bn' ? 'প্রতিবন্ধী কল্যাণ' : 'Disability'}</option>
                    <option value="child_welfare">{lang === 'bn' ? 'শিশু কল্যাণ' : 'Child Welfare'}</option>
                    <option value="training">{lang === 'bn' ? 'দক্ষতা প্রশিক্ষণ' : 'Training'}</option>
                    <option value="rehabilitation">{lang === 'bn' ? 'পুনর্বাসন ও সংস্থা' : 'Rehabilitation'}</option>
                  </select>
                  <label className="inline-flex items-center gap-2 text-xs font-semibold">
                    <input
                      type="checkbox"
                      checked={editingService.isOnlineEnabled}
                      onChange={(e) =>
                        setEditingService({
                          ...editingService,
                          isOnlineEnabled: e.target.checked,
                        })
                      }
                    />
                    <span>{lang === 'bn' ? 'অনলাইন আবেদন সক্রিয়' : 'Online Enabled'}</span>
                  </label>
                  <div className="ml-auto flex gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingService(null)}
                      className="px-4 py-2 rounded-lg border border-emerald-900/15 text-xs font-semibold"
                    >
                      {lang === 'bn' ? 'বাতিল' : 'Cancel'}
                    </button>
                    <button
                      type="submit"
                      disabled={saving}
                      className="px-4 py-2 rounded-lg bg-[#16834A] text-white text-xs font-semibold"
                    >
                      {lang === 'bn' ? 'সেবা সংরক্ষণ করুন' : 'Save Service'}
                    </button>
                  </div>
                </div>
              </form>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {servicesList.map((srv) => (
                <div
                  key={srv.serviceId}
                  className="bg-white border border-emerald-900/10 rounded-xl p-5 flex items-start justify-between gap-4"
                >
                  <div>
                    <div className="text-xs font-mono text-[#16834A]">
                      {srv.serviceId} · {srv.category}
                    </div>
                    <h3 className="text-sm font-bold text-[#263B30] mt-1">
                      {lang === 'bn' ? srv.titleBn : srv.titleEn}
                    </h3>
                    <p className="text-xs text-[#263B30]/75 mt-1">
                      {lang === 'bn' ? srv.summaryBn : srv.summaryEn}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setEditingService(srv)}
                      aria-label="Edit service"
                      className="p-2 rounded-lg border border-emerald-900/15 text-[#263B30] hover:bg-[#EAF5EE]"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteService(srv.serviceId)}
                      aria-label="Delete service"
                      className="p-2 rounded-lg border border-red-900/15 text-[#991B1B] hover:bg-[#FCE8E8]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 4. OFFICES CRUD */}
        {section === 'offices' && (
          <div className="space-y-6">
            <div className="bg-white border border-emerald-900/10 rounded-2xl p-6 flex items-center justify-between gap-4">
              <h1 className="text-xl font-bold text-[#263B30]">
                {lang === 'bn' ? 'কার্যালয় ও ফোন/ইমেইল ব্যবস্থাপনা' : 'Office Directory Management'}
              </h1>
              <button
                type="button"
                onClick={() =>
                  setEditingOffice({
                    officeId: `off-${Date.now()}`,
                    nameBn: '',
                    nameEn: '',
                    level: 'district',
                    division: 'Dhaka',
                    district: 'Dhaka',
                    demoPhone: '',
                    demoEmail: '',
                    isActive: true,
                  })
                }
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#16834A] text-white text-xs font-semibold hover:bg-[#126B3C]"
              >
                <Plus className="w-4 h-4" />
                <span>{lang === 'bn' ? 'নতুন কার্যালয়' : 'Add Office'}</span>
              </button>
            </div>

            {editingOffice && (
              <form
                onSubmit={handleSaveOffice}
                className="bg-white border border-emerald-900/15 rounded-2xl p-6 space-y-4"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <input
                    type="text"
                    required
                    minLength={2}
                    placeholder="Office Name (বাংলা)"
                    value={editingOffice.nameBn}
                    onChange={(e) =>
                      setEditingOffice({ ...editingOffice, nameBn: e.target.value })
                    }
                    className="px-3.5 py-2 rounded-lg border border-emerald-900/20 text-sm"
                  />
                  <input
                    type="text"
                    required
                    minLength={2}
                    placeholder="Office Name (English)"
                    value={editingOffice.nameEn}
                    onChange={(e) =>
                      setEditingOffice({ ...editingOffice, nameEn: e.target.value })
                    }
                    className="px-3.5 py-2 rounded-lg border border-emerald-900/20 text-sm"
                  />
                  <input
                    type="text"
                    required
                    minLength={5}
                    placeholder="Phone Number"
                    value={editingOffice.demoPhone}
                    onChange={(e) =>
                      setEditingOffice({ ...editingOffice, demoPhone: e.target.value })
                    }
                    className="px-3.5 py-2 rounded-lg border border-emerald-900/20 text-sm font-mono"
                  />
                  <input
                    type="email"
                    required
                    minLength={5}
                    placeholder="Email Address"
                    value={editingOffice.demoEmail}
                    onChange={(e) =>
                      setEditingOffice({ ...editingOffice, demoEmail: e.target.value })
                    }
                    className="px-3.5 py-2 rounded-lg border border-emerald-900/20 text-sm font-mono"
                  />
                  <input
                    type="text"
                    required
                    minLength={2}
                    placeholder="Division"
                    value={editingOffice.division}
                    onChange={(e) =>
                      setEditingOffice({ ...editingOffice, division: e.target.value })
                    }
                    className="px-3.5 py-2 rounded-lg border border-emerald-900/20 text-sm"
                  />
                  <input
                    type="text"
                    required
                    minLength={2}
                    placeholder="District"
                    value={editingOffice.district}
                    onChange={(e) =>
                      setEditingOffice({ ...editingOffice, district: e.target.value })
                    }
                    className="px-3.5 py-2 rounded-lg border border-emerald-900/20 text-sm"
                  />
                  <select
                    value={editingOffice.level}
                    onChange={(e) =>
                      setEditingOffice({
                        ...editingOffice,
                        level: e.target.value as DssOffice['level'],
                      })
                    }
                    className="px-3.5 py-2 rounded-lg border border-emerald-900/20 text-sm bg-white"
                  >
                    <option value="headquarters">{lang === 'bn' ? 'সদর দপ্তর' : 'Headquarters'}</option>
                    <option value="division">{lang === 'bn' ? 'বিভাগীয়' : 'Division'}</option>
                    <option value="district">{lang === 'bn' ? 'জেলা' : 'District'}</option>
                    <option value="upazila">{lang === 'bn' ? 'উপজেলা / শহর' : 'Upazila'}</option>
                  </select>
                  <label className="inline-flex items-center gap-2 text-xs font-semibold px-1">
                    <input
                      type="checkbox"
                      checked={editingOffice.isActive}
                      onChange={(e) =>
                        setEditingOffice({
                          ...editingOffice,
                          isActive: e.target.checked,
                        })
                      }
                    />
                    <span>{lang === 'bn' ? 'সক্রিয় কার্যালয়' : 'Active Office'}</span>
                  </label>
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingOffice(null)}
                    className="px-4 py-2 rounded-lg border border-emerald-900/15 text-xs font-semibold"
                  >
                    {lang === 'bn' ? 'বাতিল' : 'Cancel'}
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-4 py-2 rounded-lg bg-[#16834A] text-white text-xs font-semibold"
                  >
                    {lang === 'bn' ? 'কার্যালয় সংরক্ষণ করুন' : 'Save Office'}
                  </button>
                </div>
              </form>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {officesList.map((off) => (
                <div
                  key={off.officeId}
                  className="bg-white border border-emerald-900/10 rounded-xl p-5 flex items-start justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="text-xs font-mono text-[#16834A]">
                      {off.division} · {off.district}
                    </div>
                    <h3 className="text-sm font-bold text-[#263B30]">
                      {lang === 'bn' ? off.nameBn : off.nameEn}
                    </h3>
                    <div className="text-xs font-mono text-[#263B30]/75">
                      {off.demoPhone} · {off.demoEmail}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setEditingOffice(off)}
                      aria-label="Edit office"
                      className="p-2 rounded-lg border border-emerald-900/15 text-[#263B30] hover:bg-[#EAF5EE]"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteOffice(off.officeId)}
                      aria-label="Delete office"
                      className="p-2 rounded-lg border border-red-900/15 text-[#991B1B] hover:bg-[#FCE8E8]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 5. NOTICES CRUD */}
        {section === 'notices' && (
          <div className="space-y-6">
            <div className="bg-white border border-emerald-900/10 rounded-2xl p-6 flex items-center justify-between gap-4">
              <h1 className="text-xl font-bold text-[#263B30]">
                {lang === 'bn' ? 'নোটিশ ও ঘোষণা ব্যবস্থাপনা' : 'Notices Management'}
              </h1>
              <button
                type="button"
                onClick={() =>
                  setEditingNotice({
                    noticeId: `not-${Date.now()}`,
                    titleBn: '',
                    titleEn: '',
                    summaryBn: '',
                    summaryEn: '',
                    category: 'announcement',
                    priority: 'normal',
                    published: true,
                    publishedDate: new Date().toISOString().slice(0, 10),
                    authorUid: user?.uid || 'admin',
                  })
                }
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#16834A] text-white text-xs font-semibold hover:bg-[#126B3C]"
              >
                <Plus className="w-4 h-4" />
                <span>{lang === 'bn' ? 'নতুন নোটিশ' : 'Add Notice'}</span>
              </button>
            </div>

            {editingNotice && (
              <form
                onSubmit={handleSaveNotice}
                className="bg-white border border-emerald-900/15 rounded-2xl p-6 space-y-4"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <input
                    type="text"
                    required
                    minLength={3}
                    placeholder="Title (বাংলা)"
                    value={editingNotice.titleBn}
                    onChange={(e) =>
                      setEditingNotice({ ...editingNotice, titleBn: e.target.value })
                    }
                    className="px-3.5 py-2 rounded-lg border border-emerald-900/20 text-sm"
                  />
                  <input
                    type="text"
                    required
                    minLength={3}
                    placeholder="Title (English)"
                    value={editingNotice.titleEn}
                    onChange={(e) =>
                      setEditingNotice({ ...editingNotice, titleEn: e.target.value })
                    }
                    className="px-3.5 py-2 rounded-lg border border-emerald-900/20 text-sm"
                  />
                  <textarea
                    rows={2}
                    placeholder="Summary (বাংলা)"
                    value={editingNotice.summaryBn}
                    onChange={(e) =>
                      setEditingNotice({ ...editingNotice, summaryBn: e.target.value })
                    }
                    className="px-3.5 py-2 rounded-lg border border-emerald-900/20 text-sm"
                  />
                  <textarea
                    rows={2}
                    placeholder="Summary (English)"
                    value={editingNotice.summaryEn}
                    onChange={(e) =>
                      setEditingNotice({ ...editingNotice, summaryEn: e.target.value })
                    }
                    className="px-3.5 py-2 rounded-lg border border-emerald-900/20 text-sm"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <select
                    value={editingNotice.category}
                    onChange={(e) =>
                      setEditingNotice({
                        ...editingNotice,
                        category: e.target.value as PublicNotice['category'],
                      })
                    }
                    className="px-3 py-2 rounded-lg border border-emerald-900/20 text-sm bg-white"
                  >
                    <option value="announcement">{lang === 'bn' ? 'ঘোষণা' : 'Announcement'}</option>
                    <option value="circular">{lang === 'bn' ? 'পরিপত্র' : 'Circular'}</option>
                    <option value="emergency">{lang === 'bn' ? 'জরুরি সতর্কতা' : 'Emergency'}</option>
                    <option value="event">{lang === 'bn' ? 'অনুষ্ঠান / কার্যক্রম' : 'Event'}</option>
                  </select>
                  <select
                    value={editingNotice.priority}
                    onChange={(e) =>
                      setEditingNotice({
                        ...editingNotice,
                        priority: e.target.value as PublicNotice['priority'],
                      })
                    }
                    className="px-3 py-2 rounded-lg border border-emerald-900/20 text-sm bg-white"
                  >
                    <option value="normal">{lang === 'bn' ? 'সাধারণ' : 'Normal'}</option>
                    <option value="highlight">{lang === 'bn' ? 'গুরুত্বপূর্ণ' : 'Highlight'}</option>
                    <option value="urgent">{lang === 'bn' ? 'জরুরি' : 'Urgent'}</option>
                  </select>
                  <input
                    type="text"
                    required
                    minLength={8}
                    value={editingNotice.publishedDate}
                    onChange={(e) =>
                      setEditingNotice({
                        ...editingNotice,
                        publishedDate: e.target.value,
                      })
                    }
                    className="px-3 py-2 rounded-lg border border-emerald-900/20 text-sm font-mono"
                  />
                  <label className="inline-flex items-center gap-2 text-xs font-semibold">
                    <input
                      type="checkbox"
                      checked={editingNotice.published}
                      onChange={(e) =>
                        setEditingNotice({
                          ...editingNotice,
                          published: e.target.checked,
                        })
                      }
                    />
                    <span>{lang === 'bn' ? 'প্রকাশিত' : 'Published'}</span>
                  </label>
                  <div className="ml-auto flex gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingNotice(null)}
                      className="px-4 py-2 rounded-lg border border-emerald-900/15 text-xs font-semibold"
                    >
                      {lang === 'bn' ? 'বাতিল' : 'Cancel'}
                    </button>
                    <button
                      type="submit"
                      disabled={saving}
                      className="px-4 py-2 rounded-lg bg-[#16834A] text-white text-xs font-semibold"
                    >
                      {lang === 'bn' ? 'নোটিশ সংরক্ষণ করুন' : 'Save Notice'}
                    </button>
                  </div>
                </div>
              </form>
            )}

            <div className="space-y-3">
              {noticesList.map((n) => (
                <div
                  key={n.noticeId}
                  className="bg-white border border-emerald-900/10 rounded-xl p-5 flex items-start justify-between gap-4"
                >
                  <div>
                    <div className="text-xs font-mono text-[#263B30]/65">
                      {n.publishedDate} · {n.priority}
                    </div>
                    <h3 className="text-sm font-bold text-[#263B30] mt-1">
                      {lang === 'bn' ? n.titleBn : n.titleEn}
                    </h3>
                    <p className="text-xs text-[#263B30]/75 mt-1">
                      {lang === 'bn' ? n.summaryBn : n.summaryEn}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setEditingNotice(n)}
                      aria-label="Edit notice"
                      className="p-2 rounded-lg border border-emerald-900/15 text-[#263B30] hover:bg-[#EAF5EE]"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteNotice(n.noticeId)}
                      aria-label="Delete notice"
                      className="p-2 rounded-lg border border-red-900/15 text-[#991B1B] hover:bg-[#FCE8E8]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ADMIN ACCOUNTS & PASSWORD MANAGEMENT */}
        {section === 'credentials' && (
          <div className="space-y-6 max-w-2xl">
            <div className="bg-white border border-emerald-900/10 rounded-2xl p-6 space-y-2">
              <div className="flex items-center gap-2.5 text-[#16834A]">
                <KeyRound className="w-5 h-5" />
                <h1 className="text-xl font-bold text-[#263B30]">
                  {lang === 'bn'
                    ? 'অ্যাডমিন অ্যাকাউন্ট ও পাসওয়ার্ড ব্যবস্থাপনা'
                    : 'Admin Accounts & Password Settings'}
                </h1>
              </div>
              <p className="text-xs text-[#263B30]/75 leading-relaxed">
                {lang === 'bn'
                  ? 'লগইন পেজ থেকে প্রবেশের জন্য নতুন অ্যাডমিন অ্যাকাউন্ট যুক্ত করুন অথবা নিজের ইউজারনেম ও পাসওয়ার্ড পরিবর্তন করুন।'
                  : 'Add new admin username/password accounts or update your existing credentials.'}
              </p>
            </div>

            {adminAuthStatus?.usingEnvBootstrap && (
              <div className="bg-[#FFF3CD]/70 border border-amber-900/15 rounded-2xl p-5 space-y-1.5 text-sm text-[#263B30]">
                <div className="font-bold text-xs">
                  {lang === 'bn'
                    ? 'প্রাথমিক এনভায়রনমেন্ট সিক্রেট (ADMIN_PASSWORD) সক্রিয় রয়েছে'
                    : 'Initial Environment Secret Active'}
                </div>
                <p className="text-xs leading-relaxed text-[#263B30]/85">
                  {lang === 'bn'
                    ? `প্রাথমিক ইউজারনেম "${adminAuthStatus.username || 'admin'}" সক্রিয় আছে। নতুন অ্যাডমিন যুক্ত করলে সেটি আলাদা অ্যাকাউন্ট হিসেবে যোগ হবে, আর পরিবর্তন ট্যাবে গেলে বর্তমানটি বদলানো যাবে।`
                    : `Initial username "${adminAuthStatus.username || 'admin'}" from environment secrets is active. Adding a new admin creates an additional login without overwriting existing access.`}
                </p>
              </div>
            )}

            {adminAuthStatus?.serverless && !adminAuthStatus?.envConfigured && (
              <div className="bg-[#EAF5EE]/80 border border-emerald-900/15 rounded-2xl p-5 space-y-1.5 text-sm text-[#263B30]">
                <div className="font-bold text-xs text-[#16834A]">
                  {lang === 'bn'
                    ? 'সার্ভারলেস (Vercel) পরিবেশ সক্রিয় রয়েছে'
                    : 'Serverless (Vercel) Environment Notice'}
                </div>
                <p className="text-xs leading-relaxed text-[#263B30]/85">
                  {lang === 'bn'
                    ? 'ইউজারনেম/পাসওয়ার্ড Vercel সার্ভারলেস রিস্টার্টের পর রিসেট হতে পারে। স্থায়ী নতুন অ্যাডমিন বানাতে নিচের Google অ্যাডমিন (RBAC) ব্যবহার করা সবচেয়ে নিরাপদ।'
                    : 'Runtime username/password changes in Vercel serverless tmp storage can reset on cold starts. For permanent additional admins, use Google Admin RBAC below.'}
                </p>
              </div>
            )}

            {/* Active Admin Accounts List */}
            <div className="bg-white border border-emerald-900/10 rounded-2xl p-6 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-[#16834A]" />
                  <h2 className="text-sm font-bold text-[#263B30]">
                    {lang === 'bn' ? 'সক্রিয় অ্যাডমিন অ্যাকাউন্টসমূহ' : 'Active Admin Accounts'}
                  </h2>
                </div>
                <span className="text-xs font-mono font-semibold text-[#16834A] bg-[#EAF5EE] px-2.5 py-1 rounded-lg">
                  {(adminAuthStatus?.usernames?.length ?? (adminAuthStatus?.username ? 1 : 0))}{' '}
                  {lang === 'bn' ? 'টি অ্যাকাউন্ট' : 'accounts'}
                </span>
              </div>

              {adminAuthStatus?.setupRequired ? (
                <div className="text-xs text-[#263B30]/75 bg-[#F7FAF8] border border-emerald-900/10 rounded-xl p-3.5">
                  {lang === 'bn'
                    ? 'এখনো কোনো ইউজারনেম/পাসওয়ার্ড সেট করা হয়নি। নিচের ফর্ম থেকে প্রথম অ্যাকাউন্ট তৈরি করুন।'
                    : 'No username/password configured yet. Create your first admin account below.'}
                </div>
              ) : (
                <div className="divide-y divide-emerald-900/10 border border-emerald-900/10 rounded-xl overflow-hidden">
                  {(adminAuthStatus?.usernames && adminAuthStatus.usernames.length > 0
                    ? adminAuthStatus.usernames
                    : adminAuthStatus?.username
                      ? [adminAuthStatus.username]
                      : []
                  ).map((uname) => {
                    const isCurrentActor =
                      adminSession?.username?.toLowerCase() === uname.toLowerCase();
                    const isProtectedUname = isProtectedAdminUsername(uname);
                    const canDelete =
                      !isProtectedUname &&
                      (adminAuthStatus?.usernames?.length ?? 1) > 1;
                    return (
                      <div
                        key={uname}
                        className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-[#F7FAF8]/60"
                      >
                        <div className="flex items-center gap-2.5">
                          <span className="font-mono text-sm font-bold text-[#263B30]">
                            {uname}
                          </span>
                          {isProtectedUname && (
                            <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-[#EAF5EE] text-[#16834A]">
                              {lang === 'bn' ? 'সুরক্ষিত মূল অ্যাডমিন' : 'Protected Primary'}
                            </span>
                          )}
                          {isCurrentActor && (
                            <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-[#EAF5EE] text-[#16834A]">
                              {lang === 'bn' ? 'বর্তমান সেশন' : 'Current'}
                            </span>
                          )}
                        </div>
                        {canDelete && (
                          <div className="flex items-center gap-2">
                            {confirmRemoveUsername === uname ? (
                              <>
                                <button
                                  type="button"
                                  disabled={saving}
                                  onClick={() => handleRemoveAdminAccount(uname)}
                                  className="px-2.5 py-1 rounded-lg bg-[#991B1B] text-white text-xs font-semibold hover:bg-red-800 disabled:opacity-50"
                                >
                                  {lang === 'bn' ? 'নিশ্চিত মুছুন' : 'Confirm'}
                                </button>
                                <button
                                  type="button"
                                  disabled={saving}
                                  onClick={() => setConfirmRemoveUsername(null)}
                                  className="px-2.5 py-1 rounded-lg border border-emerald-900/15 text-xs font-semibold text-[#263B30]"
                                >
                                  {lang === 'bn' ? 'বাতিল' : 'Cancel'}
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                disabled={saving}
                                onClick={() => setConfirmRemoveUsername(uname)}
                                aria-label={`Remove admin ${uname}`}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-red-900/15 text-xs font-semibold text-[#991B1B] hover:bg-[#FCE8E8]"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>{lang === 'bn' ? 'মুছুন' : 'Remove'}</span>
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Mode Switch Tabs */}
            {!adminAuthStatus?.setupRequired && (
              <div className="flex flex-wrap gap-1.5 p-1 bg-white border border-emerald-900/10 rounded-xl w-fit">
                <button
                  type="button"
                  onClick={() => {
                    setCredMode('add');
                    setErrorMsg(null);
                    setSaveSuccess(null);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
                    credMode === 'add'
                      ? 'bg-[#16834A] text-white'
                      : 'text-[#263B30]/75 hover:text-[#16834A]'
                  }`}
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>{lang === 'bn' ? 'নতুন অ্যাডমিন যুক্ত করুন' : 'Add New Admin'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCredMode('update');
                    setErrorMsg(null);
                    setSaveSuccess(null);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
                    credMode === 'update'
                      ? 'bg-[#16834A] text-white'
                      : 'text-[#263B30]/75 hover:text-[#16834A]'
                  }`}
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>
                    {lang === 'bn' ? 'নিজের ইউজারনেম/পাসওয়ার্ড পরিবর্তন' : 'Update Own Credentials'}
                  </span>
                </button>
              </div>
            )}

            {/* Add New Admin Form */}
            {!adminAuthStatus?.setupRequired && credMode === 'add' && (
              <form
                onSubmit={handleAddAdminAccount}
                className="bg-white border border-emerald-900/10 rounded-2xl p-6 space-y-5"
              >
                <div className="space-y-1">
                  <h2 className="text-base font-bold text-[#263B30]">
                    {lang === 'bn'
                      ? 'নতুন অ্যাডমিন অ্যাকাউন্ট তৈরি করুন'
                      : 'Create Additional Admin Account'}
                  </h2>
                  <p className="text-xs text-[#263B30]/70">
                    {lang === 'bn'
                      ? 'এটি বিদ্যমান অ্যাডমিন অ্যাকাউন্ট ঠিক রেখেই নতুন আরেকজন অ্যাডমিন যুক্ত করবে।'
                      : 'Adds another admin login without overwriting your existing account.'}
                  </p>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-[#263B30]">
                    {lang === 'bn' ? 'নতুন অ্যাডমিন ইউজারনেম' : 'New Admin Username'}
                  </label>
                  <input
                    type="text"
                    required
                    minLength={3}
                    maxLength={64}
                    autoComplete="off"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    placeholder={lang === 'bn' ? 'যেমন: @safiul' : 'e.g., @safiul'}
                    value={addAdminUsername}
                    onChange={(e) => setAddAdminUsername(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-emerald-900/20 text-sm focus:border-[#16834A] outline-none"
                  />
                  <p className="text-[11px] text-[#263B30]/60">
                    {lang === 'bn'
                      ? '৩–৬৪ অক্ষর (ইংরেজি অক্ষর, সংখ্যা, ., _, -, @)'
                      : '3–64 characters (letters, numbers, ., _, -, @)'}
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-[#263B30]">
                      {lang === 'bn' ? 'পাসওয়ার্ড' : 'Password'}
                    </label>
                    <div className="relative">
                      <input
                        type={showAddPasswords ? 'text' : 'password'}
                        required
                        minLength={6}
                        maxLength={128}
                        autoComplete="new-password"
                        placeholder={lang === 'bn' ? 'ন্যূনতম ৬ অক্ষর' : 'Minimum 6 chars'}
                        value={addAdminPassword}
                        onChange={(e) => setAddAdminPassword(e.target.value)}
                        className="w-full px-3.5 py-2.5 pr-10 rounded-lg border border-emerald-900/20 text-sm focus:border-[#16834A] outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowAddPasswords((p) => !p)}
                        aria-label={showAddPasswords ? 'Hide passwords' : 'Show passwords'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#263B30]/60 hover:text-[#16834A] p-1"
                      >
                        {showAddPasswords ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-[#263B30]">
                      {lang === 'bn' ? 'পাসওয়ার্ড নিশ্চিত করুন' : 'Confirm Password'}
                    </label>
                    <input
                      type={showAddPasswords ? 'text' : 'password'}
                      required
                      minLength={6}
                      maxLength={128}
                      autoComplete="new-password"
                      value={addAdminConfirmPassword}
                      onChange={(e) => setAddAdminConfirmPassword(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-lg border border-emerald-900/20 text-sm focus:border-[#16834A] outline-none"
                    />
                  </div>
                </div>

                <div className="pt-2 flex justify-end">
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#16834A] text-white text-xs font-semibold hover:bg-[#126B3C] disabled:opacity-60"
                  >
                    <UserPlus className="w-4 h-4" />
                    <span>
                      {saving
                        ? lang === 'bn'
                          ? 'যুক্ত হচ্ছে...'
                          : 'Adding...'
                        : lang === 'bn'
                          ? 'নতুন অ্যাডমিন যুক্ত করুন'
                          : 'Add Admin Account'}
                    </span>
                  </button>
                </div>
              </form>
            )}

            {/* Update Own / Initial Credentials Form */}
            {(adminAuthStatus?.setupRequired || credMode === 'update') && (
              <form
                onSubmit={handleSaveCredentials}
                className="bg-white border border-emerald-900/10 rounded-2xl p-6 space-y-5"
              >
                <div className="space-y-1">
                  <h2 className="text-base font-bold text-[#263B30]">
                    {adminAuthStatus?.setupRequired
                      ? lang === 'bn'
                        ? 'প্রাথমিক অ্যাডমিন ইউজারনেম ও পাসওয়ার্ড সেট করুন'
                        : 'Set Initial Admin Credentials'
                      : lang === 'bn'
                        ? 'বর্তমান অ্যাডমিন ইউজারনেম ও পাসওয়ার্ড পরিবর্তন করুন'
                        : 'Update Own Username & Password'}
                  </h2>
                </div>

                {!adminAuthStatus?.setupRequired &&
                  Boolean(adminSession) &&
                  !(user && role === 'central_admin') && (
                    <div className="space-y-1.5">
                      <label className="block text-xs font-semibold text-[#263B30]">
                        {lang === 'bn' ? 'বর্তমান পাসওয়ার্ড' : 'Current Password'}
                      </label>
                      <input
                        type={showCredPasswords ? 'text' : 'password'}
                        required
                        autoComplete="current-password"
                        value={credCurrentPassword}
                        onChange={(e) => setCredCurrentPassword(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-lg border border-emerald-900/20 text-sm focus:border-[#16834A] outline-none"
                      />
                    </div>
                  )}

                {!adminAuthStatus?.setupRequired && user && role === 'central_admin' && (
                  <p className="text-xs text-[#16834A] bg-[#EAF5EE]/60 border border-emerald-900/10 rounded-lg px-3 py-2">
                    {lang === 'bn'
                      ? 'Google অ্যাডমিন অ্যাকাউন্ট দিয়ে যাচাইকৃত থাকায় বর্তমান পাসওয়ার্ড ছাড়াই সরাসরি নতুন ইউজারনেম ও পাসওয়ার্ড সেট করতে পারবেন।'
                      : 'Verified via Google Admin account — you can set a new username and password directly without entering the current password.'}
                  </p>
                )}

                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-[#263B30]">
                    {lang === 'bn'
                      ? 'নতুন অ্যাডমিন ইউজারনেম'
                      : 'New Admin Username'}
                  </label>
                  <input
                    type="text"
                    required
                    minLength={3}
                    maxLength={64}
                    autoComplete="username"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    placeholder={lang === 'bn' ? 'যেমন: admin' : 'e.g., admin'}
                    value={credNewUsername}
                    onChange={(e) => setCredNewUsername(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-emerald-900/20 text-sm focus:border-[#16834A] outline-none"
                  />
                  <p className="text-[11px] text-[#263B30]/60">
                    {lang === 'bn'
                      ? '৩–৬৪ অক্ষর (ইংরেজি অক্ষর, সংখ্যা, ., _, -, @)'
                      : '3–64 characters (letters, numbers, ., _, -, @)'}
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-[#263B30]">
                      {lang === 'bn' ? 'নতুন পাসওয়ার্ড' : 'New Password'}
                    </label>
                    <div className="relative">
                      <input
                        type={showCredPasswords ? 'text' : 'password'}
                        required
                        minLength={6}
                        maxLength={128}
                        autoComplete="new-password"
                        placeholder={lang === 'bn' ? 'ন্যূনতম ৬ অক্ষর' : 'Minimum 6 chars'}
                        value={credNewPassword}
                        onChange={(e) => setCredNewPassword(e.target.value)}
                        className="w-full px-3.5 py-2.5 pr-10 rounded-lg border border-emerald-900/20 text-sm focus:border-[#16834A] outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowCredPasswords((p) => !p)}
                        aria-label={showCredPasswords ? 'Hide passwords' : 'Show passwords'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#263B30]/60 hover:text-[#16834A] p-1"
                      >
                        {showCredPasswords ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-[#263B30]">
                      {lang === 'bn'
                        ? 'নতুন পাসওয়ার্ড নিশ্চিত করুন'
                        : 'Confirm New Password'}
                    </label>
                    <input
                      type={showCredPasswords ? 'text' : 'password'}
                      required
                      minLength={6}
                      maxLength={128}
                      autoComplete="new-password"
                      value={credConfirmPassword}
                      onChange={(e) => setCredConfirmPassword(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-lg border border-emerald-900/20 text-sm focus:border-[#16834A] outline-none"
                    />
                  </div>
                </div>

                <div className="pt-2 flex justify-end">
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#16834A] text-white text-xs font-semibold hover:bg-[#126B3C] disabled:opacity-60"
                  >
                    <Save className="w-4 h-4" />
                    <span>
                      {saving
                        ? lang === 'bn'
                          ? 'সংরক্ষণ হচ্ছে...'
                          : 'Saving...'
                        : lang === 'bn'
                          ? 'ইউজারনেম ও পাসওয়ার্ড সেভ করুন'
                          : 'Save Username & Password'}
                    </span>
                  </button>
                </div>
              </form>
            )}

            {/* Google RBAC Permanent Admin Shortcut */}
            <div className="bg-white border border-emerald-900/10 rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="text-sm font-bold text-[#263B30]">
                  {lang === 'bn'
                    ? 'Google অ্যাকাউন্ট দিয়ে স্থায়ী নতুন অ্যাডমিন যুক্ত করুন'
                    : 'Grant Permanent Admin via Google Account (RBAC)'}
                </div>
                <p className="text-xs text-[#263B30]/75 leading-relaxed">
                  {lang === 'bn'
                    ? 'ব্যবহারকারী একবার Google দিয়ে লগইন করলে নাগরিক ব্যবস্থাপনা → রোল (RBAC) থেকে এক ক্লিকেই তাকে স্থায়ী অ্যাডমিন বানানো যাবে।'
                    : 'Once a user signs in with Google, promote them to permanent central_admin with one click under Citizen Oversight → Users & Roles.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSection('citizens');
                  setCitizenTab('roles');
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#EAF5EE] text-[#16834A] text-xs font-semibold hover:bg-emerald-100 shrink-0"
              >
                <Users className="w-4 h-4" />
                <span>{lang === 'bn' ? 'রোল (RBAC) খুলুন' : 'Open Users & Roles'}</span>
              </button>
            </div>
          </div>
        )}

        {/* 6. APPLICATION MANAGEMENT */}
        {section === 'applications' && (
          <div className="bg-white border border-emerald-900/10 rounded-2xl p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h1 className="text-xl font-bold text-[#263B30]">
                  {lang === 'bn' ? 'আবেদন ব্যবস্থাপনা ও অনুমোদন' : 'Application Management'}
                </h1>
                <p className="text-xs text-[#263B30]/70 mt-1">
                  {lang === 'bn'
                    ? 'সকল নাগরিক আবেদন পর্যালোচনা, মন্তব্য সংযুক্তি এবং অনুমোদন বা প্রত্যাখ্যান করুন।'
                    : 'Review, annotate, approve, or reject submitted citizen applications.'}
                </p>
              </div>
              <button
                type="button"
                onClick={loadOperationalData}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-emerald-900/15 text-xs font-semibold text-[#263B30] hover:bg-[#EAF5EE]"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>{lang === 'bn' ? 'রিফ্রেশ' : 'Refresh'}</span>
              </button>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex flex-wrap gap-1.5 p-1 bg-[#F7FAF8] border border-emerald-900/10 rounded-xl w-fit">
                {(['all', 'submitted', 'under_review', 'approved', 'rejected'] as const).map(
                  (st) => {
                    const filterLabel =
                      st === 'all'
                        ? lang === 'bn'
                          ? 'সকল'
                          : 'All'
                        : st === 'submitted'
                          ? lang === 'bn'
                            ? 'দাখিলকৃত'
                            : 'Submitted'
                          : st === 'under_review'
                            ? lang === 'bn'
                              ? 'যাচাই চলমান'
                              : 'Under Review'
                            : st === 'approved'
                              ? lang === 'bn'
                                ? 'অনুমোদিত'
                                : 'Approved'
                              : lang === 'bn'
                                ? 'প্রত্যাখ্যাত'
                                : 'Rejected';
                    return (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setAppStatusFilter(st)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                          appStatusFilter === st
                            ? 'bg-[#16834A] text-white'
                            : 'text-[#263B30]/75 hover:text-[#16834A]'
                        }`}
                      >
                        {filterLabel}
                      </button>
                    );
                  }
                )}
              </div>
              <input
                type="text"
                value={appSearch}
                onChange={(e) => setAppSearch(e.target.value)}
                placeholder={lang === 'bn' ? 'ট্র্যাকিং কোড বা নাম...' : 'Search code or applicant...'}
                className="px-3.5 py-2 rounded-lg border border-emerald-900/20 text-xs sm:w-64"
              />
            </div>

            {opsLoading ? (
              <LoadingSkeletonRows count={3} />
            ) : filteredApplications.length === 0 ? (
              <EmptyState
                title={lang === 'bn' ? 'কোনো আবেদন পাওয়া যায়নি' : 'No matching applications'}
                description={
                  lang === 'bn'
                    ? 'অনলাইন আবেদন ফরম থেকে আবেদন জমা হলে তা এখানে প্রদর্শিত হবে।'
                    : 'Submitted applications will appear here for central oversight.'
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
                        {lang === 'bn' ? 'আবেদনকারী ও সেবা' : 'Applicant & Program'}
                      </th>
                      <th className="py-3 pr-4 font-semibold">
                        {lang === 'bn' ? 'অফিস মন্তব্য' : 'Office Remarks'}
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
                    {filteredApplications.map((app) => {
                      const srv = servicesList.find((s) => s.serviceId === app.serviceId);
                      const off = officesList.find((o) => o.officeId === app.officeId);
                      const isExpanded = expandedAppId === app.applicationId;
                      return (
                        <React.Fragment key={app.applicationId}>
                          <tr>
                            <td className="py-3.5 pr-4 align-top">
                              <div className="font-mono text-xs font-bold tabular-nums">
                                {app.trackingCode}
                              </div>
                              <div className="font-mono text-[11px] text-[#263B30]/60 tabular-nums">
                                {app.submittedDateLabel}
                              </div>
                            </td>
                            <td className="py-3.5 pr-4 align-top">
                              <div className="font-semibold text-[#263B30]">
                                {app.applicantName}
                              </div>
                              <div className="text-xs text-[#263B30]/70">
                                {srv ? (lang === 'bn' ? srv.titleBn : srv.titleEn) : app.serviceId}
                              </div>
                              <div className="text-[11px] text-[#263B30]/55">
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
                                      ? 'পূর্ণাঙ্গ ফরম লুকান'
                                      : 'Hide Full Form'
                                    : lang === 'bn'
                                      ? 'পূর্ণাঙ্গ ফরম দেখুন'
                                      : 'View Full Form'}
                                </button>
                              )}
                            </td>
                            <td className="py-3.5 pr-4 align-top min-w-[180px]">
                              <input
                                type="text"
                                maxLength={300}
                                value={appRemarksDraft[app.applicationId] ?? ''}
                                onChange={(e) =>
                                  setAppRemarksDraft((p) => ({
                                    ...p,
                                    [app.applicationId]: e.target.value,
                                  }))
                                }
                                className="w-full px-2.5 py-1.5 rounded-lg border border-emerald-900/20 text-xs"
                              />
                            </td>
                            <td className="py-3.5 pr-4 align-top">
                              <StatusLabel status={app.status} lang={lang} />
                            </td>
                            <td className="py-3.5 text-right align-top">
                              <div className="inline-flex flex-wrap justify-end gap-1">
                                {(['under_review', 'approved', 'rejected'] as const).map((st) => (
                                  <button
                                    key={st}
                                    type="button"
                                    disabled={saving}
                                    onClick={() => handleUpdateApplication(app.applicationId, st)}
                                    className={`px-2 py-1 rounded text-[11px] font-semibold border ${
                                      st === 'approved'
                                        ? 'border-emerald-900/20 bg-[#EAF5EE] text-[#16834A]'
                                        : st === 'rejected'
                                          ? 'border-red-900/20 bg-[#FCE8E8] text-[#991B1B]'
                                          : 'border-amber-900/20 bg-[#FFF3CD] text-[#854D0E]'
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
                                ))}
                              </div>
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

        {/* 7. CITIZEN MANAGEMENT (COMPLAINTS, DOCUMENTS, INQUIRIES, ROLES) */}
        {section === 'citizens' && (
          <div className="bg-white border border-emerald-900/10 rounded-2xl p-6 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <h1 className="text-xl font-bold text-[#263B30]">
                {lang === 'bn' ? 'নাগরিক সেবা, অভিযোগ ও রোল ব্যবস্থাপনা' : 'Citizen Oversight & RBAC'}
              </h1>
              <div className="flex flex-wrap gap-1.5 p-1 bg-[#F7FAF8] border border-emerald-900/10 rounded-xl">
                {[
                  { id: 'complaints', bn: `অভিযোগ (${complaints.length})`, en: `Complaints (${complaints.length})` },
                  { id: 'documents', bn: `নথিপত্র (${documents.length})`, en: `Documents (${documents.length})` },
                  { id: 'inquiries', bn: `যোগাযোগ বার্তা (${inquiries.length})`, en: `Inquiries (${inquiries.length})` },
                  { id: 'roles', bn: 'রোল (RBAC)', en: 'Users & Roles' },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setCitizenTab(tab.id as CitizenTab)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                      citizenTab === tab.id
                        ? 'bg-[#16834A] text-white'
                        : 'text-[#263B30]/75 hover:text-[#16834A]'
                    }`}
                  >
                    {lang === 'bn' ? tab.bn : tab.en}
                  </button>
                ))}
              </div>
            </div>

            {citizenTab === 'complaints' && (
              complaints.length === 0 ? (
                <EmptyState
                  title={lang === 'bn' ? 'কোনো অভিযোগ নেই' : 'No citizen complaints'}
                  description={lang === 'bn' ? 'নাগরিক পোর্টাল থেকে পাঠানো অভিযোগ এখানে দেখা যাবে।' : 'Complaints submitted from the Citizen Dashboard appear here.'}
                />
              ) : (
                <div className="space-y-3">
                  {complaints.map((cmp) => (
                    <div key={cmp.complaintId} className="border border-emerald-900/10 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="space-y-1">
                        <div className="text-xs font-mono text-[#263B30]/60">
                          {cmp.createdDateLabel} · {cmp.officeId}
                        </div>
                        <div className="text-sm font-bold text-[#263B30]">{cmp.subject}</div>
                        <p className="text-xs text-[#263B30]/75">{cmp.description}</p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <StatusLabel status={cmp.status} lang={lang} />
                        {(['in_progress', 'resolved'] as const).map((st) => (
                          <button
                            key={st}
                            type="button"
                            disabled={saving || cmp.status === st}
                            onClick={() => handleUpdateComplaintStatus(cmp.complaintId, st)}
                            className="px-2.5 py-1 rounded border border-emerald-900/15 text-xs font-semibold hover:bg-[#EAF5EE] disabled:opacity-40"
                          >
                            {st === 'in_progress'
                              ? lang === 'bn'
                                ? 'কার্যক্রম চলমান'
                                : 'In Progress'
                              : lang === 'bn'
                                ? 'সমাধান সম্পন্ন'
                                : 'Resolve'}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )
            )}

            {citizenTab === 'documents' && (
              documents.length === 0 ? (
                <EmptyState
                  title={lang === 'bn' ? 'কোনো ডকুমেন্ট নেই' : 'No uploaded document metadata'}
                  description={lang === 'bn' ? 'নাগরিক পোর্টাল থেকে যুক্ত নথিপত্র এখানে যাচাই করা যাবে।' : 'Document references attached by citizens appear here for verification.'}
                />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-emerald-900/10 text-xs text-[#263B30]/65">
                        <th className="py-2.5 pr-4 font-semibold">
                          {lang === 'bn' ? 'ফাইলের নাম' : 'File Name'}
                        </th>
                        <th className="py-2.5 pr-4 font-semibold">
                          {lang === 'bn' ? 'নথির ধরন ও আবেদন' : 'Type & App'}
                        </th>
                        <th className="py-2.5 pr-4 font-semibold">
                          {lang === 'bn' ? 'অবস্থা' : 'Status'}
                        </th>
                        <th className="py-2.5 font-semibold text-right">
                          {lang === 'bn' ? 'কার্যক্রম' : 'Action'}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-emerald-900/10">
                      {documents.map((docItem) => (
                        <tr key={docItem.documentId}>
                          <td className="py-3 pr-4 font-medium">{docItem.fileName}</td>
                          <td className="py-3 pr-4 font-mono text-xs text-[#263B30]/70">
                            {docItem.docType} · {docItem.applicationId}
                          </td>
                          <td className="py-3 pr-4">
                            <StatusLabel status={docItem.verifiedStatus} lang={lang} />
                          </td>
                          <td className="py-3 text-right">
                            <div className="inline-flex gap-1.5">
                              <button
                                type="button"
                                disabled={saving}
                                onClick={() => handleVerifyDocument(docItem.documentId, 'verified')}
                                className="px-2.5 py-1 rounded bg-[#EAF5EE] text-[#16834A] text-xs font-semibold"
                              >
                                {lang === 'bn' ? 'যাচাই করুন' : 'Verify'}
                              </button>
                              <button
                                type="button"
                                disabled={saving}
                                onClick={() => handleVerifyDocument(docItem.documentId, 'rejected')}
                                className="px-2.5 py-1 rounded bg-[#FCE8E8] text-[#991B1B] text-xs font-semibold"
                              >
                                {lang === 'bn' ? 'প্রত্যাখ্যান' : 'Reject'}
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )
            )}

            {citizenTab === 'inquiries' && (
              inquiries.length === 0 ? (
                <EmptyState
                  title={lang === 'bn' ? 'কোনো যোগাযোগ বার্তা নেই' : 'No contact inquiries'}
                  description={lang === 'bn' ? 'যোগাযোগ পাতা থেকে নাগরিকদের পাঠানো বার্তা এখানে সংরক্ষিত হয়।' : 'Messages sent through the public Contact page appear here.'}
                />
              ) : (
                <div className="space-y-3">
                  {inquiries.map((inq) => (
                    <div key={inq.inquiryId} className="border border-emerald-900/10 rounded-xl p-4 flex items-start justify-between gap-4">
                      <div className="space-y-1">
                        <div className="text-xs font-mono text-[#263B30]/60">
                          {inq.createdAt.slice(0, 10)} · {inq.email}
                        </div>
                        <div className="text-sm font-bold text-[#263B30]">{inq.name}</div>
                        <p className="text-xs text-[#263B30]/80">{inq.message}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteInquiry(inq.inquiryId)}
                        aria-label="Delete inquiry"
                        className="p-2 rounded-lg border border-red-900/15 text-[#991B1B] hover:bg-[#FCE8E8]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )
            )}

            {citizenTab === 'roles' && (
              !user || role !== 'central_admin' ? (
                <div className="bg-[#FFF3CD] border border-amber-900/15 rounded-xl p-5 text-xs text-[#263B30]">
                  {lang === 'bn'
                    ? 'ফায়ারস্টোর ব্যবহারকারী তালিকা ও RBAC রোল নিয়ন্ত্রণ করতে Google অ্যাডমিন অ্যাকাউন্ট দিয়েও সাইন-ইন থাকতে হবে।'
                    : 'Sign in with your Google Admin account to read/write Firestore users and RBAC role assignments.'}
                </div>
              ) : (
                <div className="space-y-5">
                  <form onSubmit={handleAssignUserRole} className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end bg-[#F7FAF8] p-4 rounded-xl border border-emerald-900/10">
                    <div className="space-y-1">
                      <label className="block text-xs font-semibold">
                        {lang === 'bn' ? 'ব্যবহারকারী UID' : 'User UID'}
                      </label>
                      <input
                        type="text"
                        required
                        value={roleUidInput}
                        onChange={(e) => setRoleUidInput(e.target.value)}
                        placeholder={lang === 'bn' ? 'Firebase UID দিন' : 'Firebase UID'}
                        className="w-full px-3 py-2 rounded-lg border border-emerald-900/20 text-xs font-mono bg-white"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block text-xs font-semibold">
                        {lang === 'bn' ? 'ভূমিকা (Role)' : 'Role'}
                      </label>
                      <select
                        value={roleSelectInput}
                        onChange={(e) => setRoleSelectInput(e.target.value as UserRole)}
                        className="w-full px-3 py-2 rounded-lg border border-emerald-900/20 text-xs bg-white"
                      >
                        <option value="citizen">{lang === 'bn' ? 'নাগরিক (Citizen)' : 'citizen'}</option>
                        <option value="office_staff">{lang === 'bn' ? 'অফিস কর্মকর্তা (Office Staff)' : 'office_staff'}</option>
                        <option value="researcher">{lang === 'bn' ? 'গবেষক (Researcher)' : 'researcher'}</option>
                        <option value="central_admin">{lang === 'bn' ? 'কেন্দ্রীয় অ্যাডমিন (Central Admin)' : 'central_admin'}</option>
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="block text-xs font-semibold">
                        {lang === 'bn' ? 'নির্ধারিত কার্যালয়' : 'Assigned Office'}
                      </label>
                      <select
                        disabled={roleSelectInput !== 'office_staff'}
                        value={roleOfficeInput}
                        onChange={(e) => setRoleOfficeInput(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-emerald-900/20 text-xs bg-white disabled:opacity-50"
                      >
                        {officesList.map((o) => (
                          <option key={o.officeId} value={o.officeId}>
                            {lang === 'bn' ? o.nameBn : o.nameEn}
                          </option>
                        ))}
                      </select>
                    </div>
                    <button
                      type="submit"
                      disabled={saving}
                      className="px-4 py-2 rounded-lg bg-[#16834A] text-white text-xs font-semibold hover:bg-[#126B3C]"
                    >
                      {lang === 'bn' ? 'রোল নির্ধারণ করুন' : 'Assign Role'}
                    </button>
                  </form>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead>
                        <tr className="border-b border-emerald-900/10 text-xs text-[#263B30]/65">
                          <th className="py-2.5 pr-4 font-semibold">
                            {lang === 'bn' ? 'নাম ও ইমেইল' : 'Name & Email'}
                          </th>
                          <th className="py-2.5 pr-4 font-semibold">UID</th>
                          <th className="py-2.5 pr-4 font-semibold">
                            {lang === 'bn' ? 'অঞ্চল' : 'Region'}
                          </th>
                          <th className="py-2.5 pr-4 font-semibold">
                            {lang === 'bn' ? 'নির্ধারিত রোল' : 'Assigned Role'}
                          </th>
                          <th className="py-2.5 font-semibold text-right">
                            {lang === 'bn' ? 'দ্রুত পদক্ষেপ' : 'Quick Action'}
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-emerald-900/10">
                        {usersList.map((u) => {
                          const assigned = rolesMap[u.uid];
                          const isProtectedSafix = isProtectedSafixUser(u);
                          const isCentralAdmin =
                            assigned?.role === 'central_admin' ||
                            isProtectedSafix;
                          const isSelf = u.uid === user?.uid;
                          const pendingAction =
                            confirmRbacAction?.uid === u.uid ? confirmRbacAction.action : null;
                          return (
                            <tr key={u.uid}>
                              <td className="py-3 pr-4">
                                <div className="font-medium text-[#263B30] flex items-center gap-1.5">
                                  <span>{u.displayName}</span>
                                  {isProtectedSafix && (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#EAF5EE] text-[#16834A] text-[10px] font-bold">
                                      <ShieldCheck className="w-3 h-3" />
                                      {lang === 'bn' ? 'সুরক্ষিত' : 'Protected'}
                                    </span>
                                  )}
                                </div>
                                {u.email && (
                                  <div className="text-xs font-mono text-[#263B30]/65">
                                    {u.email}
                                  </div>
                                )}
                              </td>
                              <td className="py-3 pr-4 font-mono text-xs text-[#263B30]/70">
                                <button
                                  type="button"
                                  onClick={() => setRoleUidInput(u.uid)}
                                  className="hover:text-[#16834A] hover:underline"
                                >
                                  {u.uid}
                                </button>
                              </td>
                              <td className="py-3 pr-4 text-xs">{u.division} / {u.district}</td>
                              <td className="py-3 pr-4 font-mono text-xs font-semibold text-[#16834A]">
                                {isCentralAdmin
                                  ? 'central_admin'
                                  : assigned
                                    ? `${assigned.role}${assigned.officeId ? ` (${assigned.officeId})` : ''}`
                                    : 'citizen'}
                              </td>
                              <td className="py-3 text-right whitespace-nowrap">
                                {isProtectedSafix ? (
                                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#EAF5EE] text-[#16834A] text-[11px] font-semibold">
                                    <ShieldCheck className="w-3.5 h-3.5" />
                                    <span>
                                      {lang === 'bn' ? 'স্থায়ী মূল অ্যাডমিন' : 'Primary Admin (Locked)'}
                                    </span>
                                  </span>
                                ) : pendingAction ? (
                                  <div className="inline-flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      disabled={saving}
                                      onClick={() =>
                                        pendingAction === 'delete'
                                          ? handleDeleteRbacUser(u)
                                          : handleRemoveAdminOrRole(u)
                                      }
                                      className="px-2.5 py-1 rounded-lg bg-[#991B1B] text-white text-xs font-semibold hover:bg-red-800 disabled:opacity-50"
                                    >
                                      {lang === 'bn' ? 'নিশ্চিত মুছুন' : 'Confirm'}
                                    </button>
                                    <button
                                      type="button"
                                      disabled={saving}
                                      onClick={() => setConfirmRbacAction(null)}
                                      className="px-2.5 py-1 rounded-lg border border-emerald-900/15 text-xs font-semibold text-[#263B30]"
                                    >
                                      {lang === 'bn' ? 'বাতিল' : 'Cancel'}
                                    </button>
                                  </div>
                                ) : (
                                  <div className="inline-flex items-center justify-end gap-1.5">
                                    {!isCentralAdmin ? (
                                      <button
                                        type="button"
                                        disabled={saving}
                                        onClick={() =>
                                          handleQuickMakeAdmin(u.uid, u.email || u.displayName)
                                        }
                                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#EAF5EE] text-[#16834A] text-xs font-semibold hover:bg-emerald-100 disabled:opacity-50"
                                      >
                                        <UserPlus className="w-3.5 h-3.5" />
                                        <span>{lang === 'bn' ? 'অ্যাডমিন বানান' : 'Make Admin'}</span>
                                      </button>
                                    ) : isSelf ? (
                                      <span className="text-[11px] font-semibold text-[#16834A] px-2 py-0.5 rounded bg-[#EAF5EE]">
                                        {lang === 'bn' ? 'বর্তমান অ্যাকাউন্ট' : 'Current Account'}
                                      </span>
                                    ) : (
                                      <button
                                        type="button"
                                        disabled={saving}
                                        onClick={() =>
                                          setConfirmRbacAction({ uid: u.uid, action: 'demote' })
                                        }
                                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-amber-900/20 text-[#854D0E] bg-[#FFFBEB] text-xs font-semibold hover:bg-amber-100 disabled:opacity-50"
                                      >
                                        <span>{lang === 'bn' ? 'অ্যাডমিন সরান' : 'Remove Admin'}</span>
                                      </button>
                                    )}
                                    {!isCentralAdmin && assigned && assigned.role !== 'citizen' && (
                                      <button
                                        type="button"
                                        disabled={saving}
                                        onClick={() =>
                                          setConfirmRbacAction({ uid: u.uid, action: 'demote' })
                                        }
                                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-amber-900/20 text-[#854D0E] bg-[#FFFBEB] text-xs font-semibold hover:bg-amber-100 disabled:opacity-50"
                                      >
                                        <span>{lang === 'bn' ? 'রোল সরান' : 'Clear Role'}</span>
                                      </button>
                                    )}
                                    {!isSelf && (
                                      <button
                                        type="button"
                                        disabled={saving}
                                        onClick={() =>
                                          setConfirmRbacAction({ uid: u.uid, action: 'delete' })
                                        }
                                        aria-label={`Delete ${u.displayName}`}
                                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-red-900/15 text-[#991B1B] text-xs font-semibold hover:bg-[#FCE8E8] disabled:opacity-50"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                        <span>{lang === 'bn' ? 'ডিলিট' : 'Delete'}</span>
                                      </button>
                                    )}
                                  </div>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )
            )}
          </div>
        )}

        {/* 8. REPORTS & EXPORT */}
        {section === 'reports' && (
          <div className="bg-white border border-emerald-900/10 rounded-2xl p-6 sm:p-8 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h1 className="text-xl font-bold text-[#263B30]">
                  {lang === 'bn' ? 'কেন্দ্রীয় সার্বিক প্রতিবেদন ও CSV রপ্তানি' : 'Central Reports & CSV Export'}
                </h1>
                <p className="text-xs text-[#263B30]/75 mt-1">
                  {lang === 'bn'
                    ? 'সকল আবেদন, অভিযোগ এবং নথি যাচাইয়ের রিয়েল-টাইম পরিসংখ্যান ও ডাউনলোড।'
                    : 'Live operational summary across applications, grievances, and verification queues.'}
                </p>
              </div>
              <button
                type="button"
                onClick={handleExportAdminCsv}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#16834A] text-white text-xs font-semibold hover:bg-[#126B3C]"
              >
                <Download className="w-4 h-4" />
                <span>{lang === 'bn' ? 'আবেদন CSV ডাউনলোড' : 'Download Applications CSV'}</span>
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              {[
                {
                  labelBn: 'মোট আবেদন',
                  labelEn: 'Total Applications',
                  val: applications.length,
                },
                {
                  labelBn: 'অনুমোদিত আবেদন',
                  labelEn: 'Approved',
                  val: applications.filter((a) => a.status === 'approved').length,
                },
                {
                  labelBn: 'নিষ্পত্তিকৃত অভিযোগ',
                  labelEn: 'Resolved Complaints',
                  val: complaints.filter((c) => c.status === 'resolved').length,
                },
                {
                  labelBn: 'যাচাইকৃত নথিপত্র',
                  labelEn: 'Verified Documents',
                  val: documents.filter((d) => d.verifiedStatus === 'verified').length,
                },
              ].map((card) => (
                <div key={card.labelEn} className="bg-[#EAF5EE]/60 border border-emerald-900/10 rounded-xl p-4">
                  <div className="text-2xl font-bold text-[#16834A] tabular-nums">{card.val}</div>
                  <div className="text-xs font-semibold text-[#263B30] mt-1">
                    {lang === 'bn' ? card.labelBn : card.labelEn}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {section === 'settings' && (
          <div className="bg-white border border-emerald-900/10 rounded-2xl p-6 sm:p-8 space-y-5">
            <h1 className="text-xl font-bold text-[#263B30]">
              {lang === 'bn' ? 'সিস্টেম ও ফায়ারবেস আর্কিটেকচার' : 'System & Firebase Architecture'}
            </h1>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div className="bg-[#F7FAF8] border border-emerald-900/10 rounded-xl p-4">
                <div className="text-xs text-[#263B30]/60">Project ID</div>
                <div className="font-mono font-semibold text-[#263B30] mt-1">
                  {firebaseArchitectureReadiness.projectId}
                </div>
              </div>
              <div className="bg-[#F7FAF8] border border-emerald-900/10 rounded-xl p-4">
                <div className="text-xs text-[#263B30]/60">Firestore Database ID</div>
                <div className="font-mono font-semibold text-[#263B30] mt-1">
                  {firebaseArchitectureReadiness.databaseId}
                </div>
              </div>
            </div>
            <div className="pt-2">
              <button
                type="button"
                onClick={() => setSection('credentials')}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-emerald-900/15 text-xs font-semibold text-[#16834A] hover:bg-[#EAF5EE]"
              >
                <KeyRound className="w-4 h-4" />
                <span>
                  {lang === 'bn'
                    ? 'অ্যাডমিন ইউজারনেম ও পাসওয়ার্ড পরিবর্তন করুন'
                    : 'Manage Admin Username & Password'}
                </span>
              </button>
            </div>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
