import { AuthProvider } from '@/lib/auth';
import { useRoute } from '@/lib/navigation';
import { HomePage } from '@/pages/HomePage';
import { OpenAccountPage } from '@/pages/OpenAccountPage';
import { SignInPage } from '@/pages/SignInPage';
import { DashboardPage } from '@/pages/DashboardPage';
import { AdminPage } from '@/pages/AdminPage';

function Router() {
  const { path } = useRoute();

  switch (path) {
    case '/open-account':
      return <OpenAccountPage />;
    case '/sign-in':
      return <SignInPage />;
    case '/dashboard':
      return <DashboardPage />;
    case '/admin':
      return <AdminPage />;
    default:
      return <HomePage />;
  }
}

function App() {
  return (
    <AuthProvider>
      <Router />
    </AuthProvider>
  );
}

export default App;
