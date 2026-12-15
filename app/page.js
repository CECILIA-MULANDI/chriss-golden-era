import { redirect } from 'next/navigation';

// The rewrite in next.config.js serves /invite.html at "/" before this route
// is ever reached. This redirect is only a fallback so the root is never blank.
export default function Home() {
  redirect('/invite.html');
}
