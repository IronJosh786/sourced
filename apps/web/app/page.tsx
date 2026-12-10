import { redirect } from 'next/navigation';
import { Workspace } from '@/components/Workspace';
import { getUser } from '@/lib/session';

export const dynamic = 'force-dynamic';

export default async function Home() {
  const user = await getUser();
  if (!user) redirect('/login');
  return <Workspace user={user} />;
}
