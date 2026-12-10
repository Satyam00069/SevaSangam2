import React from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import { SevaSangamLogo } from '../components/SevaSangamLogo';

interface AuthLayoutProps {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}

export function AuthLayout({ title, subtitle, children }: AuthLayoutProps) {
  return (
    <div className="flex min-h-screen flex-col justify-between bg-[#F8FAFC]">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6">
          <Link to="/" className="focus:outline-none">
            <SevaSangamLogo size="md" showTagline />
          </Link>
          <div className="hidden items-center gap-2 rounded-full bg-teal-50 px-3 py-1.5 text-xs font-medium text-[#134E4A] sm:inline-flex">
            <ShieldCheck className="h-4 w-4 text-[#0F766E]" />
            <span>Verified Humanitarian Platform</span>
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-10">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <div className="mb-6 space-y-1.5">
            <h1 className="font-heading text-2xl font-bold text-slate-900">{title}</h1>
            <p className="text-sm text-slate-600">{subtitle}</p>
          </div>
          {children}
        </div>
      </main>

      <footer className="border-t border-slate-200 bg-white py-5">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-4 text-xs text-slate-500 sm:flex-row sm:px-6">
          <p>© {new Date().getFullYear()} Seva Sangam. Disaster Relief Coordination Platform.</p>
          <div className="flex items-center gap-4">
            <Link to="/terms" className="hover:text-[#0F766E] hover:underline">
              Terms of Service
            </Link>
            <Link to="/privacy" className="hover:text-[#0F766E] hover:underline">
              Privacy Policy
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
