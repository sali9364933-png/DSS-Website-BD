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
  UserRole,
} from '../types/dss';
import { TRANSLATIONS } from '../i18n/translations';
import { DEFAULT_SITE_CONTENT } from '../data/defaultSiteContent';
import { DEMO_NOTICES, DEMO_OFFICES, DEMO_SERVICES } from '../data/demoData';

const BOOTSTRAPPED_ADMIN_EMAIL = 'safix532@gmail.com';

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
  username: string | null;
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
  adminAuthStatus: AdminAuthStatus | null;
  refreshAdminAuthStatus: () => Promise<void>;
  setupAdminCredentials: (username: string, password: string) => Promise<void>;
  loginAdminWithPassword: (username: string, password: string) => Promise<void>;
  updateAdminCredentials: (payload: {
    currentPassword?: string;
    newUsername: string;
    newPassword: string;
  }) => Promise<void>;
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
    setSiteContent({
      docId: 'main',
      updatedBy: data.updatedBy || 'admin',
      updatedAt: data.updatedAt,
      contact: {
        ...DEFAULT_SITE_CONTENT.contact,
        ...(data.contact || {}),
      },
      bn: {
        ...DEFAULT_SITE_CONTENT.bn,
        ...(data.bn || {}),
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
        ...DEFAULT_SITE_CONTENT.en,
        ...(data.en || {}),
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
      const resp = await fetch('/api/admin-auth/status');
      if (resp.ok) {
        const status = (await resp.json()) as AdminAuthStatus;
        setAdminAuthStatus(status);
      }
    } catch {
      // Ignore if status endpoint is temporarily unreachable
    }
  }, []);

  const refreshServerCms = useCallback(async () => {
    try {
      const resp = await fetch('/api/cms/state');
      if (!resp.ok) return;
      const data = (await resp.json()) as {
        siteContent?: Partial<SiteContentDocument>;
        services?: DssService[];
        offices?: DssOffice[];
        notices?: PublicNotice[];
      };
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
    } catch {
      // Ignore if server CMS state is empty
    }
  }, [applySiteContentIfNewer]);

  const refreshPublicCatalog = useCallback(async () => {
    try {
      const [srvSnap, offSnap, notSnap] = await Promise.all([
        getDocs(query(collection(db, 'services'), limit(50))),
        getDocs(query(collection(db, 'offices'), where('isActive', '==', true), limit(50))),
        getDocs(query(collection(db, 'notices'), where('published', '==', true), limit(50))),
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
              nameEn: x.nameEn,
              level: x.level,
              division: x.division,
              district: x.district,
              demoPhone: x.demoPhone || '',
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
    } catch {
      // Keep default/server catalog if Firestore collections are not seeded yet
    }
    await refreshServerCms();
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
      headers.Authorization = `Bearer ${adminSession.token}`;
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
      headers.Authorization = `Bearer ${adminSession.token}`;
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
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });
      const data = (await resp.json()) as {
        error?: string;
        token?: string;
        username?: string;
        expiresAt?: number;
      };
      if (!resp.ok || !data.token || !data.username || !data.expiresAt) {
        throw new Error(data.error || 'Failed to configure admin credentials');
      }
      setAdminSession({
        token: data.token,
        username: data.username,
        expiresAt: data.expiresAt,
      });
      await refreshAdminAuthStatus();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Admin setup failed';
      setAuthError(msg);
      throw err;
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
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });
      const data = (await resp.json()) as {
        error?: string;
        token?: string;
        username?: string;
        expiresAt?: number;
      };
      if (!resp.ok || !data.token || !data.username || !data.expiresAt) {
        throw new Error(data.error || 'Invalid username or password');
      }
      setAdminSession({
        token: data.token,
        username: data.username,
        expiresAt: data.expiresAt,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Admin sign-in failed';
      setAuthError(msg);
      throw err;
    } finally {
      setAuthBusy(false);
    }
  };

  const updateAdminCredentials = async (payload: {
    currentPassword?: string;
    newUsername: string;
    newPassword: string;
  }) => {
    const authHeaders = await getAdminAuthHeaders();
    const resp = await fetch('/api/admin-auth/credentials', {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        ...authHeaders,
      },
      body: JSON.stringify(payload),
    });
    const data = (await resp.json()) as {
      error?: string;
      token?: string;
      username?: string;
      expiresAt?: number;
    };
    if (!resp.ok || !data.token || !data.username || !data.expiresAt) {
      throw new Error(data.error || 'Failed to update admin credentials');
    }
    setAdminSession({
      token: data.token,
      username: data.username,
      expiresAt: data.expiresAt,
    });
    await refreshAdminAuthStatus();
  };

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
      if (adminSession?.token) {
        await fetch('/api/admin-auth/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${adminSession.token}` },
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

  const effectiveRole: UserRole = adminSession ? 'central_admin' : role;

  const value: AppContextValue = {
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
    adminSession,
    adminAuthStatus,
    refreshAdminAuthStatus,
    setupAdminCredentials,
    loginAdminWithPassword,
    updateAdminCredentials,
    getAdminAuthHeaders,
    getUserAuthHeaders,
    isAdmin: effectiveRole === 'central_admin',
    isOfficeStaff: effectiveRole === 'office_staff' || effectiveRole === 'central_admin',
    isResearcher: effectiveRole === 'researcher' || effectiveRole === 'central_admin',
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useApp must be used inside AppProvider');
  }
  return ctx;
}
