import { Link } from 'react-router-dom';
import { ArrowRight, HeartHandshake, MapPin, ShieldCheck, Users } from 'lucide-react';
import { SevaSangamLogo } from '../../components/SevaSangamLogo';
import { Button } from '../../components/ui/Button';
import { useAuth } from '../../contexts/AuthContext';
import { getDashboardRouteForRole } from '../../utils/constants';

export function HomePage() {
  const { isAuthenticated, user } = useAuth();

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6">
          <SevaSangamLogo size="md" showTagline />
          <div className="flex items-center gap-3">
            {isAuthenticated && user ? (
              <Link to={getDashboardRouteForRole(user.role)}>
                <Button>Go to Dashboard</Button>
              </Link>
            ) : (
              <>
                <Link to="/login">
                  <Button variant="outline">Sign In</Button>
                </Link>
                <Link to="/register">
                  <Button>Register</Button>
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
        <div className="grid items-center gap-10 lg:grid-cols-2">
          <div className="space-y-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-teal-200 bg-teal-50 px-3.5 py-1.5 text-xs font-semibold text-[#134E4A]">
              <ShieldCheck className="h-4 w-4 text-[#0F766E]" />
              <span>AI-Powered Disaster Relief Coordination</span>
            </div>
            <h1 className="font-heading text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl">
              Connecting People in Need with People Who Can Help.
            </h1>
            <p className="text-lg leading-relaxed text-slate-600">
              Seva Sangam unifies disaster-affected citizens, verified NGOs, trained
              volunteers, and relief administrators on one secure, multilingual platform.
            </p>
            <div className="flex flex-wrap gap-3">
              <Link to="/request-help">
                <Button variant="danger" size="lg">
                  Request Emergency Help
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
              <Link to="/track">
                <Button size="lg" variant="outline">
                  Track Request
                </Button>
              </Link>
              <Link to="/map">
                <Button size="lg" variant="outline">
                  Live Disaster Map
                </Button>
              </Link>
              <Link to="/login">
                <Button size="lg" variant="secondary">
                  Unified Sign In
                </Button>
              </Link>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <HeartHandshake className="h-7 w-7 text-[#0F766E]" />
              <h2 className="mt-3 font-heading text-base font-bold">Unified Email OTP</h2>
              <p className="mt-1 text-sm text-slate-600">
                One secure email-verified entry point for citizens, NGOs, volunteers, and
                administrators.
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <ShieldCheck className="h-7 w-7 text-[#0F766E]" />
              <h2 className="mt-3 font-heading text-base font-bold">Strict Governance</h2>
              <p className="mt-1 text-sm text-slate-600">
                Server-enforced RBAC, protected Master Admin registry, and immutable audit
                trails.
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <Users className="h-7 w-7 text-[#0F766E]" />
              <h2 className="mt-3 font-heading text-base font-bold">Verified Relief</h2>
              <p className="mt-1 text-sm text-slate-600">
                Atomic NGO request coordination, volunteer dispatch, and warehouse
                tracking.
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <MapPin className="h-7 w-7 text-[#0F766E]" />
              <h2 className="mt-3 font-heading text-base font-bold">Built for India & Beyond</h2>
              <p className="mt-1 text-sm text-slate-600">
                Multilingual support and geospatial coordination for natural and human-made
                emergencies.
              </p>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
