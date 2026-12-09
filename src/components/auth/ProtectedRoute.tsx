import React from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { ShieldAlert, ArrowLeft } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { UserRole } from '../../types/dss';
import { LoadingSkeletonRows } from '../ui/StateDisplay';

export function ProtectedRoute({
  allowedRoles,
  children,
}: {
  allowedRoles: UserRole[];
  children: React.ReactNode;
}) {
  const { user, adminSession, authReady, role, t } = useApp();
  const location = useLocation();

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F7FAF8] flex items-center justify-center p-8">
        <div className="max-w-md w-full bg-white border border-emerald-900/10 rounded-2xl p-8">
          <LoadingSkeletonRows count={3} />
        </div>
      </div>
    );
  }

  if (!user && !adminSession) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  if (!allowedRoles.includes(role)) {
    return (
      <div className="min-h-screen bg-[#F7FAF8] flex items-center justify-center p-6">
        <div className="max-w-lg w-full bg-white border border-emerald-900/10 rounded-2xl p-8 space-y-5">
          <div className="w-11 h-11 rounded-lg bg-[#FCE8E8] text-[#991B1B] flex items-center justify-center">
            <ShieldAlert className="w-5 h-5" />
          </div>
          <div className="space-y-2">
            <h1 className="text-xl font-bold text-[#263B30]">
              {t.auth.accessDeniedTitle}
            </h1>
            <p className="text-sm text-[#263B30]/75 leading-relaxed">
              {t.auth.accessDeniedBody}
            </p>
            <p className="text-xs font-mono text-[#263B30]/60">
              Current role: {role} · Required: {allowedRoles.join(' / ')}
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              to="/dashboard/citizen"
              className="px-4 py-2 rounded-lg bg-[#16834A] text-white text-xs font-semibold hover:bg-[#126B3C]"
            >
              {t.dashboards.citizen}
            </Link>
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-emerald-900/15 text-xs font-semibold text-[#263B30] hover:bg-[#EAF5EE]"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{t.auth.goHome}</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
