import '../pwa/validation';
import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Dashboard } from '../features/purchases/Dashboard';
import { PurchaseDatabase } from '../storage/purchases';
import { registerOffline, type UpdateState } from '../pwa/updates';
import '../styles/app.css';

const root = document.getElementById('root');
if (!root) throw new Error('ReturnWindow root is missing.');

const database = new PurchaseDatabase();
const appRoot = root;
let offlineStarted = false;

function App() {
  const [update, setUpdate] = useState<UpdateState>();
  useEffect(() => {
    if (offlineStarted) return;
    offlineStarted = true;
    void registerOffline(appRoot, setUpdate);
  }, []);
  return <Dashboard database={database} update={update} />;
}

createRoot(root).render(<StrictMode><App /></StrictMode>);
