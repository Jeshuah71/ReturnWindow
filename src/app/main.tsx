import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Dashboard } from '../features/purchases/Dashboard';
import { PurchaseDatabase } from '../storage/purchases';
import '../styles/app.css';

const root = document.getElementById('root');
if (!root) throw new Error('ReturnWindow root is missing.');

const database = new PurchaseDatabase();
createRoot(root).render(<StrictMode><Dashboard database={database} /></StrictMode>);
