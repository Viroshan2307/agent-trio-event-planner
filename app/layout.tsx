import type { ReactNode } from 'react';
import './style.css';

export const metadata = { title: 'Agent Trio | Event planner' };

export default function Layout({ children }: { children: ReactNode }) {
  return <html lang="en-IN"><body>{children}</body></html>;
}
