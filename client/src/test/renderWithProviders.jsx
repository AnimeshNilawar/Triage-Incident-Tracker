import { render } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from '../context/AuthContext';
import { TeamProvider } from '../context/TeamContext';
import { ToastProvider } from '../components/Toast';

// Renders its children only once the stored session has loaded, like the
// app's ProtectedRoute, so assertions never run against a signed-out page.
function SignedInOnly({ children }) {
  const { user } = useAuth();
  return user ? children : null;
}

// Renders `element` at `path` inside the real providers, with simple marker
// pages for the routes the auth pages navigate to. Pass `signedIn: true` for
// pages that normally sit behind ProtectedRoute, and `extraRoutes` as
// { path: text } for other pages the element navigates to.
export function renderWithProviders(
  element,
  { path = '/', initialEntries = [path], signedIn = false, extraRoutes = {} } = {}
) {
  const page = signedIn ? <SignedInOnly>{element}</SignedInOnly> : element;
  return render(
    <MemoryRouter
      initialEntries={initialEntries}
      future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
    >
      <ToastProvider>
        <AuthProvider>
          <TeamProvider>
            <Routes>
              <Route path={path} element={page} />
              <Route path="/login" element={<div>Login page</div>} />
              <Route path="/dashboard" element={<div>Dashboard page</div>} />
              {Object.entries(extraRoutes).map(([extraPath, text]) => (
                <Route key={extraPath} path={extraPath} element={<div>{text}</div>} />
              ))}
            </Routes>
          </TeamProvider>
        </AuthProvider>
      </ToastProvider>
    </MemoryRouter>
  );
}
