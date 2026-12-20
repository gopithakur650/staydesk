import React, { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, ArrowRight } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { BrandMark } from '../components/BrandMark';
import { Button, Field, Input, ErrorBanner } from '../components/ui';

export function LoginPage() {
  const { user, login } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (user) {
    return <Navigate to="/" replace />;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!email.trim() || !password) {
      setError('Please enter both your email address and password.');
      return;
    }

    setSubmitting(true);
    try {
      await login(email.trim(), password);
      navigate('/', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in. Please check your credentials.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#080808] grid lg:grid-cols-12">
      {/* Left Editorial Panel */}
      <div className="hidden lg:flex lg:col-span-7 flex-col justify-between p-12 border-r border-[#1f1f1f] relative overflow-hidden">
        <BrandMark />

        <div className="max-w-lg space-y-6 relative z-10">
          <p className="text-[12px] uppercase tracking-[0.14em] text-[#757575] font-medium">
            Property Operations System
          </p>
          <h1 className="text-[44px] leading-[1.08] font-semibold tracking-[-0.03em] text-[#F4F4F4]">
            Manage rooms, stays, and ledgers from one desk.
          </h1>
          <p className="text-[15px] text-[#A0A0A0] leading-relaxed">
            Built directly on MariaDB with transactional double-booking prevention, atomic checkout invoicing, and role-based access control.
          </p>
        </div>

        {/* Monochromatic Structural Grid Footer */}
        <div className="grid grid-cols-3 border border-[#1f1f1f] rounded-[6px] overflow-hidden relative z-10">
          {[
            { label: 'Database', value: 'MariaDB 3NF' },
            { label: 'Isolation', value: 'Row-Locked TX' },
            { label: 'Access', value: 'Admin / Desk' },
          ].map((item, idx) => (
            <div
              key={item.label}
              className={`px-5 py-4 bg-[#0c0c0c] ${idx !== 2 ? 'border-r border-[#1f1f1f]' : ''}`}
            >
              <p className="text-[11px] uppercase tracking-[0.08em] text-[#757575]">{item.label}</p>
              <p className="text-[13px] font-medium text-[#F4F4F4] mt-1 tabular-nums">{item.value}</p>
            </div>
          ))}
        </div>

        {/* Subtle Architectural Grid Lines */}
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.07]"
          style={{
            backgroundImage:
              'linear-gradient(to right, #ffffff 1px, transparent 1px), linear-gradient(to bottom, #ffffff 1px, transparent 1px)',
            backgroundSize: '80px 80px',
          }}
        />
      </div>

      {/* Right Sign-in Panel */}
      <div className="lg:col-span-5 flex flex-col justify-center items-center p-6 sm:p-12">
        <div className="w-full max-w-sm space-y-8">
          <div className="lg:hidden">
            <BrandMark />
          </div>

          <div className="space-y-2">
            <h2 className="text-[24px] font-semibold tracking-[-0.02em] text-[#F4F4F4]">
              Sign in
            </h2>
            <p className="text-[13px] text-[#757575]">
              Enter your staff credentials to access the hotel console.
            </p>
          </div>

          {error && <ErrorBanner message={error} />}

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <Field label="Email address" required>
              <Input
                type="email"
                name="email"
                autoComplete="email"
                placeholder="staff@staydesk.local"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoFocus
              />
            </Field>

            <Field label="Password" required>
              <div className="relative">
                <Input
                  type={showPassword ? 'text' : 'password'}
                  name="password"
                  autoComplete="current-password"
                  placeholder="Enter password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#757575] hover:text-[#F4F4F4]"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </Field>

            <Button
              type="submit"
              variant="primary"
              size="lg"
              className="w-full mt-2"
              disabled={submitting}
            >
              <span>{submitting ? 'Signing in...' : 'Continue'}</span>
              {!submitting && <ArrowRight className="w-4 h-4" />}
            </Button>
          </form>

          <p className="text-[12px] text-[#757575] border-t border-[#1f1f1f] pt-5 leading-relaxed">
            Development accounts are documented in the project <span className="text-[#A0A0A0]">README.md</span> and seeded into MariaDB.
          </p>
        </div>
      </div>
    </div>
  );
}
