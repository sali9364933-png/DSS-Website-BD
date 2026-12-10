import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  UserCheck,
  Building2,
  BarChart3,
  Settings2,
  LogOut,
  ArrowRight,
  Lock,
  KeyRound,
  Eye,
  EyeOff,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { ErrorAlert } from '../../components/ui/StateDisplay';

export function LoginPage() {
  const {
    lang,
    t,
    siteContent,
    user,
    adminSession,
    adminAuthStatus,
    role,
    authBusy,
    authError,
    setAuthError,
    signInWithGoogle,
    setupAdminCredentials,
    loginAdminWithPassword,
    refreshAdminAuthStatus,
    logout,
  } = useApp();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectFrom = (location.state as { from?: string } | null)?.from;

  const [authTab, setAuthTab] = useState<'admin_password' | 'google'>('admin_password');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  useEffect(() => {
    void refreshAdminAuthStatus();
  }, [refreshAdminAuthStatus]);

  const isAuthenticated = Boolean(user || adminSession);

  const targetDashboard =
    role === 'central_admin'
      ? '/dashboard/admin'
      : role === 'office_staff'
        ? '/dashboard/office'
        : role === 'researcher'
          ? '/dashboard/research'
          : '/dashboard/citizen';

  const portalCards = [
    {
      path: '/dashboard/citizen',
      title: t.dashboards.citizen,
      descBn: 'ব্যক্তিগত প্রোফাইল, আবেদন তালিকা, নথিপত্র ও অভিযোগ ব্যবস্থাপনা।',
      descEn: 'Personal profile, service applications, documents, and complaints.',
      Icon: UserCheck,
      allowed: isAuthenticated,
    },
    {
      path: '/dashboard/office',
      title: t.dashboards.office,
      descBn: 'নির্ধারিত কার্যালয়ের আবেদন পর্যালোচনা, স্থানীয় পরিসংখ্যান ও নোটিশ।',
      descEn: 'Assigned office reviews, local statistics, and office notices.',
      Icon: Building2,
      allowed: role === 'office_staff' || role === 'central_admin',
    },
    {
      path: '/dashboard/research',
      title: t.dashboards.research,
      descBn: 'জাতীয়, বিভাগীয় ও জেলা পর্যায়ের গবেষণা পরিসংখ্যান ও প্রতিবেদন।',
      descEn: 'National, divisional, and district analytics and reports.',
      Icon: BarChart3,
      allowed: role === 'researcher' || role === 'central_admin',
    },
    {
      path: '/dashboard/admin',
      title: t.dashboards.admin,
      descBn: 'কেন্দ্রীয় নিয়ন্ত্রণ, সেবা, কার্যালয়, ব্যবহারকারী ও সিস্টেম সেটিংস।',
      descEn: 'Central oversight, services, offices, roles, and system settings.',
      Icon: Settings2,
      allowed: role === 'central_admin',
    },
  ];

  const handleAdminSetupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (password !== confirmPassword) {
      setAuthError(
        lang === 'bn'
          ? 'পাসওয়ার্ড এবং নিশ্চিতকরণ পাসওয়ার্ড মিলছে না।'
          : 'Password and confirm password do not match.'
      );
      return;
    }
    try {
      await setupAdminCredentials(username.trim(), password);
      setPassword('');
      setConfirmPassword('');
      navigate(redirectFrom || '/dashboard/admin');
    } catch {
      // authError is already set in AppContext
    }
  };

  const handleAdminLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    try {
      await loginAdminWithPassword(username.trim(), password);
      setPassword('');
      navigate(redirectFrom || '/dashboard/admin');
    } catch {
      // authError is already set in AppContext
    }
  };

  const setupRequired = adminAuthStatus?.setupRequired === true;

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-10">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        {/* Auth Box */}
        <div className="lg:col-span-6 bg-white border border-emerald-900/10 rounded-2xl p-8 flex flex-col justify-between space-y-6">
          <div className="space-y-4">
            {siteContent.media?.brandLogoUrl && (
              <img
                src={siteContent.media.brandLogoUrl}
                alt={t.brand}
                className="w-12 h-12 object-contain"
              />
            )}
            <h1 className="text-2xl font-bold text-[#263B30]">{t.auth.title}</h1>
            <p className="text-sm text-[#263B30]/75 leading-relaxed">
              {t.auth.subtitle}
            </p>
          </div>

          {authError && <ErrorAlert message={authError} />}

          {!isAuthenticated ? (
            <div className="space-y-5">
              {/* Auth Method Switcher */}
              <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#F7FAF8] border border-emerald-900/10 rounded-xl">
                <button
                  type="button"
                  onClick={() => {
                    setAuthTab('admin_password');
                    setAuthError(null);
                  }}
                  className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition-colors ${
                    authTab === 'admin_password'
                      ? 'bg-[#16834A] text-white'
                      : 'text-[#263B30]/75 hover:text-[#16834A]'
                  }`}
                >
                  <KeyRound className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {lang === 'bn' ? 'অ্যাডমিন লগইন' : 'Admin Login'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthTab('google');
                    setAuthError(null);
                  }}
                  className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition-colors ${
                    authTab === 'google'
                      ? 'bg-[#16834A] text-white'
                      : 'text-[#263B30]/75 hover:text-[#16834A]'
                  }`}
                >
                  <span>
                    {lang === 'bn' ? 'Google সাইন-ইন' : 'Google Sign-In'}
                  </span>
                </button>
              </div>

              {authTab === 'admin_password' ? (
                setupRequired ? (
                  <form onSubmit={handleAdminSetupSubmit} className="space-y-4">
                    <div className="bg-[#FFF3CD] border border-amber-900/15 rounded-xl p-3.5 text-xs text-[#263B30] leading-relaxed">
                      {lang === 'bn'
                        ? 'প্রথমবার অ্যাডমিন অ্যাক্সেসের জন্য আপনার পছন্দের ইউজারনেম ও পাসওয়ার্ড সেট করুন। পরবর্তীতে অ্যাডমিন প্যানেল থেকেই তা পরিবর্তন করা যাবে।'
                        : 'Set your initial Admin username and password for first-time setup. You can update them anytime inside the Admin Panel.'}
                    </div>
                    <div className="space-y-1.5">
                      <label className="block text-xs font-semibold text-[#263B30]">
                        {lang === 'bn' ? 'অ্যাডমিন ইউজারনেম' : 'Admin Username'}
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
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-lg border border-emerald-900/20 text-sm focus:border-[#16834A] outline-none"
                      />
                      <p className="text-[11px] text-[#263B30]/60">
                        {lang === 'bn'
                          ? '৩–৬৪ অক্ষর (ইংরেজি অক্ষর, সংখ্যা, ., _, -, @)'
                          : '3–64 characters (letters, numbers, ., _, -, @)'}
                      </p>
                    </div>
                    <div className="space-y-1.5">
                      <label className="block text-xs font-semibold text-[#263B30]">
                        {lang === 'bn' ? 'নতুন পাসওয়ার্ড' : 'New Password'}
                      </label>
                      <div className="relative">
                        <input
                          type={showPassword ? 'text' : 'password'}
                          required
                          minLength={6}
                          maxLength={128}
                          autoComplete="new-password"
                          placeholder={lang === 'bn' ? 'ন্যূনতম ৬ অক্ষর' : 'Minimum 6 characters'}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          className="w-full px-3.5 py-2.5 pr-10 rounded-lg border border-emerald-900/20 text-sm focus:border-[#16834A] outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((prev) => !prev)}
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#263B30]/60 hover:text-[#16834A] p-1"
                        >
                          {showPassword ? (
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
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={6}
                        maxLength={128}
                        autoComplete="new-password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-lg border border-emerald-900/20 text-sm focus:border-[#16834A] outline-none"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={authBusy}
                      className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg bg-[#16834A] text-white text-sm font-semibold hover:bg-[#126B3C] disabled:opacity-60 transition-colors"
                    >
                      <span>
                        {authBusy
                          ? t.auth.signingIn
                          : lang === 'bn'
                            ? 'অ্যাডমিন অ্যাকাউন্ট সেট ও লগইন করুন'
                            : 'Set Admin Credentials & Sign In'}
                      </span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </form>
                ) : (
                  <form onSubmit={handleAdminLoginSubmit} className="space-y-4">
                    <div className="space-y-1.5">
                      <label className="block text-xs font-semibold text-[#263B30]">
                        {lang === 'bn' ? 'অ্যাডমিন ইউজারনেম' : 'Admin Username'}
                      </label>
                      <input
                        type="text"
                        required
                        autoComplete="username"
                        autoCapitalize="none"
                        autoCorrect="off"
                        spellCheck={false}
                        placeholder={lang === 'bn' ? 'ইউজারনেম লিখুন' : 'Enter username'}
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-lg border border-emerald-900/20 text-sm focus:border-[#16834A] outline-none"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="block text-xs font-semibold text-[#263B30]">
                        {lang === 'bn' ? 'পাসওয়ার্ড' : 'Password'}
                      </label>
                      <div className="relative">
                        <input
                          type={showPassword ? 'text' : 'password'}
                          required
                          autoComplete="current-password"
                          placeholder={lang === 'bn' ? 'পাসওয়ার্ড লিখুন' : 'Enter password'}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          className="w-full px-3.5 py-2.5 pr-10 rounded-lg border border-emerald-900/20 text-sm focus:border-[#16834A] outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((prev) => !prev)}
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#263B30]/60 hover:text-[#16834A] p-1"
                        >
                          {showPassword ? (
                            <EyeOff className="w-4 h-4" />
                          ) : (
                            <Eye className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    </div>
                    <button
                      type="submit"
                      disabled={authBusy}
                      className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg bg-[#16834A] text-white text-sm font-semibold hover:bg-[#126B3C] disabled:opacity-60 transition-colors"
                    >
                      <span>
                        {authBusy
                          ? t.auth.signingIn
                          : lang === 'bn'
                            ? 'অ্যাডমিন প্যানেলে প্রবেশ করুন'
                            : 'Sign In to Admin Panel'}
                      </span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                    <p className="text-xs text-[#263B30]/65 leading-relaxed">
                      {lang === 'bn'
                        ? 'সার্ভার-ভেরিফাইড পাসওয়ার্ড ও সেশন টোকেনের মাধ্যমে সুরক্ষিত।'
                        : 'Protected by server-verified hashed credentials and session tokens.'}
                    </p>
                    {(adminAuthStatus?.usingEnvBootstrap || authError) && (
                      <div className="bg-[#EAF5EE] border border-emerald-900/15 rounded-xl p-3.5 space-y-2 text-xs text-[#263B30]">
                        <p className="leading-relaxed">
                          {lang === 'bn'
                            ? 'ইউজারনেম বা পাসওয়ার্ড ভুলে গেলে অথবা রিসেট করতে চাইলে Google সাইন-ইন ব্যবহার করে অ্যাডমিন প্যানেলে প্রবেশ করুন এবং লগইন সেটিংস থেকে নতুন ইউজারনেম ও পাসওয়ার্ড সেভ করুন।'
                            : 'Forgot or need to reset your password? Sign in with your Admin Google account and set a new username & password in the Admin Panel.'}
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setAuthTab('google');
                            setAuthError(null);
                          }}
                          className="inline-flex items-center gap-1.5 font-semibold text-[#16834A] hover:underline"
                        >
                          <span>
                            {lang === 'bn'
                              ? 'Google সাইন-ইন ট্যাবে যান'
                              : 'Switch to Google Sign-In'}
                          </span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </form>
                )
              ) : (
                <div className="space-y-4">
                  <button
                    type="button"
                    disabled={authBusy}
                    onClick={async () => {
                      await signInWithGoogle();
                    }}
                    className="w-full inline-flex items-center justify-center gap-2.5 px-5 py-3 rounded-lg bg-[#16834A] text-white text-sm font-semibold hover:bg-[#126B3C] disabled:opacity-60 transition-colors"
                  >
                    <span>{authBusy ? t.auth.signingIn : t.auth.googleButton}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <p className="text-xs text-[#263B30]/65 leading-relaxed">
                    {lang === 'bn'
                      ? 'ফায়ারবেস অথেনটিকেশন এবং রোল-ভিত্তিক প্রবেশাধিকার নীতিমালা সক্রিয় রয়েছে।'
                      : 'Secured by Firebase Authentication and Firestore Role-Based Access Control.'}
                  </p>
                </div>
              )}
            </div>
          ) : (
            <div className="bg-[#EAF5EE] border border-emerald-900/10 rounded-xl p-5 space-y-4">
              <div className="space-y-1">
                <div className="text-xs text-[#16834A] font-semibold">
                  {t.auth.signedInAs}
                </div>
                <div className="text-base font-bold text-[#263B30]">
                  {user?.displayName || user?.email || adminSession?.username}
                </div>
                <div className="text-xs font-mono text-[#263B30]/75">
                  {user?.email || adminSession?.username} · role: {role}
                </div>
              </div>
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => navigate(redirectFrom || targetDashboard)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#16834A] text-white text-xs font-semibold hover:bg-[#126B3C]"
                >
                  <span>{t.nav.dashboardCta}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={authBusy}
                  onClick={logout}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-white border border-emerald-900/15 text-xs font-semibold text-[#263B30] hover:bg-red-50"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>{t.auth.signOut}</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* RBAC Portal Directory */}
        <div className="lg:col-span-6 bg-white border border-emerald-900/10 rounded-2xl p-8 space-y-5">
          <div className="space-y-1.5">
            <h2 className="text-lg font-bold text-[#263B30]">
              {t.auth.roleSelectorTitle}
            </h2>
            <p className="text-xs text-[#263B30]/75 leading-relaxed">
              {t.auth.roleSelectorNote}
            </p>
          </div>

          <div className="space-y-3">
            {portalCards.map((card) => {
              const Icon = card.Icon;
              return (
                <Link
                  key={card.path}
                  to={card.path}
                  className="block border border-emerald-900/10 rounded-xl p-4 hover:border-[#16834A] hover:bg-[#F7FAF8] transition-colors"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <div className="w-9 h-9 rounded-lg bg-[#EAF5EE] text-[#16834A] flex items-center justify-center shrink-0">
                        <Icon className="w-4 h-4" />
                      </div>
                      <div>
                        <h3 className="text-sm font-bold text-[#263B30]">
                          {card.title}
                        </h3>
                        <p className="text-xs text-[#263B30]/70 mt-0.5">
                          {lang === 'bn' ? card.descBn : card.descEn}
                        </p>
                      </div>
                    </div>
                    {!card.allowed && (
                      <Lock
                        className="w-4 h-4 text-[#263B30]/40 shrink-0 mt-1"
                        aria-label="Protected route"
                      />
                    )}
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
