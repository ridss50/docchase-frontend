import type { Permission } from '@docchase/shared';
import { Activity, BarChart3, Bell, Building2, CalendarDays, CheckSquare, FileStack, History, KeyRound, LayoutDashboard, LayoutTemplate, Mail, MailCheck, Palette, Repeat, Send, SlidersHorizontal, UserRound, Users, UsersRound, type LucideIcon } from 'lucide-react';

export interface NavItem { href: string; label: string; icon: LucideIcon; needs?: Permission[] }
export const NAV: { title: string; items: NavItem[] }[] = [
  { title: 'Workspace', items: [
    { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard }, { href: '/clients', label: 'Clients', icon: Users }, { href: '/requests', label: 'Document Requests', icon: Send }, { href: '/documents', label: 'Documents', icon: FileStack },
    { href: '/review', label: 'Review Queue', icon: CheckSquare, needs: ['documents.review'] }, { href: '/calendar', label: 'Calendar', icon: CalendarDays },
    // Any member may open it; the API limits each member to emails of the clients they can see.
    { href: '/emails', label: 'Email History', icon: MailCheck },
  ] },
  { title: 'Automation', items: [{ href: '/templates', label: 'Request Templates', icon: LayoutTemplate }, { href: '/recurring', label: 'Recurring Requests', icon: Repeat }, { href: '/reminders', label: 'Reminders', icon: Bell }, { href: '/automation', label: 'Automation History', icon: History, needs: ['reminders.manage', 'automation.manage'] }, { href: '/email-templates', label: 'Email Templates', icon: Mail }] },
  { title: 'Management', items: [{ href: '/reports', label: 'Reports & Analytics', icon: BarChart3, needs: ['reports.view'] }, { href: '/team', label: 'Team Members', icon: UsersRound, needs: ['team.view', 'team.manage'] }, { href: '/activity', label: 'Activity Logs', icon: Activity, needs: ['activity.view'] }] },
  { title: 'Settings', items: [
    { href: '/settings/organization', label: 'Organization Settings', icon: Building2, needs: ['settings.manage'] }, { href: '/settings/branding', label: 'Branding', icon: Palette, needs: ['settings.manage'] }, { href: '/settings/profile', label: 'User Profile', icon: UserRound },
    { href: '/settings/security', label: 'Security', icon: KeyRound }, { href: '/settings/preferences', label: 'Preferences', icon: SlidersHorizontal },
  ] },
];
