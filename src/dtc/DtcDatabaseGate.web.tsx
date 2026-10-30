import { ReactNode } from 'react';

/** The web build keeps the short hand-written list; SQLite on the web needs extra set-up this app does not use. */
export function DtcDatabaseGate({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
