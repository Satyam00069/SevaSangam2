import { Building2, FileText, LayoutDashboard, MapPin, Shield, Tent, Users } from 'lucide-react';
import type { NavItem } from '../../layouts/DashboardLayout';

export const MASTER_ADMIN_NAV: NavItem[] = [
  { to: '/master-admin/dashboard', label: 'Platform Overview', icon: LayoutDashboard },
  { to: '/master-admin/administrators', label: 'Administrators', icon: Shield },
  { to: '/master-admin/users', label: 'User Directory', icon: Users },
  { to: '/admin/ngos', label: 'NGO Verifications', icon: Building2 },
  { to: '/admin/relief-centres', label: 'Relief Centres', icon: Tent },
  { to: '/map', label: 'Live Disaster Map', icon: MapPin },
  { to: '/master-admin/audit-logs', label: 'Audit Logs', icon: FileText },
];
