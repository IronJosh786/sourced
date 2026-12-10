import { redirect } from 'next/navigation';
import { AuthForm } from '@/components/AuthForm';
import { getUser } from '@/lib/session';

export const dynamic = 'force-dynamic';

export default async function SignupPage() {
  if (await getUser().catch(() => null)) redirect('/');
  return <AuthForm mode="signup" />;
}
