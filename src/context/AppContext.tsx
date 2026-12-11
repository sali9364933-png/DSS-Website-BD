import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  testFirestoreConnection,
  handleFirestoreError,
  isFirestoreOfflineError,
  OperationType,
} from '../lib/firebase';
import {
  DssOffice,
  DssService,
  Language,
  PublicNotice,
  SiteContactInfo,
  SiteContentDocument,
  StatisticsSummary,
  UserRole,
} from '../types/dss';
import { TRANSLATIONS } from '../i18n/translations';
import { DEFAULT_SITE_CONTENT } from '../data/defaultSiteContent';
import { DEMO_NOTICES, DEMO_OFFICES, DEMO_SERVICES, DEMO_STATISTICS } from '../data/demoData';
import { parseApiResult, parseJsonResponse } from '../lib/http';

const BOOTSTRAPPED_ADMIN_EMAIL = 'safix532@gmail.com';

function localizeAdminAuthError(message: string, lang: Language): string {
  if (lang !== 'bn') return message;
  const lower = message.toLowerCase();
  if (lower.includes('invalid username or password')) {
    return 'ইউজারনেম অথবা পাসওয়ার্ড সঠিক নয়। অনুগ্রহ করে সঠিকভাবে টাইপ করুন বা Google দিয়ে সাইন-ইন করে রিসেট করুন।';
  }
  if (lower.includes('username and password are required')) {
    return 'ইউজারনেম এবং পাসওয়ার্ড উভয়ই লিখুন।';
  }
  if (lower.includes('current password is required')) {
    return 'ইউজারনেম ও পাসওয়ার্ড পরিবর্তনের জন্য বর্তমান পাসওয়ার্ড দিন।';
  }
  if (lower.includes('current password is incorrect')) {
    return 'বর্তমান পাসওয়ার্ডটি সঠিক নয়।';
  }
  if (lower.includes('current credentials not found')) {
    return 'বর্তমান অ্যাডমিন লগইন তথ্য পাওয়া যায়নি।';
  }
  if (lower.includes('username must be 3-64')) {
    return 'ইউজারনেম ৩ থেকে ৬৪ অক্ষরের হতে হবে (ইংরেজি অক্ষর, সংখ্যা, ., _, -, @)।';
  }
  if (lower.includes('password must be between 6 and 128')) {
    return 'পাসওয়ার্ড কমপক্ষে ৬ থেকে ১২৮ অক্ষরের হতে হবে।';
  }
  if (lower.includes('too many login attempts') || lower.includes('too many requests')) {
    return 'অনেকবার ভুল চেষ্টা করা হয়েছে। অনুগ্রহ করে কিছুক্ষণ পর আবার চেষ্টা করুন।';
  }
  if (lower.includes('environment secrets')) {
    return 'সার্ভারের এনভায়রনমেন্ট সেটিংস থেকে অ্যাডমিন তথ্য নির্ধারিত রয়েছে। নির্ধারিত তথ্য বা Google সাইন-ইন ব্যবহার করুন।';
  }
  if (lower.includes('already configured')) {
    return 'অ্যাডমিন ইউজারনেম ও পাসওয়ার্ড আগেই সেট করা আছে। পরিবর্তন করতে অ্যাডমিন প্যানেলে লগইন করুন।';
  }
  if (lower.includes('not been set up yet')) {
    return 'অ্যাডমিন ইউজারনেম ও পাসওয়ার্ড এখনো সেট করা হয়নি। প্রথমে সেটআপ সম্পন্ন করুন।';
  }
  if (lower.includes('unauthorized') || lower.includes('central admin privileges required')) {
    return 'অ্যাডমিন অনুমোদন পাওয়া যায়নি। অনুগ্রহ করে পুনরায় লগইন করুন।';
  }
  if (lower.includes('session expired')) {
    return 'অ্যাডমিন সেশনের মেয়াদ শেষ হয়েছে। অনুগ্রহ করে পুনরায় লগইন করুন।';
  }
  if (lower.includes('admin username already exists')) {
    return 'এই ইউজারনেমটি দিয়ে আগে থেকেই একটি অ্যাডমিন অ্যাকাউন্ট রয়েছে।';
  }
  if (lower.includes('cannot remove the last remaining admin')) {
    return 'সর্বশেষ সক্রিয় অ্যাডমিন অ্যাকাউন্টটি মুছে ফেলা যাবে না।';
  }
  if (lower.includes('protected primary admin')) {
    return 'মূল অ্যাডমিন "safix" সুরক্ষিত—এটি কখনোই মুছে ফেলা বা বাদ দেওয়া যাবে না।';
  }
  if (lower.includes('failed to add admin account')) {
    return 'নতুন অ্যাডমিন অ্যাকাউন্ট যুক্ত করা যায়নি।';
  }
  if (lower.includes('api endpoint not found') || lower.includes('(404)')) {
    return 'সার্ভারের অ্যাডমিন API রুট পাওয়া যায়নি (404)। অনুগ্রহ করে সর্বশেষ কোডসহ সাইটটি পুনরায় ডিপ্লয় করুন।';
  }
  if (
    lower.includes('server error') ||
    lower.includes('unexpected token') ||
    lower.includes('not valid json')
  ) {
    return 'সার্ভার থেকে সঠিক তথ্য পাওয়া যায়নি। অনুগ্রহ করে কিছুক্ষণ পর আবার চেষ্টা করুন।';
  }
  return message;
}

export interface AdminSession {
  token: string;
  username: string;
  expiresAt: number;
}

export interface AdminAuthStatus {
  configured: boolean;
  setupRequired: boolean;
  envConfigured: boolean;
  usingEnvBootstrap?: boolean;
  serverless?: boolean;
  username: string | null;
  usernames?: string[];
}

interface AppContextValue {
  lang: Language;
  setLang: (lang: Language) => void;
  t: (typeof TRANSLATIONS)['bn'];
  siteContent: SiteContentDocument;
  setSiteContentState: React.Dispatch<React.SetStateAction<SiteContentDocument>>;
  contactInfo: SiteContactInfo;
  servicesList: DssService[];
  setServicesListState: React.Dispatch<React.SetStateAction<DssService[]>>;
  officesList: DssOffice[];
  setOfficesListState: React.Dispatch<React.SetStateAction<DssOffice[]>>;
  noticesList: PublicNotice[];
  setNoticesListState: React.Dispatch<React.SetStateAction<PublicNotice[]>>;
  statisticsList: StatisticsSummary[];
  setStatisticsListState: React.Dispatch<React.SetStateAction<StatisticsSummary[]>>;
  refreshPublicCatalog: () => Promise<void>;
  user: User | null;
  authReady: boolean;
  role: UserRole;
  assignedOfficeId: string | null;
  authBusy: boolean;
  authError: string | null;
  setAuthError: React.Dispatch<React.SetStateAction<string | null>>;
  signInWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  adminSession: AdminSession | null;
  invalidateAdminSession: (message?: string) => void;
  adminAuthStatus: AdminAuthStatus | null;
  refreshAdminAuthStatus: () => Promise<void>;
  setupAdminCredentials: (
    username: string,
    password: string
  ) => Promise<{ serverless?: boolean }>;
  loginAdminWithPassword: (username: string, password: string) => Promise<void>;
  updateAdminCredentials: (payload: {
    currentPassword?: string;
    newUsername: string;
    newPassword: string;
  }) => Promise<{ serverless?: boolean; usernames?: string[] }>;
  addAdminAccount: (
    username: string,
    password: string
  ) => Promise<{ username: string; usernames: string[]; serverless?: boolean }>;
  removeAdminAccount: (
    username: string
  ) => Promise<{ usernames: string[]; serverless?: boolean }>;
  getAdminAuthHeaders: () => Promise<Record<string, string>>;
  getUserAuthHeaders: () => Promise<Record<string, string>>;
  isAdmin: boolean;
  isOfficeStaff: boolean;
  isResearcher: boolean;
}

const AppContext = createContext<AppContextValue | undefined>(undefined);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Language>(() => {
    const saved = localStorage.getItem('dss_lang');
    return saved === 'en' ? 'en' : 'bn';
  });
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [role, setRole] = useState<UserRole>('citizen');
  const [assignedOfficeId, setAssignedOfficeId] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  // Admin Bearer session kept strictly in React memory (never persisted to localStorage/sessionStorage)
  const [adminSession, setAdminSession] = useState<AdminSession | null>(null);
  const [adminAuthStatus, setAdminAuthStatus] = useState<AdminAuthStatus | null>(null);

  const [siteContent, setSiteContent] = useState<SiteContentDocument>(DEFAULT_SITE_CONTENT);
  const [servicesList, setServicesList] = useState<DssService[]>(DEMO_SERVICES);
  const [officesList, setOfficesList] = useState<DssOffice[]>(DEMO_OFFICES);
  const [noticesList, setNoticesList] = useState<PublicNotice[]>(DEMO_NOTICES);
  const [statisticsList, setStatisticsList] = useState<StatisticsSummary[]>(DEMO_STATISTICS);
  const siteContentUpdatedAtRef = useRef<number>(0);

  const parseUpdatedAtMs = (raw: unknown): number => {
    if (!raw) return 0;
    if (typeof raw === 'object' && raw !== null && 'toMillis' in raw && typeof (raw as { toMillis?: () => number }).toMillis === 'function') {
      return (raw as { toMillis: () => number }).toMillis();
    }
    if (typeof raw === 'string') {
      const parsed = Date.parse(raw);
      return Number.isNaN(parsed) ? 0 : parsed;
    }
    if (typeof raw === 'number') return raw;
    return 0;
  };

  const applySiteContentIfNewer = useCallback((data: Partial<SiteContentDocument>) => {
    const incomingMs = parseUpdatedAtMs(data.updatedAt);
    if (incomingMs > 0 && siteContentUpdatedAtRef.current > incomingMs) {
      return;
    }
    if (incomingMs > 0) {
      siteContentUpdatedAtRef.current = incomingMs;
    }
    const rawContact = {
      ...DEFAULT_SITE_CONTENT.contact,
      ...(data.contact || {}),
    };
    const cleanContact = {
      ...rawContact,
      phone: rawContact.phone.replace(/\s*\(Demo\)$/i, '').trim(),
      email:
        rawContact.email === 'proposal-demo@safix-agency.example'
          ? DEFAULT_SITE_CONTENT.contact.email
          : rawContact.email,
      addressBn:
        rawContact.addressBn === 'সাফিক্স ডিজিটাল এজেন্সি — প্রদর্শনী প্রকল্প ডেস্ক, ঢাকা'
          ? DEFAULT_SITE_CONTENT.contact.addressBn
          : rawContact.addressBn,
      addressEn:
        rawContact.addressEn === 'SAFIX Digital Agency — Proposal Demonstration Desk, Dhaka'
          ? DEFAULT_SITE_CONTENT.contact.addressEn
          : rawContact.addressEn,
    };

    const rawBn = {
      ...DEFAULT_SITE_CONTENT.bn,
      ...(data.bn || {}),
    };
    const rawEn = {
      ...DEFAULT_SITE_CONTENT.en,
      ...(data.en || {}),
    };

    setSiteContent({
      docId: 'main',
      updatedBy: data.updatedBy || 'admin',
      updatedAt: data.updatedAt,
      contact: cleanContact,
      bn: {
        ...rawBn,
        heroEyebrow:
          rawBn.heroEyebrow === 'ডিজিটাল সামাজিক সুরক্ষা রূপান্তর প্রস্তাবনা'
            ? DEFAULT_SITE_CONTENT.bn.heroEyebrow
            : rawBn.heroEyebrow,
        heroSubtitle:
          rawBn.heroSubtitle.includes('প্ল্যাটফর্মের প্রদর্শনী')
            ? DEFAULT_SITE_CONTENT.bn.heroSubtitle
            : rawBn.heroSubtitle,
        footerNotice:
          rawBn.footerNotice.includes('ডেমো')
            ? DEFAULT_SITE_CONTENT.bn.footerNotice
            : rawBn.footerNotice,
        footerCopyright:
          rawBn.footerCopyright === '© ২০২৬ SAFIX Digital Agency — প্রস্তাবনা ও প্রদর্শনী প্রকল্প'
            ? DEFAULT_SITE_CONTENT.bn.footerCopyright
            : rawBn.footerCopyright,
        metrics:
          Array.isArray(data.bn?.metrics) && data.bn.metrics.length > 0
            ? data.bn.metrics
            : DEFAULT_SITE_CONTENT.bn.metrics,
        emergencyHelplines:
          Array.isArray(data.bn?.emergencyHelplines) && data.bn.emergencyHelplines.length > 0
            ? data.bn.emergencyHelplines
            : DEFAULT_SITE_CONTENT.bn.emergencyHelplines,
      },
      en: {
        ...rawEn,
        footerCopyright:
          rawEn.footerCopyright === '© 2026 SAFIX Digital Agency — Independent Proposal Demo'
            ? DEFAULT_SITE_CONTENT.en.footerCopyright
            : rawEn.footerCopyright,
        metrics:
          Array.isArray(data.en?.metrics) && data.en.metrics.length > 0
            ? data.en.metrics
            : DEFAULT_SITE_CONTENT.en.metrics,
        emergencyHelplines:
          Array.isArray(data.en?.emergencyHelplines) && data.en.emergencyHelplines.length > 0
            ? data.en.emergencyHelplines
            : DEFAULT_SITE_CONTENT.en.emergencyHelplines,
      },
      media: {
        brandLogoUrl:
          typeof data.media?.brandLogoUrl === 'string'
            ? data.media.brandLogoUrl
            : DEFAULT_SITE_CONTENT.media.brandLogoUrl,
        heroImageUrl:
          typeof data.media?.heroImageUrl === 'string'
            ? data.media.heroImageUrl
            : DEFAULT_SITE_CONTENT.media.heroImageUrl,
        elderlyImageUrl:
          typeof data.media?.elderlyImageUrl === 'string'
            ? data.media.elderlyImageUrl
            : DEFAULT_SITE_CONTENT.media.elderlyImageUrl,
        digitalImageUrl:
          typeof data.media?.digitalImageUrl === 'string'
            ? data.media.digitalImageUrl
            : DEFAULT_SITE_CONTENT.media.digitalImageUrl,
        officerAvatarUrl:
          typeof data.media?.officerAvatarUrl === 'string'
            ? data.media.officerAvatarUrl
            : DEFAULT_SITE_CONTENT.media.officerAvatarUrl,
        newsEvents: Array.isArray(data.media?.newsEvents)
          ? data.media.newsEvents
          : DEFAULT_SITE_CONTENT.media.newsEvents,
        galleryItems: Array.isArray(data.media?.galleryItems)
          ? data.media.galleryItems
          : DEFAULT_SITE_CONTENT.media.galleryItems,
        noticeBanners: Array.isArray(data.media?.noticeBanners)
          ? data.media.noticeBanners
          : DEFAULT_SITE_CONTENT.media.noticeBanners,
        leadershipOfficials: Array.isArray(data.media?.leadershipOfficials)
          ? data.media.leadershipOfficials
          : DEFAULT_SITE_CONTENT.media.leadershipOfficials,
      },
    });
  }, []);

  const setSiteContentState: React.Dispatch<React.SetStateAction<SiteContentDocument>> = useCallback(
    (updater) => {
      setSiteContent((prev) => {
        const next = typeof updater === 'function' ? updater(prev) : updater;
        const ms = parseUpdatedAtMs(next.updatedAt) || Date.now();
        siteContentUpdatedAtRef.current = Math.max(siteContentUpdatedAtRef.current, ms);
        return next;
      });
    },
    []
  );

  const setLang = (nextLang: Language) => {
    setLangState(nextLang);
    localStorage.setItem('dss_lang', nextLang);
    document.documentElement.lang = nextLang;
  };

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  useEffect(() => {
    if (!adminSession) return;
    const expiredMsg =
      lang === 'bn'
        ? 'অ্যাডমিন সেশনের মেয়াদ শেষ হয়েছে। অনুগ্রহ করে আবার সাইন-ইন করুন।'
        : 'Admin session expired. Please sign in again.';
    const remainingMs = adminSession.expiresAt - Date.now();
    if (remainingMs <= 0) {
      setAdminSession(null);
      setAuthError(expiredMsg);
      return;
    }
    const timer = window.setTimeout(() => {
      setAdminSession(null);
      setAuthError(expiredMsg);
    }, remainingMs);
    return () => window.clearTimeout(timer);
  }, [adminSession, lang]);

  const invalidateAdminSession = useCallback((message?: string) => {
    setAdminSession(null);
    if (message) {
      setAuthError(message);
    }
  }, []);

  // Real-time listener on single public CMS document /siteContent/main when authenticated
  useEffect(() => {
    if (!authReady || !user) return;
    const unsub = onSnapshot(
      doc(db, 'siteContent', 'main'),
      (snap) => {
        if (snap.exists()) {
          applySiteContentIfNewer(snap.data() as Partial<SiteContentDocument>);
        }
      },
      () => {
        // Fallback silently to DEFAULT_SITE_CONTENT / server CMS if document unavailable
      }
    );
    return () => unsub();
  }, [authReady, user, applySiteContentIfNewer]);

  const refreshAdminAuthStatus = useCallback(async () => {
    try {
      const [statusResp, sessionResp] = await Promise.all([
        fetch('/api/admin-auth/status', { credentials: 'same-origin' }),
        fetch('/api/admin-auth/session', { credentials: 'same-origin' }).catch(() => null),
      ]);
      if (statusResp.ok) {
        const status = await parseJsonResponse<AdminAuthStatus>(statusResp);
        if (status) {
          setAdminAuthStatus(status);
        }
      }
      if (sessionResp && sessionResp.ok) {
        const sessionData = await parseJsonResponse<{
          authenticated?: boolean;
          username?: string;
          expiresAt?: number;
        }>(sessionResp);
        if (
          sessionData?.authenticated &&
          typeof sessionData.username === 'string' &&
          typeof sessionData.expiresAt === 'number' &&
          sessionData.expiresAt > Date.now()
        ) {
          setAdminSession((prev) => {
            if (
              prev &&
              prev.token !== 'cookie' &&
              prev.expiresAt > Date.now() &&
              prev.username.toLowerCase() === sessionData.username!.toLowerCase()
            ) {
              return prev;
            }
            return {
              token: 'cookie',
              username: sessionData.username!,
              expiresAt: sessionData.expiresAt!,
            };
          });
        } else if (sessionData?.authenticated === false) {
          setAdminSession((prev) => (prev?.token === 'cookie' ? null : prev));
        }
      }
    } catch {
      // Ignore if status endpoint is temporarily unreachable
    }
  }, []);

  const refreshServerCms = useCallback(async () => {
    try {
      const resp = await fetch('/api/cms/state', { credentials: 'same-origin' });
      if (!resp.ok) return;
      const data = await parseJsonResponse<{
        siteContent?: Partial<SiteContentDocument>;
        services?: DssService[];
        offices?: DssOffice[];
        notices?: PublicNotice[];
        statistics?: StatisticsSummary[];
      }>(resp);
      if (!data) return;
      if (data.siteContent) {
        applySiteContentIfNewer(data.siteContent);
      }
      if (Array.isArray(data.services) && data.services.length > 0) {
        setServicesList(data.services);
      }
      if (Array.isArray(data.offices) && data.offices.length > 0) {
        setOfficesList(data.offices);
      }
      if (Array.isArray(data.notices) && data.notices.length > 0) {
        setNoticesList(data.notices);
      }
      if (Array.isArray(data.statistics) && data.statistics.length > 0) {
        setStatisticsList((prev) => {
          const map = new Map<string, StatisticsSummary>();
          (prev.length > 0 ? prev : DEMO_STATISTICS).forEach((s) => map.set(s.statId, s));
          data.statistics!.forEach((s) => {
            if (!s || !s.statId) return;
            const totalApplications = Math.max(0, Math.round(Number(s.totalApplications) || 0));
            const activeBeneficiaries = Math.max(0, Math.round(Number(s.activeBeneficiaries) || 0));
            const pct =
              totalApplications > 0 ? Math.round((activeBeneficiaries / totalApplications) * 100) : 0;
            map.set(s.statId, {
              ...s,
              totalApplications,
              activeBeneficiaries,
              coverageRateLabel: `${pct}%`,
            });
          });
          return Array.from(map.values());
        });
      }
    } catch {
      // Ignore if server CMS state is empty
    }
  }, [applySiteContentIfNewer]);

  const refreshPublicCatalog = useCallback(async () => {
    const serverCmsPromise = refreshServerCms();
    try {
      const [srvSnap, offSnap, notSnap, statSnap] = await Promise.all([
        getDocs(query(collection(db, 'services'), limit(50))),
        getDocs(query(collection(db, 'offices'), where('isActive', '==', true), limit(50))),
        getDocs(query(collection(db, 'notices'), where('published', '==', true), limit(50))),
        getDocs(query(collection(db, 'statistics'), limit(30))),
      ]);

      if (!srvSnap.empty) {
        setServicesList(
          srvSnap.docs.map((d) => {
            const x = d.data();
            return {
              serviceId: x.serviceId,
              titleBn: x.titleBn,
              titleEn: x.titleEn,
              category: x.category,
              summaryBn: x.summaryBn,
              summaryEn: x.summaryEn,
              eligibilityBn: x.eligibilityBn || '',
              eligibilityEn: x.eligibilityEn || '',
              isOnlineEnabled: Boolean(x.isOnlineEnabled),
            };
          })
        );
      }

      if (!offSnap.empty) {
        setOfficesList(
          offSnap.docs.map((d) => {
            const x = d.data();
            return {
              officeId: x.officeId,
              nameBn: x.nameBn,
              nameEn: String(x.nameEn || '').replace(/\s*\(Demo(?:\s+HQ)?\)$/i, (m) =>
                m.toLowerCase().includes('hq') ? ' (HQ)' : ''
              ),
              level: x.level,
              division: x.division,
              district: x.district,
              demoPhone: String(x.demoPhone || '').replace(/\s*\(Demo\)$/i, ''),
              demoEmail: x.demoEmail || '',
              isActive: Boolean(x.isActive),
            };
          })
        );
      }

      if (!notSnap.empty) {
        setNoticesList(
          notSnap.docs.map((d) => {
            const x = d.data();
            return {
              noticeId: x.noticeId,
              titleBn: x.titleBn,
              titleEn: x.titleEn,
              summaryBn: x.summaryBn || '',
              summaryEn: x.summaryEn || '',
              category: x.category,
              priority: x.priority,
              published: Boolean(x.published),
              publishedDate: x.publishedDate,
              authorUid: x.authorUid,
            };
          })
        );
      }

      if (!statSnap.empty) {
        const fsStats: StatisticsSummary[] = statSnap.docs.map((d) => {
          const x = d.data();
          const totalApplications = Math.max(0, Math.round(Number(x.totalApplications || 0)));
          const activeBeneficiaries = Math.max(0, Math.round(Number(x.activeBeneficiaries || 0)));
          const pct =
            totalApplications > 0 ? Math.round((activeBeneficiaries / totalApplications) * 100) : 0;
          return {
            statId: x.statId,
            scope: x.scope,
            regionNameBn: x.regionNameBn,
            regionNameEn: String(x.regionNameEn || '').replace(/\s*\(Demo\)$/i, ''),
            totalApplications,
            activeBeneficiaries,
            coverageRateLabel: `${pct}%`,
          };
        });
        const map = new Map<string, StatisticsSummary>();
        DEMO_STATISTICS.forEach((s) => map.set(s.statId, s));
        fsStats.forEach((s) => map.set(s.statId, s));
        setStatisticsList(Array.from(map.values()));
      }
    } catch {
      // Keep default/server catalog if Firestore collections are not seeded yet
    }
    await serverCmsPromise;
  }, [refreshServerCms]);

  useEffect(() => {
    testFirestoreConnection();
    refreshPublicCatalog();
    refreshAdminAuthStatus();

    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      if (!firebaseUser) {
        setRole('citizen');
        setAssignedOfficeId(null);
        setAuthReady(true);
        return;
      }

      try {
        let resolvedRole: UserRole = 'citizen';
        let resolvedOffice: string | null = null;

        if (
          firebaseUser.emailVerified &&
          firebaseUser.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL
        ) {
          resolvedRole = 'central_admin';
        } else {
          try {
            const roleSnap = await getDoc(doc(db, 'roles', firebaseUser.uid));
            if (roleSnap.exists()) {
              const data = roleSnap.data();
              if (
                data.role === 'central_admin' ||
                data.role === 'office_staff' ||
                data.role === 'researcher' ||
                data.role === 'citizen'
              ) {
                resolvedRole = data.role;
              }
              if (typeof data.officeId === 'string') {
                resolvedOffice = data.officeId;
              }
            }
          } catch (roleErr) {
            if (!isFirestoreOfflineError(roleErr)) {
              console.warn('Role lookup skipped:', roleErr);
            }
          }
        }

        // Commit resolved role immediately so offline profile reads never downgrade bootstrapped admins
        setRole(resolvedRole);
        setAssignedOfficeId(resolvedOffice);

        if (firebaseUser.emailVerified) {
          try {
            const userRef = doc(db, 'users', firebaseUser.uid);
            const userSnap = await getDoc(userRef);
            if (!userSnap.exists()) {
              const safeName = (firebaseUser.displayName || 'Citizen User').slice(0, 100);
              try {
                await setDoc(userRef, {
                  uid: firebaseUser.uid,
                  displayName: safeName.length >= 2 ? safeName : 'Citizen User',
                  preferredLang: lang,
                  division: 'Dhaka',
                  district: 'Dhaka',
                  createdAt: serverTimestamp(),
                  updatedAt: serverTimestamp(),
                });
              } catch (err) {
                if (!isFirestoreOfflineError(err)) {
                  handleFirestoreError(err, OperationType.WRITE, `users/${firebaseUser.uid}`);
                }
              }
            }

            if (firebaseUser.email) {
              const privateRef = doc(db, 'users', firebaseUser.uid, 'private', 'details');
              const privateSnap = await getDoc(privateRef);
              if (!privateSnap.exists()) {
                try {
                  await setDoc(privateRef, {
                    uid: firebaseUser.uid,
                    email: firebaseUser.email.slice(0, 150),
                    updatedAt: serverTimestamp(),
                  });
                } catch (err) {
                  if (!isFirestoreOfflineError(err)) {
                    handleFirestoreError(
                      err,
                      OperationType.WRITE,
                      `users/${firebaseUser.uid}/private/details`
                    );
                  }
                }
              }
            }
          } catch (profileErr) {
            if (!isFirestoreOfflineError(profileErr)) {
              console.warn('Profile initialization skipped:', profileErr);
            }
          }
        }
      } catch (err) {
        if (!isFirestoreOfflineError(err)) {
          console.error('Role/Profile initialization error:', err);
        }
      } finally {
        setAuthReady(true);
      }
    });

    return () => unsubscribe();
  }, [refreshPublicCatalog, refreshAdminAuthStatus]);

  const mergedT = useMemo(() => {
    const base = TRANSLATIONS[lang];
    const cms = siteContent[lang];
    return {
      ...base,
      brand: cms.brand,
      tagline: cms.tagline,
      hero: {
        ...base.hero,
        eyebrow: cms.heroEyebrow,
        title: cms.heroTitle,
        subtitle: cms.heroSubtitle,
        primaryCta: cms.heroPrimaryCta,
        secondaryCta: cms.heroSecondaryCta,
      },
      metrics: {
        disclaimerNote: cms.metricsNote,
        items: cms.metrics,
      },
      home: {
        ...base.home,
        aboutTitle: cms.aboutTitle,
        aboutBody: cms.aboutBody,
        servicesTitle: cms.servicesTitle,
        servicesSubtitle: cms.servicesSubtitle,
        allowancesTitle: cms.allowancesTitle,
        allowancesSubtitle: cms.allowancesSubtitle,
        applyOnlineTitle: cms.applyOnlineTitle,
        applyOnlineSubtitle: cms.applyOnlineSubtitle,
        trackingTitle: cms.trackingTitle,
        trackingSubtitle: cms.trackingSubtitle,
        noticesTitle: cms.noticesTitle,
        noticesSubtitle: cms.noticesSubtitle,
        newsTitle: cms.newsTitle,
        lawsTitle: cms.lawsTitle,
        charterTitle: cms.charterTitle,
        researchTitle: cms.researchTitle,
        researchSubtitle: cms.researchSubtitle,
        directoryTitle: cms.directoryTitle,
        directorySubtitle: cms.directorySubtitle,
        linksTitle: cms.linksTitle,
        contactTitle: cms.contactTitle,
      },
      footer: {
        ...base.footer,
        developedBy: cms.footerDevelopedBy,
        copyright: cms.footerCopyright,
        demoNotice: cms.footerNotice,
      },
    };
  }, [lang, siteContent]);

  const getAdminAuthHeaders = useCallback(async (): Promise<Record<string, string>> => {
    const headers: Record<string, string> = {};
    if (adminSession?.token) {
      if (adminSession.expiresAt > Date.now()) {
        if (adminSession.token !== 'cookie') {
          headers.Authorization = `Bearer ${adminSession.token}`;
        }
      } else {
        setAdminSession(null);
      }
    }
    if (user && role === 'central_admin') {
      try {
        const idToken = await user.getIdToken();
        if (idToken) {
          headers['X-Firebase-Id-Token'] = idToken;
        }
      } catch {
        // Ignore token read failure if user signed out concurrently
      }
    }
    return headers;
  }, [adminSession, user, role]);

  const getUserAuthHeaders = useCallback(async (): Promise<Record<string, string>> => {
    const headers: Record<string, string> = {};
    if (adminSession?.token) {
      if (adminSession.expiresAt > Date.now()) {
        if (adminSession.token !== 'cookie') {
          headers.Authorization = `Bearer ${adminSession.token}`;
        }
      } else {
        setAdminSession(null);
      }
    }
    if (user) {
      try {
        const idToken = await user.getIdToken();
        if (idToken) {
          headers['X-Firebase-Id-Token'] = idToken;
        }
      } catch {
        // Ignore token read failure if user signed out concurrently
      }
    }
    return headers;
  }, [adminSession, user]);

  const setupAdminCredentials = async (username: string, password: string) => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      const resp = await fetch('/api/admin-auth/setup', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });
      const { data, errorMessage } = await parseApiResult<{
        error?: string;
        token?: string;
        username?: string;
        expiresAt?: number;
        serverless?: boolean;
      }>(resp, 'Failed to configure admin credentials');
      if (!resp.ok || !data?.token || !data?.username || !data?.expiresAt) {
        throw new Error(localizeAdminAuthError(errorMessage, lang));
      }
      setAdminSession({
        token: data.token,
        username: data.username,
        expiresAt: data.expiresAt,
      });
      await refreshAdminAuthStatus();
      return { serverless: data.serverless };
    } catch (err) {
      const msg =
        err instanceof Error
          ? localizeAdminAuthError(err.message, lang)
          : lang === 'bn'
            ? 'অ্যাডমিন সেটআপ সম্পন্ন করা যায়নি।'
            : 'Admin setup failed';
      setAuthError(msg);
      throw new Error(msg);
    } finally {
      setAuthBusy(false);
    }
  };

  const loginAdminWithPassword = async (username: string, password: string) => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      const resp = await fetch('/api/admin-auth/login', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });
      const { data, errorMessage } = await parseApiResult<{
        error?: string;
        token?: string;
        username?: string;
        expiresAt?: number;
      }>(resp, 'Invalid username or password.');
      if (!resp.ok || !data?.token || !data?.username || !data?.expiresAt) {
        throw new Error(localizeAdminAuthError(errorMessage, lang));
      }
      setAdminSession({
        token: data.token,
        username: data.username,
        expiresAt: data.expiresAt,
      });
      await refreshAdminAuthStatus();
    } catch (err) {
      const msg =
        err instanceof Error
          ? localizeAdminAuthError(err.message, lang)
          : lang === 'bn'
            ? 'অ্যাডমিন লগইন ব্যর্থ হয়েছে।'
            : 'Admin sign-in failed';
      setAuthError(msg);
      throw new Error(msg);
    } finally {
      setAuthBusy(false);
    }
  };

  const updateAdminCredentials = useCallback(
    async (payload: {
      currentPassword?: string;
      newUsername: string;
      newPassword: string;
    }) => {
      const authHeaders = await getAdminAuthHeaders();
      const resp = await fetch('/api/admin-auth/credentials', {
        method: 'PUT',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          ...authHeaders,
        },
        body: JSON.stringify(payload),
      });
      const { data, errorMessage } = await parseApiResult<{
        error?: string;
        token?: string;
        username?: string;
        usernames?: string[];
        expiresAt?: number;
        serverless?: boolean;
      }>(resp, 'Failed to update admin credentials');
      if (!resp.ok || !data?.token || !data?.username || !data?.expiresAt) {
        throw new Error(localizeAdminAuthError(errorMessage, lang));
      }
      setAdminSession({
        token: data.token,
        username: data.username,
        expiresAt: data.expiresAt,
      });
      await refreshAdminAuthStatus();
      return { serverless: data.serverless, usernames: data.usernames };
    },
    [getAdminAuthHeaders, lang, refreshAdminAuthStatus]
  );

  const addAdminAccount = useCallback(
    async (username: string, password: string) => {
      const authHeaders = await getAdminAuthHeaders();
      const resp = await fetch('/api/admin-auth/admins', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          ...authHeaders,
        },
        body: JSON.stringify({ username, password }),
      });
      const { data, errorMessage } = await parseApiResult<{
        error?: string;
        username?: string;
        usernames?: string[];
        serverless?: boolean;
      }>(resp, 'Failed to add admin account.');
      if (!resp.ok || !data?.username) {
        if (resp.status === 401 && adminSession) {
          invalidateAdminSession(
            lang === 'bn'
              ? 'অ্যাডমিন সেশনের মেয়াদ শেষ হয়েছে। অনুগ্রহ করে পুনরায় লগইন করুন।'
              : 'Admin session expired. Please sign in again.'
          );
        }
        throw new Error(localizeAdminAuthError(errorMessage, lang));
      }
      await refreshAdminAuthStatus();
      return {
        username: data.username,
        usernames: Array.isArray(data.usernames) ? data.usernames : [data.username],
        serverless: data.serverless,
      };
    },
    [adminSession, getAdminAuthHeaders, invalidateAdminSession, lang, refreshAdminAuthStatus]
  );

  const removeAdminAccount = useCallback(
    async (username: string) => {
      const authHeaders = await getAdminAuthHeaders();
      const resp = await fetch(
        `/api/admin-auth/admins/${encodeURIComponent(username)}`,
        {
          method: 'DELETE',
          credentials: 'same-origin',
          headers: authHeaders,
        }
      );
      const { data, errorMessage } = await parseApiResult<{
        error?: string;
        usernames?: string[];
        serverless?: boolean;
      }>(resp, 'Failed to remove admin account.');
      if (!resp.ok) {
        if (resp.status === 401 && adminSession) {
          invalidateAdminSession(
            lang === 'bn'
              ? 'অ্যাডমিন সেশনের মেয়াদ শেষ হয়েছে। অনুগ্রহ করে পুনরায় লগইন করুন।'
              : 'Admin session expired. Please sign in again.'
          );
        }
        throw new Error(localizeAdminAuthError(errorMessage, lang));
      }
      if (
        adminSession &&
        adminSession.username.toLowerCase() === username.toLowerCase()
      ) {
        setAdminSession(null);
      }
      await refreshAdminAuthStatus();
      return {
        usernames: Array.isArray(data?.usernames) ? data.usernames : [],
        serverless: data?.serverless,
      };
    },
    [adminSession, getAdminAuthHeaders, invalidateAdminSession, lang, refreshAdminAuthStatus]
  );

  const signInWithGoogle = async () => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Authentication failed';
      setAuthError(msg);
    } finally {
      setAuthBusy(false);
    }
  };

  const logout = async () => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      if (adminSession) {
        const headers: Record<string, string> = {};
        if (adminSession.token && adminSession.token !== 'cookie') {
          headers.Authorization = `Bearer ${adminSession.token}`;
        }
        await fetch('/api/admin-auth/logout', {
          method: 'POST',
          credentials: 'same-origin',
          headers,
        }).catch(() => undefined);
        setAdminSession(null);
      }
      if (user) {
        await signOut(auth);
      }
      setRole('citizen');
      setAssignedOfficeId(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign out failed';
      setAuthError(msg);
    } finally {
      setAuthBusy(false);
    }
  };

  const isAdminSessionValid = Boolean(
    adminSession && adminSession.expiresAt > Date.now()
  );
  const effectiveRole: UserRole = isAdminSessionValid ? 'central_admin' : role;

  const value = useMemo<AppContextValue>(
    () => ({
      lang,
      setLang,
      t: mergedT,
      siteContent,
      setSiteContentState,
      contactInfo: siteContent.contact,
      servicesList,
      setServicesListState: setServicesList,
      officesList,
      setOfficesListState: setOfficesList,
      noticesList,
      setNoticesListState: setNoticesList,
      statisticsList,
      setStatisticsListState: setStatisticsList,
      refreshPublicCatalog,
      user,
      authReady,
      role: effectiveRole,
      assignedOfficeId,
      authBusy,
      authError,
      setAuthError,
      signInWithGoogle,
      logout,
      adminSession: isAdminSessionValid ? adminSession : null,
      invalidateAdminSession,
      adminAuthStatus,
      refreshAdminAuthStatus,
      setupAdminCredentials,
      loginAdminWithPassword,
      updateAdminCredentials,
      addAdminAccount,
      removeAdminAccount,
      getAdminAuthHeaders,
      getUserAuthHeaders,
      isAdmin: effectiveRole === 'central_admin',
      isOfficeStaff: effectiveRole === 'office_staff' || effectiveRole === 'central_admin',
      isResearcher: effectiveRole === 'researcher' || effectiveRole === 'central_admin',
    }),
    [
      lang,
      mergedT,
      siteContent,
      setSiteContentState,
      servicesList,
      officesList,
      noticesList,
      statisticsList,
      refreshPublicCatalog,
      user,
      authReady,
      effectiveRole,
      assignedOfficeId,
      authBusy,
      authError,
      isAdminSessionValid,
      adminSession,
      invalidateAdminSession,
      adminAuthStatus,
      refreshAdminAuthStatus,
      updateAdminCredentials,
      addAdminAccount,
      removeAdminAccount,
      getAdminAuthHeaders,
      getUserAuthHeaders,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useApp must be used inside AppProvider');
  }
  return ctx;
}
