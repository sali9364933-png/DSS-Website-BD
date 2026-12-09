/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AppProvider } from './context/AppContext';
import { PublicLayout } from './components/layout/PublicLayout';
import { ProtectedRoute } from './components/auth/ProtectedRoute';

import { HomePage } from './pages/public/HomePage';
import { AboutPage } from './pages/public/AboutPage';
import { ServicesPage } from './pages/public/ServicesPage';
import { ApplyPage } from './pages/public/ApplyPage';
import { TrackingPage } from './pages/public/TrackingPage';
import { NoticesPage } from './pages/public/NoticesPage';
import { ResearchPage } from './pages/public/ResearchPage';
import { OfficesPage } from './pages/public/OfficesPage';
import { ContactPage } from './pages/public/ContactPage';
import { LoginPage } from './pages/auth/LoginPage';

import { CitizenDashboard } from './pages/dashboards/CitizenDashboard';
import { AdminDashboard } from './pages/dashboards/AdminDashboard';
import { OfficeDashboard } from './pages/dashboards/OfficeDashboard';
import { ResearchDashboard } from './pages/dashboards/ResearchDashboard';

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <BrowserRouter>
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
        </BrowserRouter>
      </AppProvider>
    </ErrorBoundary>
  );
}
