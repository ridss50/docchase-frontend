'use client';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { forgotPasswordSchema, loginSchema, password, registerSchema } from '@docchase/validation';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Field, applyServerErrors } from '@/components/forms/field';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { api, type ApiError } from '@/lib/api';

const Heading = ({ title, children }: { title: string; children?: ReactNode }) => <div className="mb-6"><h1 className="text-xl font-semibold tracking-tight">{title}</h1>{children && <p className="mt-1 text-muted-foreground">{children}</p>}</div>;
const FormError = ({ message }: { message: string | null }) => (message ? <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-destructive">{message}</p> : null);
const A = ({ href, children }: { href: string; children: ReactNode }) => <Link href={href} className="font-medium text-link hover:underline">{children}</Link>;
const useEnter = () => { const router = useRouter(); const client = useQueryClient(); return (to: string) => { client.clear(); router.replace(to); }; };
/** Tokens travel in the URL fragment, which browsers never send to a server, and are removed from the address bar right away. */
const useFragmentToken = (): string | null => {
  const [token, setToken] = useState<string | null>(null);
  useEffect(() => { const t = new URLSearchParams(location.hash.slice(1)).get('token') ?? ''; setToken(t); if (t) history.replaceState(null, '', location.pathname); }, []);
  return token;
};

export function LoginForm() {
  const enter = useEnter(); const next = useSearchParams().get('next'); const [error, setError] = useState<string | null>(null);
  const form = useForm<z.input<typeof loginSchema>>({ resolver: zodResolver(loginSchema), defaultValues: { email: '', password: '' } });
  const { errors, isSubmitting } = form.formState;
  return (
    <form noValidate className="space-y-4" onSubmit={form.handleSubmit(async (v) => { setError(null); try { await api.post('/auth/login', v); enter(next?.startsWith('/') && !next.startsWith('//') ? next : '/dashboard'); } catch (e) { setError((e as Error).message); } })}>
      <Heading title="Sign in to DocChase" />
      <Field label="Work email" error={errors.email?.message}><Input type="email" autoComplete="email" autoFocus {...form.register('email')} /></Field>
      <Field label="Password" error={errors.password?.message}><Input type="password" autoComplete="current-password" {...form.register('password')} /></Field>
      <FormError message={error} />
      <Button className="w-full" disabled={isSubmitting}>{isSubmitting ? 'Signing in…' : 'Sign in'}</Button>
      <div className="flex justify-between text-sm"><A href="/forgot-password">Forgot password?</A><A href="/register">Create an account</A></div>
    </form>
  );
}
export function RegisterForm() {
  const enter = useEnter(); const [error, setError] = useState<string | null>(null);
  const form = useForm<z.input<typeof registerSchema>>({ resolver: zodResolver(registerSchema), defaultValues: { fullName: '', email: '', password: '', organizationName: '' } });
  const { errors, isSubmitting } = form.formState;
  return (
    <form noValidate className="space-y-4" onSubmit={form.handleSubmit(async (v) => { setError(null); try { await api.post('/auth/register', v); enter('/onboarding'); } catch (e) { if (!applyServerErrors(form, e as ApiError)) setError((e as Error).message); } })}>
      <Heading title="Create your firm's workspace">Collect client documents without endless follow-ups.</Heading>
      <Field label="Firm name" error={errors.organizationName?.message}><Input autoComplete="organization" autoFocus {...form.register('organizationName')} /></Field>
      <Field label="Your name" error={errors.fullName?.message}><Input autoComplete="name" {...form.register('fullName')} /></Field>
      <Field label="Work email" error={errors.email?.message}><Input type="email" autoComplete="email" {...form.register('email')} /></Field>
      <Field label="Password" error={errors.password?.message} hint="At least 10 characters, with a letter and a number"><Input type="password" autoComplete="new-password" {...form.register('password')} /></Field>
      <FormError message={error} />
      <Button className="w-full" disabled={isSubmitting}>{isSubmitting ? 'Creating workspace…' : 'Create workspace'}</Button>
      <p className="text-sm text-muted-foreground">Already have an account? <A href="/login">Sign in</A></p>
    </form>
  );
}
export function ForgotForm() {
  const [sent, setSent] = useState(false); const [error, setError] = useState<string | null>(null);
  const form = useForm<z.input<typeof forgotPasswordSchema>>({ resolver: zodResolver(forgotPasswordSchema), defaultValues: { email: '' } });
  if (sent) return <div><Heading title="Check your email">If that account exists, a reset link is on its way. In local development it arrives in Mailpit at localhost:8025.</Heading><A href="/login">Back to sign in</A></div>;
  return (
    <form noValidate className="space-y-4" onSubmit={form.handleSubmit(async (v) => { try { await api.post('/auth/forgot-password', v); setSent(true); } catch (e) { setError((e as Error).message); } })}>
      <Heading title="Reset your password">We will email you a link that works for one hour.</Heading>
      <Field label="Work email" error={form.formState.errors.email?.message}><Input type="email" autoComplete="email" autoFocus {...form.register('email')} /></Field>
      <FormError message={error} />
      <Button className="w-full" disabled={form.formState.isSubmitting}>Send reset link</Button><A href="/login">Back to sign in</A>
    </form>
  );
}
const newPassword = z.object({ password, confirm: z.string() }).refine((v) => v.password === v.confirm, { path: ['confirm'], message: 'The passwords do not match' });
export function ResetForm() {
  const token = useFragmentToken(); const [done, setDone] = useState(false); const [error, setError] = useState<string | null>(null);
  const form = useForm<z.input<typeof newPassword>>({ resolver: zodResolver(newPassword), defaultValues: { password: '', confirm: '' } });
  if (token === '') return <div><Heading title="This link is incomplete">Open the link from your email again, or request a new one.</Heading><A href="/forgot-password">Request a new link</A></div>;
  if (done) return <div><Heading title="Password changed">You were signed out everywhere else.</Heading><Button asChild className="w-full"><Link href="/login">Sign in</Link></Button></div>;
  return (
    <form noValidate className="space-y-4" onSubmit={form.handleSubmit(async (v) => { try { await api.post('/auth/reset-password', { token, password: v.password }); setDone(true); } catch (e) { setError((e as Error).message); } })}>
      <Heading title="Choose a new password" />
      <Field label="New password" error={form.formState.errors.password?.message} hint="At least 10 characters, with a letter and a number"><Input type="password" autoComplete="new-password" {...form.register('password')} /></Field>
      <Field label="Repeat password" error={form.formState.errors.confirm?.message}><Input type="password" autoComplete="new-password" {...form.register('confirm')} /></Field>
      <FormError message={error} /><Button className="w-full" disabled={form.formState.isSubmitting}>Change password</Button>
    </form>
  );
}
export function VerifyEmail() {
  const token = useFragmentToken(); const started = useRef(false); const [state, setState] = useState<'busy' | 'ok' | string>('busy');
  useEffect(() => { if (token === null || started.current) return; started.current = true; if (!token) { setState('This link is incomplete.'); return; } api.post('/auth/verify-email', { token }).then(() => setState('ok')).catch((e: Error) => setState(e.message)); }, [token]);
  if (state === 'busy') return <Heading title="Verifying your email…" />;
  return <div><Heading title={state === 'ok' ? 'Email verified' : 'We could not verify this email'}>{state === 'ok' ? 'Your account is ready.' : state}</Heading><Button asChild className="w-full"><Link href="/dashboard">Continue</Link></Button></div>;
}
interface Invite { organizationName: string; email: string; fullName: string; role: string; userExists: boolean }
export function AcceptInvitation() {
  const token = useFragmentToken(); const enter = useEnter(); const started = useRef(false); const [invite, setInvite] = useState<Invite | null>(null); const [error, setError] = useState<string | null>(null); const [fatal, setFatal] = useState<string | null>(null);
  const form = useForm<{ fullName: string; password: string }>({ defaultValues: { fullName: '', password: '' } });
  useEffect(() => { if (token === null || started.current) return; started.current = true; if (!token) { setFatal('Open the link from your invitation email again.'); return; } api.post<Invite>('/auth/invitations/preview', { token }).then((i) => { setInvite(i); form.setValue('fullName', i.fullName); }).catch((e: Error) => setFatal(e.message)); }, [token, form]);
  if (fatal) return <div><Heading title="This invitation cannot be used">{fatal} Ask the person who invited you to send it again.</Heading><A href="/login">Go to sign in</A></div>;
  if (!invite) return <Heading title="Checking your invitation…" />;
  return (
    <form noValidate className="space-y-4" onSubmit={form.handleSubmit(async (v) => { setError(null); try { await api.post('/auth/invitations/accept', { token, ...v }); enter('/dashboard'); } catch (e) { setError((e as Error).message); } })}>
      <Heading title={`Join ${invite.organizationName}`}>You were invited as {invite.role} with {invite.email}.</Heading>
      {!invite.userExists && <Field label="Your name"><Input autoComplete="name" {...form.register('fullName')} /></Field>}
      <Field label={invite.userExists ? 'Your DocChase password' : 'Choose a password'} hint={invite.userExists ? 'You already have an account with this email' : 'At least 10 characters, with a letter and a number'}><Input type="password" autoComplete={invite.userExists ? 'current-password' : 'new-password'} {...form.register('password')} /></Field>
      <FormError message={error} /><Button className="w-full" disabled={form.formState.isSubmitting}>Join workspace</Button>
    </form>
  );
}
