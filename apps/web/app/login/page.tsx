import { redirect } from 'next/navigation';
import { AuthForm } from '@/components/AuthForm';
import { getUser } from '@/lib/session';

export const dynamic = 'force-dynamic';

export default async function LoginPage() {
  if (await getUser().catch(() => null)) redirect('/');
  return <AuthForm mode="login" />;
}
