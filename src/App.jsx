import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './hooks/useAuth.jsx';
import ProtectedRoute from './components/layout/ProtectedRoute.jsx';
import AppLayout from './components/layout/AppLayout.jsx';

// Pages
import LoginPage from './pages/LoginPage.jsx';
import SignUpPage from './pages/SignUpPage.jsx';
import AuthCallbackPage from './pages/AuthCallbackPage.jsx';
import DashboardPage from './pages/DashboardPage.jsx';
import ProfilePage from './pages/ProfilePage.jsx';
import ClientsPage from './pages/ClientsPage.jsx';
import InvoicesListPage from './pages/InvoicesListPage.jsx';
import InvoiceCreateEditPage from './pages/InvoiceCreateEditPage.jsx';
import InvoiceViewPage from './pages/InvoiceViewPage.jsx';
import JewelleryBillingPage from './pages/JewelleryBillingPage.jsx';
import JewelleryInvoiceViewPage from './pages/JewelleryInvoiceViewPage.jsx';

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          {/* Public Auth Routes */}
          <Route path="/login" element={<LoginPage />} />
          <Route path="/signup" element={<SignUpPage />} />
          <Route path="/auth/callback" element={<AuthCallbackPage />} />

          {/* Protected Application Routes */}
          <Route
            path="/"
            element={
              <ProtectedRoute>
                <AppLayout />
              </ProtectedRoute>
            }
          >
            <Route index element={<Navigate to="/dashboard" replace />} />
            <Route path="dashboard" element={<DashboardPage />} />
            <Route path="profile" element={<ProfilePage />} />
            <Route path="clients" element={<ClientsPage />} />
            <Route path="invoices" element={<InvoicesListPage />} />
            <Route path="invoices/new" element={<InvoiceCreateEditPage />} />
            <Route path="invoices/:id" element={<InvoiceViewPage />} />
            <Route path="invoices/:id/edit" element={<InvoiceCreateEditPage />} />
            <Route path="billing" element={<JewelleryBillingPage />} />
            <Route path="billing/:id" element={<JewelleryBillingPage />} />
            <Route path="jewellery/invoices/:id" element={<JewelleryInvoiceViewPage />} />
          </Route>

          {/* Catch-all */}
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

