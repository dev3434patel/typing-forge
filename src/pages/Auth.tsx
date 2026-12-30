import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { authService, isBackendConfigured } from '@/services/php-api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/hooks/useAuth';
import { Mail, Lock, Loader2 } from 'lucide-react';
import { BrandWordmark } from '@/components/brand/BrandMark';
import { validateAuthFields } from '@/lib/form-validation';

const Auth = () => {
  const [isLogin, setIsLogin] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});
  const navigate = useNavigate();
  const { toast } = useToast();
  const { user, loading: authLoading } = useAuth();

  useEffect(() => {
    if (!authLoading && user) navigate('/', { replace: true });
  }, [authLoading, user, navigate]);

  const validateForm = () => {
    const fieldErrors = validateAuthFields(email, password);
    if (fieldErrors.email || fieldErrors.password) {
      setErrors(fieldErrors);
      return false;
    }
    const passwordBytes = new TextEncoder().encode(password).length;
    if (passwordBytes > 128 || !isLogin && passwordBytes < 10) {
      setErrors({ password: 'Use a password of 10 to 128 letters or signs.' });
      return false;
    }
    setErrors({});
    return true;
  };

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    if (!isBackendConfigured) { toast({ title: 'Guest practice is ready', description: 'There are no accounts on this site. Practice works without one.', variant: 'destructive' }); return; }
    
    if (!validateForm()) return;
    
    setLoading(true);

    try {
      if (isLogin) {
        await authService.signIn(email.trim(), password);

        toast({
          title: 'Welcome back!',
          description: 'You are signed in.',
        });
      } else {
        await authService.signUp(email.trim(), password);

        toast({
          title: 'Account created!',
          description: 'Your account is ready. Your results are saved there from now on.',
        });
      }
    } catch (error: unknown) {
      let message = error instanceof Error ? error.message : 'That did not work. Please try again.';
      
      if (message.includes('User already registered')) {
        message = 'This email is already registered. Please sign in instead.';
      } else if (message.includes('Invalid login credentials')) {
        message = 'Invalid email or password. Please try again.';
      }
      
      toast({
        title: 'Error',
        description: message,
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <main id="main-content" className="min-h-screen flex items-center justify-center bg-background p-4">
      <div className="auth-card-enter w-full min-w-0 max-w-md [&_input]:min-h-11 [&_button]:min-h-11">
        <div className="text-center mb-8">
          <div className="flex items-center justify-center gap-2 mb-4">
            <BrandWordmark className="text-xl" />
          </div>
          <h1 className="text-3xl font-bold mb-2">
            {isLogin ? 'Welcome Back' : 'Create Account'}
          </h1>
          <p className="text-muted-foreground">
            {isLogin
              ? 'Sign in to track your progress and compete'
              : 'Join the community and start improving'}
          </p>
        </div>

        <div className="stat-card p-6">
          <form onSubmit={handleAuth} className="space-y-4">
            {!isLogin && <p className="text-sm text-muted-foreground">Choose your public name in Profile after you sign in. Your email stays private.</p>}

            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <Input
                  id="email"
                  type="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className={`pl-10 ${errors.email ? 'border-destructive' : ''}`}
                  required
                  aria-invalid={Boolean(errors.email)}
                  aria-describedby={errors.email ? 'email-error' : undefined}
                />
              </div>
              {errors.email && (
                <p id="email-error" role="alert" className="text-sm text-destructive">{errors.email}</p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="password">Password</Label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <Input
                  id="password"
                  type="password"
                  autoComplete={isLogin ? 'current-password' : 'new-password'}
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className={`pl-10 ${errors.password ? 'border-destructive' : ''}`}
                  required
                  aria-invalid={Boolean(errors.password)}
                  aria-describedby={errors.password ? 'password-error' : undefined}
                />
              </div>
              {errors.password && (
                <p id="password-error" role="alert" className="text-sm text-destructive">{errors.password}</p>
              )}
            </div>

            {!isBackendConfigured && <p role="status" className="text-sm text-muted-foreground">There are no accounts here. You can practise without one, and your results stay on this device.</p>}
            <Button type="submit" className="w-full" disabled={loading || !isBackendConfigured}>
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  {isLogin ? 'Signing in...' : 'Creating account...'}
                </>
              ) : (
                <>{isLogin ? 'Sign In' : 'Create Account'}</>
              )}
            </Button>
          </form>

          <div className="mt-6 text-center">
            <button
              type="button"
              onClick={() => {
                setIsLogin(!isLogin);
                setErrors({});
              }}
              className="text-sm text-muted-foreground hover:text-foreground transition-colors"
            >
              {isLogin
                ? "Don't have an account? Sign up"
                : 'Already have an account? Sign in'}
            </button>
          </div>
        </div>

        <div className="mt-6 text-center">
          <Link to="/" className="inline-flex min-h-11 items-center text-sm text-muted-foreground hover:text-foreground transition-colors">
            ← Back to typing
          </Link>
        </div>
      </div>
    </main>
  );
};

export default Auth;
