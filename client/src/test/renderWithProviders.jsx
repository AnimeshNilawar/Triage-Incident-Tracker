import { render } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '../context/AuthContext';
import { TeamProvider } from '../context/TeamContext';
import { ToastProvider } from '../components/Toast';

// Renders `element` at `path` inside the real providers, with simple marker
// pages for the routes the auth pages navigate to.
export function renderWithProviders(element, { path = '/', initialEntries = [path] } = {}) {
  return render(
    <MemoryRouter
      initialEntries={initialEntries}
      future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
    >
      <ToastProvider>
        <AuthProvider>
          <TeamProvider>
            <Routes>
              <Route path={path} element={element} />
              <Route path="/login" element={<div>Login page</div>} />
              <Route path="/dashboard" element={<div>Dashboard page</div>} />
            </Routes>
          </TeamProvider>
        </AuthProvider>
      </ToastProvider>
    </MemoryRouter>
  );
}
