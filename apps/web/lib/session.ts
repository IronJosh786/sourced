import { cookies } from 'next/headers';
import type { User } from './types';

export async function getUser(): Promise<User | null> {
  const response = await fetch(`${process.env.API_URL ?? 'http://localhost:4000'}/auth/me`, {
    headers: { cookie: (await cookies()).toString() },
    cache: 'no-store',
  });
  if (response.status === 401) return null;
  if (!response.ok) throw new Error('The server is not available yet.');
  return ((await response.json()) as { user: User }).user;
}
