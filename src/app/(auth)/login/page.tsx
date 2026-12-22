import type { Metadata } from 'next';
import { LoginForm } from '@/features/authentication/auth-forms';
export const metadata: Metadata = { title: 'Sign in' };
export default function Page() { return <LoginForm />; }
