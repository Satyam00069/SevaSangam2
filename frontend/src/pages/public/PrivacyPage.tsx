import { Link } from 'react-router-dom';
import { AuthLayout } from '../../layouts/AuthLayout';
import { Button } from '../../components/ui/Button';

export function PrivacyPage() {
  return (
    <AuthLayout
      title="Privacy Policy"
      subtitle="How Seva Sangam protects disaster victims, volunteers, and partner data."
    >
      <div className="space-y-4 text-sm leading-relaxed text-slate-600">
        <p>
          Personal contact numbers, locations, and emergency attachments are restricted to
          you, authorized relief administrators, and the verified NGO assigned to your
          request.
        </p>
        <p>
          All privileged administrative actions are recorded in immutable security audit
          logs to safeguard affected communities.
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
