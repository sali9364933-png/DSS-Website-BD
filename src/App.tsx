/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AppProvider } from './context/AppContext';
import { PublicLayout } from './components/layout/PublicLayout';
import { ProtectedRoute } from './components/auth/ProtectedRoute';
import { LoadingSkeletonRows } from './components/ui/StateDisplay';
import { HomePage } from './pages/public/HomePage';

const AboutPage = lazy(() =>
  import('./pages/public/AboutPage').then((m) => ({ default: m.AboutPage }))
);
const ServicesPage = lazy(() =>
  import('./pages/public/ServicesPage').then((m) => ({ default: m.ServicesPage }))
);
const ApplyPage = lazy(() =>
  import('./pages/public/ApplyPage').then((m) => ({ default: m.ApplyPage }))
);
const TrackingPage = lazy(() =>
  import('./pages/public/TrackingPage').then((m) => ({ default: m.TrackingPage }))
);
const NoticesPage = lazy(() =>
  import('./pages/public/NoticesPage').then((m) => ({ default: m.NoticesPage }))
);
const ResearchPage = lazy(() =>
  import('./pages/public/ResearchPage').then((m) => ({ default: m.ResearchPage }))
);
const OfficesPage = lazy(() =>
  import('./pages/public/OfficesPage').then((m) => ({ default: m.OfficesPage }))
);
const ContactPage = lazy(() =>
  import('./pages/public/ContactPage').then((m) => ({ default: m.ContactPage }))
);
const LoginPage = lazy(() =>
  import('./pages/auth/LoginPage').then((m) => ({ default: m.LoginPage }))
);
const CitizenDashboard = lazy(() =>
  import('./pages/dashboards/CitizenDashboard').then((m) => ({
    default: m.CitizenDashboard,
  }))
);
const AdminDashboard = lazy(() =>
  import('./pages/dashboards/AdminDashboard').then((m) => ({
    default: m.AdminDashboard,
  }))
);
const OfficeDashboard = lazy(() =>
  import('./pages/dashboards/OfficeDashboard').then((m) => ({
    default: m.OfficeDashboard,
  }))
);
const ResearchDashboard = lazy(() =>
  import('./pages/dashboards/ResearchDashboard').then((m) => ({
    default: m.ResearchDashboard,
  }))
);

function RouteFallback() {
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <LoadingSkeletonRows count={6} />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <BrowserRouter>
          <Suspense fallback={<RouteFallback />}>
            <Routes>
              {/* Public Website Routes */}
              <Route element={<PublicLayout />}>
                <Route path="/" element={<HomePage />} />
                <Route path="/about" element={<AboutPage />} />
                <Route path="/services" element={<ServicesPage />} />
                <Route
                  path="/allowances"
                  element={<ServicesPage allowancesOnly />}
                />
                <Route path="/apply" element={<ApplyPage />} />
                <Route path="/tracking" element={<TrackingPage />} />
                <Route path="/notices" element={<NoticesPage />} />
                <Route path="/research" element={<ResearchPage />} />
                <Route path="/offices" element={<OfficesPage />} />
                <Route path="/contact" element={<ContactPage />} />
                <Route path="/login" element={<LoginPage />} />
              </Route>

              {/* Role-Based Protected Dashboards */}
              <Route
                path="/dashboard/citizen"
                element={
                  <ProtectedRoute
                    allowedRoles={[
                      'citizen',
                      'office_staff',
                      'researcher',
                      'central_admin',
                    ]}
                  >
                    <CitizenDashboard />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/dashboard/office"
                element={
                  <ProtectedRoute allowedRoles={['office_staff', 'central_admin']}>
                    <OfficeDashboard />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/dashboard/research"
                element={
                  <ProtectedRoute allowedRoles={['researcher', 'central_admin']}>
                    <ResearchDashboard />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/dashboard/admin"
                element={
                  <ProtectedRoute allowedRoles={['central_admin']}>
                    <AdminDashboard />
                  </ProtectedRoute>
                }
              />

              {/* Fallback */}
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </BrowserRouter>
      </AppProvider>
    </ErrorBoundary>
  );
}
