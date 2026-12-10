import React, { useEffect } from "react";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { ThemeProvider } from "./lib/theme";
import { AuthProvider } from "./context/AuthContext";
import { AdminRoutes, EmployeeRoutes } from "./components/Guards";
import AppShell from "./components/AppShell";

import Landing from "./pages/Landing";
import AuthPage from "./pages/AuthPage";
import ProfilePage from "./pages/ProfilePage";
import NotFound from "./pages/NotFound";

import Assistant from "./pages/employee/Assistant";
import Conversations from "./pages/employee/Conversations";

import Overview from "./pages/admin/Overview";
import AdminDocuments from "./pages/admin/Documents";
import AdminUpload from "./pages/admin/Upload";
import AdminUpdated from "./pages/admin/Updated";
import Employees from "./pages/admin/Employees";
import AdminInsights from "./pages/admin/Insights";
import Analytics from "./pages/admin/Analytics";
import Unanswered from "./pages/admin/Unanswered";
import Performance from "./pages/admin/Performance";
import Activity from "./pages/admin/Activity";
import Security from "./pages/admin/Security";

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <BrowserRouter>
          <ScrollToTop />
          <Routes>
            <Route path="/" element={<Landing />} />
            <Route path="/login" element={<AuthPage mode="login" />} />
            <Route path="/signup" element={<AuthPage mode="signup" />} />

            <Route path="/app" element={<EmployeeRoutes />}>
              <Route element={<AppShell variant="employee" />}>
                <Route index element={<Navigate to="/app/assistant" replace />} />
                <Route path="assistant" element={<Assistant />} />
                <Route path="assistant/:conversationId" element={<Assistant />} />
                <Route path="conversations" element={<Conversations />} />
              </Route>
            </Route>

            <Route path="/admin" element={<AdminRoutes />}>
              <Route element={<AppShell variant="admin" />}>
                <Route index element={<Navigate to="/admin/documents" replace />} />
                <Route path="documents" element={<AdminDocuments />} />
                <Route path="upload" element={<AdminUpload />} />
                <Route path="updated" element={<AdminUpdated />} />
                <Route path="employees" element={<Employees />} />
                <Route path="insights" element={<AdminInsights />} />
                <Route path="overview" element={<Overview />} />
                <Route path="assistant" element={<Assistant />} />
                <Route path="assistant/:conversationId" element={<Assistant />} />
                <Route path="conversations" element={<Conversations />} />
                <Route path="analytics" element={<Analytics />} />
                <Route path="unanswered" element={<Unanswered />} />
                <Route path="performance" element={<Performance />} />
                <Route path="activity" element={<Activity />} />
                <Route path="security" element={<Security />} />
                <Route path="profile" element={<ProfilePage />} />
              </Route>
            </Route>

            <Route path="*" element={<NotFound />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ThemeProvider>
  );
}
