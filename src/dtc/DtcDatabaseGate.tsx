import { SQLiteProvider, useSQLiteContext } from 'expo-sqlite';
import { Component, ReactNode, Suspense, useState } from 'react';
import { log } from '../log/logger';
import { setDtcStore } from './dtcDatabase';
import { createSqliteStore, DTC_DB_NAME } from './dtcSqlite';

/** Hands the opened database to the code lookup before any screen asks for a code. */
function Install({ children }: { children: ReactNode }) {
  const db = useSQLiteContext();
  useState(() => {
    setDtcStore(createSqliteStore(db));
    return true;
  });
  return <>{children}</>;
}

/** If the database cannot be opened, show the app anyway, with the hand-written codes only. */
class FallbackOnError extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: Error) {
    log('app', `fault-code database failed to open, using the short list: ${error.message}`);
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

/** Copies the bundled fault-code database into place on first launch, then opens it. */
export function DtcDatabaseGate({ children }: { children: ReactNode }) {
  return (
    <FallbackOnError fallback={children}>
      <Suspense fallback={null}>
        <SQLiteProvider useSuspense databaseName={DTC_DB_NAME} assetSource={{ assetId: require('../../assets/dtc.db') }}>
          <Install>{children}</Install>
        </SQLiteProvider>
      </Suspense>
    </FallbackOnError>
  );
}
