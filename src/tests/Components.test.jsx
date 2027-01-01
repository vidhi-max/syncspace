import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ThemeProvider } from '../context/ThemeContext';
import { ToastProvider } from '../context/ToastContext';
import { AuthProvider } from '../context/AuthContext';
import { Avatar, Badge, Button, EmptyState, Logo } from '../components/ui';
import LandingPage from '../pages/LandingPage';
import LoginPage from '../pages/LoginPage';
import RegisterPage from '../pages/RegisterPage';

function renderWithProviders(ui) {
  return render(
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <MemoryRouter>{ui}</MemoryRouter>
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}

describe('SyncSpace UI Components', () => {
  it('renders Logo wordmark and Avatar initials', () => {
    render(
      <>
        <Logo />
        <Avatar name="Maya Lin" />
        <Badge>Active</Badge>
      </>
    );
    expect(screen.getByText('Sync')).toBeInTheDocument();
    expect(screen.getByText('Space')).toBeInTheDocument();
    expect(screen.getByText('ML')).toBeInTheDocument();
    expect(screen.getByText('Active')).toBeInTheDocument();
  });

  it('renders Button loading state as disabled', () => {
    render(<Button loading>Saving</Button>);
    expect(screen.getByRole('button', { name: /saving/i })).toBeDisabled();
  });

  it('renders EmptyState title and description', () => {
    render(
      <EmptyState
        title="No projects yet"
        description="Create your first project to begin."
      />
    );
    expect(screen.getByText('No projects yet')).toBeInTheDocument();
    expect(screen.getByText('Create your first project to begin.')).toBeInTheDocument();
  });
});

describe('SyncSpace Public & Auth Pages', () => {
  it('renders LandingPage headline and tagline', () => {
    renderWithProviders(<LandingPage />);
    expect(
      screen.getAllByText(/One workspace\. One team\. Infinite possibilities\./i).length
    ).toBeGreaterThanOrEqual(1);
    expect(
      screen.getByText(/Where engineering teams plan, write, and ship in real time\./i)
    ).toBeInTheDocument();
  });

  it('renders LoginPage with email, password, and demo accounts', () => {
    renderWithProviders(<LoginPage />);
    expect(screen.getByLabelText(/work email/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^password$/i)).toBeInTheDocument();
    expect(screen.getByText(/Owner · Maya/i)).toBeInTheDocument();
  });

  it('renders RegisterPage form fields', () => {
    renderWithProviders(<RegisterPage />);
    expect(screen.getByLabelText(/full name/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/work email/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /create account/i })).toBeInTheDocument();
  });
});
