import { Link } from 'react-router-dom';
import { AuthLayout } from '../../layouts/AuthLayout';
import { Button } from '../../components/ui/Button';

export function TermsPage() {
  return (
    <AuthLayout
      title="Terms of Service"
      subtitle="Rules governing responsible humanitarian use of Seva Sangam."
    >
      <div className="space-y-4 text-sm leading-relaxed text-slate-600">
        <p>
          Seva Sangam is a disaster relief coordination platform. By registering or signing
          in, you agree to submit accurate emergency information and refrain from misuse,
          impersonation, or unauthorized access attempts.
        </p>
        <p>
          Public accounts are provisioned with Citizen (COMMON_USER) permissions.
          Administrative and NGO privileges require formal verification and explicit
          authorization.
        </p>
        <Link to="/login" className="block pt-2">
          <Button variant="outline" className="w-full">
            Back to Sign In
          </Button>
        </Link>
      </div>
    </AuthLayout>
  );
}
