import { Toaster } from 'react-hot-toast';
import { AppRoutes } from './routes/AppRoutes';
import { useThemeStore } from './store/themeStore';
import './index.css';

function App() {
  // Subscribing applies the saved theme before the first page renders.
  useThemeStore((s) => s.resolved);

  return (
    <>
      <AppRoutes />
      <Toaster
        position="top-right"
        toastOptions={{
          duration: 4000,
          style: {
            background: 'var(--bg-card)',
            color: 'var(--text-primary)',
            border: '1px solid var(--border-color)',
            boxShadow: 'var(--shadow-md)',
            fontSize: '0.875rem',
          },
          success: { iconTheme: { primary: 'var(--success)', secondary: 'var(--bg-card)' } },
          error: { iconTheme: { primary: 'var(--error)', secondary: 'var(--bg-card)' } },
        }}
      />
    </>
  );
}

export default App;
