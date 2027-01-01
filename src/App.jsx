import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider } from './context/ToastContext';
import { AuthProvider } from './context/AuthContext';
import { SocketProvider } from './context/SocketContext';
import { WorkspaceProvider } from './context/WorkspaceContext';
import { ProtectedRoute, PublicOnlyRoute } from './components/layout/RouteGuards';

import LandingPage from './pages/LandingPage';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import ForgotPasswordPage from './pages/ForgotPasswordPage';
import ResetPasswordPage from './pages/ResetPasswordPage';
import DashboardPage from './pages/DashboardPage';
import WorkspaceOverviewPage from './pages/WorkspaceOverviewPage';
import ProjectDetailsPage from './pages/ProjectDetailsPage';
import DocumentsListPage from './pages/DocumentsListPage';
import DocumentEditorPage from './pages/DocumentEditorPage';
import SharedDocumentPage from './pages/SharedDocumentPage';
import TeamChatPage from './pages/TeamChatPage';
import SharedResourcesPage from './pages/SharedResourcesPage';
import NotificationsPage from './pages/NotificationsPage';
import ProfilePage from './pages/ProfilePage';
import WorkspaceSettingsPage from './pages/WorkspaceSettingsPage';

export default function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <SocketProvider>
            <WorkspaceProvider>
              <BrowserRouter>
                <Routes>
                  {/* Public pages */}
                  <Route path="/" element={<LandingPage />} />
                  <Route path="/shared/:shareToken" element={<SharedDocumentPage />} />
                  <Route
                    path="/login"
                    element={
                      <PublicOnlyRoute>
                        <LoginPage />
                      </PublicOnlyRoute>
                    }
                  />
                  <Route
                    path="/register"
                    element={
                      <PublicOnlyRoute>
                        <RegisterPage />
                      </PublicOnlyRoute>
                    }
                  />
                  <Route path="/forgot-password" element={<ForgotPasswordPage />} />
                  <Route path="/reset-password" element={<ResetPasswordPage />} />

                  {/* Protected application pages */}
                  <Route
                    path="/dashboard"
                    element={
                      <ProtectedRoute>
                        <DashboardPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/notifications"
                    element={
                      <ProtectedRoute>
                        <NotificationsPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/profile"
                    element={
                      <ProtectedRoute>
                        <ProfilePage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/workspaces/:workspaceId"
                    element={
                      <ProtectedRoute>
                        <WorkspaceOverviewPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/workspaces/:workspaceId/projects/:projectId"
                    element={
                      <ProtectedRoute>
                        <ProjectDetailsPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/workspaces/:workspaceId/documents"
                    element={
                      <ProtectedRoute>
                        <DocumentsListPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/workspaces/:workspaceId/documents/:docId"
                    element={
                      <ProtectedRoute>
                        <DocumentEditorPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/workspaces/:workspaceId/chat"
                    element={
                      <ProtectedRoute>
                        <TeamChatPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/workspaces/:workspaceId/resources"
                    element={
                      <ProtectedRoute>
                        <SharedResourcesPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/workspaces/:workspaceId/settings"
                    element={
                      <ProtectedRoute>
                        <WorkspaceSettingsPage />
                      </ProtectedRoute>
                    }
                  />

                  <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
              </BrowserRouter>
            </WorkspaceProvider>
          </SocketProvider>
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}
