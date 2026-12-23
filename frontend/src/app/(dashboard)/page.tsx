import { redirect } from 'next/navigation';

/** The app opens on the overview. */
export default function HomePage() {
  redirect('/dashboard');
}
