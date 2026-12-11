import { useCallback, useState, type FormEvent } from 'react';
import { ApiError } from '@/lib/api';
import { signIn } from '@/lib/auth';
import { Button } from '@/ui/Button';
import { InputField } from '@/ui/Field';
import { errorText } from '@/ui/States';
import { TURNSTILE_SITE_KEY, Turnstile } from '@/ui/Turnstile';

export default function Login() {
  const [identity, setIdentity] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [captcha, setCaptcha] = useState<string | null>(null);
  const [captchaKey, setCaptchaKey] = useState(0);
  const onToken = useCallback((token: string | null) => setCaptcha(token), []);
  const captchaMissing = Boolean(TURNSTILE_SITE_KEY) && !captcha;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await signIn(identity, password, captcha);
    } catch (err) {
      setError(
        err instanceof ApiError && (err.status === 401 || err.status === 400)
          ? 'Неверный логин или пароль.'
          : errorText(err),
      );
      setBusy(false);
      setCaptcha(null);
      setCaptchaKey((key) => key + 1);
    }
  };

  return (
    <main className="grid min-h-dvh place-items-center px-4">
      <form onSubmit={submit} className="flex w-full max-w-xs flex-col gap-4">
        <div className="mb-2">
          <div className="flex items-center gap-2">
            <span aria-hidden="true" className="h-5 w-5 rounded-md bg-accent" />
            <h1 className="text-lg font-semibold tracking-tight">Панель Eternal</h1>
          </div>
          <p className="mt-1 text-sm text-muted">Вход для модераторов и администраторов.</p>
        </div>
        <InputField
          label="Email или телефон"
          autoComplete="username"
          value={identity}
          onChange={(event) => setIdentity(event.target.value)}
          required
          autoFocus
        />
        <InputField
          label="Пароль"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          required
        />
        <Turnstile key={captchaKey} onToken={onToken} />
        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
        <Button type="submit" variant="primary" busy={busy} disabled={!identity || !password || captchaMissing}>
          Войти
        </Button>
      </form>
    </main>
  );
}
