import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { TrackerProvider } from './tracker';
import { CloudProvider, useCloud } from './cloud/context';
import './styles.css';

function AccountWorkspace() {
  const { view } = useCloud();
  return <TrackerProvider key={view.account?.uid ?? 'guest'}><App /></TrackerProvider>;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <CloudProvider><AccountWorkspace /></CloudProvider>
  </StrictMode>,
);
