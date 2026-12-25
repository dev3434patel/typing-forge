import { useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { BrandWordmark } from '@/components/brand/BrandMark';
import { useAuth } from '@/hooks/useAuth';
import { openAccount } from '@/lib/shared-account';

/** With the shared Sparow account the window does the work. This page opens it, for links that lead here. */
export default function SharedAuth() {
  const navigate = useNavigate();
  const { user, loading } = useAuth();
  useEffect(() => { if (!loading && user) navigate('/', { replace: true }); }, [loading, user, navigate]);
  return (
    <main id="main-content" className="min-h-screen flex items-center justify-center bg-background p-4">
      <div className="auth-card-enter w-full min-w-0 max-w-md text-center">
        <div className="flex justify-center mb-4"><BrandWordmark className="text-2xl" /></div>
        <h1 className="text-3xl font-bold mb-2">Your Sparow account</h1>
        <p className="text-muted-foreground">One email and password for SparowTyping and all other Sparow tools. Practice works without it. With it, your results are saved and you can race and join the rankings.</p>
        <button className="forge-button mt-6 w-full" aria-haspopup="dialog" onClick={openAccount}>Sign in or create an account</button>
        <Link to="/" className="mt-6 inline-flex min-h-11 items-center text-sm text-muted-foreground hover:text-foreground transition-colors">← Back to typing</Link>
      </div>
    </main>
  );
}
