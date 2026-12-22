import type { Metadata } from 'next';
import { RegisterForm } from '@/features/authentication/auth-forms';
export const metadata: Metadata = { title: 'Create workspace' };
export default function Page() { return <RegisterForm />; }
