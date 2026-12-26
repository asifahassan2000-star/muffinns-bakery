import { createRoot } from 'react-dom/client';
import './index.css';
import AdminApp from './components/admin/AdminApp';

const rootEl = document.getElementById('admin-root');
if (rootEl) {
  createRoot(rootEl).render(<AdminApp />);
}
