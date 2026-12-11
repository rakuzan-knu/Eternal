import { useCallback, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { ApiError } from '@/lib/api';
import { signIn } from '@/lib/auth';
import { Backdrop, Wordmark } from '@/ui/Brand';
import { Button } from '@/ui/Button';
import { InputField } from '@/ui/Field';
import { Icon } from '@/ui/Icon';
import { Mascot, type MascotMood } from '@/ui/Mascot';
import { errorText } from '@/ui/States';
import { TURNSTILE_SITE_KEY, Turnstile } from '@/ui/Turnstile';

const TERMS_VERSION = '2026-12';
const TERMS_KEY = 'eternal-admin.terms';

const TERMS: string[] = [
  'Доступ выдаётся лично. Не передавайте аккаунт и не входите с чужих устройств.',
  'Используйте данные пользователей только для модерации и поддержки, никогда в личных целях.',
  'Каждое действие записывается в журнал аудита вместе с причиной, временем и IP.',
  'Опасные действия (баны, роли, рубильники) требуют повторного подтверждения личности.',
  'О подозрении на взлом или утечку сразу сообщайте администратору.',
];

function useTermsAccepted() {
  const [accepted, setAccepted] = useState(() => {
    try {
      return localStorage.getItem(TERMS_KEY) === TERMS_VERSION;
    } catch {
      return false;
    }
  });
  const update = (next: boolean) => {
    setAccepted(next);
    try {
      if (next) localStorage.setItem(TERMS_KEY, TERMS_VERSION);
      else localStorage.removeItem(TERMS_KEY);
    } catch {
      /* storage can be blocked; acceptance then lasts for this visit */
    }
  };
  return [accepted, update] as const;
}

function TermsDialog({ onAccept }: { onAccept: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button
        type="button"
        onClick={() => dialog.current?.showModal()}
        className="font-medium text-violet-300 underline decoration-violet-300/40 underline-offset-2 hover:text-violet-200"
      >
        правила работы персонала
      </button>
      <dialog
        ref={dialog}
        aria-labelledby="terms-title"
        className="m-auto w-[min(92vw,560px)] rounded-3xl border border-white/10 bg-surface p-0 text-ink shadow-2xl"
      >
        <div className="relative overflow-hidden px-7 pt-7 pb-6">
          <div className="pointer-events-none absolute -top-24 -right-16 h-56 w-56 rounded-full bg-violet-600/30 blur-3xl" />
          <div className="relative flex items-start gap-4">
            <Mascot mood="reading" size={96} />
            <div>
              <p className="text-[11px] font-semibold tracking-[0.16em] text-violet-300/80 uppercase">
                Версия {TERMS_VERSION}
              </p>
              <h2 id="terms-title" className="mt-1 text-xl font-semibold tracking-tight">
                Правила работы персонала
              </h2>
              <p className="mt-1 text-sm text-muted">Вечик прочитал. Теперь твоя очередь, это недолго.</p>
            </div>
          </div>
          <ol className="relative mt-5 flex flex-col gap-3">
            {TERMS.map((term, index) => (
              <li key={term} className="flex gap-3 text-sm leading-relaxed text-muted">
                <span className="grid h-6 w-6 shrink-0 place-items-center rounded-lg bg-violet-500/15 text-xs font-semibold text-violet-200">
                  {index + 1}
                </span>
                {term}
              </li>
            ))}
          </ol>
          <div className="relative mt-6 flex justify-end gap-2">
            <Button variant="ghost" onClick={() => dialog.current?.close()}>
              Закрыть
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                onAccept();
                dialog.current?.close();
              }}
            >
              <Icon name="check" size={15} />
              Принимаю
            </Button>
          </div>
        </div>
      </dialog>
    </>
  );
}

export default function Login() {
  const [identity, setIdentity] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  const [focus, setFocus] = useState<'identity' | 'password' | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [captcha, setCaptcha] = useState<string | null>(null);
  const [captchaKey, setCaptchaKey] = useState(0);
  const [accepted, setAccepted] = useTermsAccepted();
  const onToken = useCallback((token: string | null) => setCaptcha(token), []);
  const captchaMissing = Boolean(TURNSTILE_SITE_KEY) && !captcha;

  const mood: MascotMood = error
    ? 'sad'
    : busy
      ? 'happy'
      : focus === 'password' && !showPassword
        ? 'shy'
        : 'watch';

  const onKey = (event: KeyboardEvent<HTMLInputElement>) =>
    setCapsLock(event.getModifierState?.('CapsLock') ?? false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!accepted) return;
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
    <div className="relative min-h-dvh overflow-hidden">
      <Backdrop />
      <div className="relative z-10 grid min-h-dvh lg:grid-cols-[1.1fr_1fr]">
        {/* Hero */}
        <section className="hidden flex-col justify-between p-12 lg:flex xl:p-16">
          <Wordmark />
          <div className="max-w-lg animate-fade-up">
            <h1 className="text-[56px] leading-[1.02] font-semibold tracking-[-0.035em] text-ink">
              Управление Eternal.
            </h1>
            <p className="mt-5 max-w-md text-lg leading-relaxed text-muted">
              Жалобы, пользователи, рубильники и метрики. Каждое действие записывается в журнал.
            </p>
          </div>
          <p className="text-xs text-faint">Доступ только для персонала Eternal.</p>
        </section>

        {/* Form */}
        <main className="flex items-center justify-center px-5 py-10">
          <div className="w-full max-w-[420px] animate-fade-up">
            <div className="mb-6 flex justify-center lg:hidden">
              <Wordmark />
            </div>
            <div className="relative">
              <div className="pointer-events-none absolute -top-[104px] left-1/2 z-10 -translate-x-1/2">
                <Mascot mood={mood} size={128} label="Вечик, талисман Eternal" />
              </div>
              <form onSubmit={submit} className="relative flex flex-col gap-4 rounded-[28px] border border-white/[0.08] bg-[#0c0c13]/90 p-8 pt-10 shadow-[0_40px_80px_-40px_#000] backdrop-blur-xl" noValidate>
                <div className="text-center">
                  <h2 className="text-2xl font-semibold tracking-[-0.02em]">Вход</h2>
                  <p className="mt-1 text-sm text-muted">Вход для модераторов и администраторов</p>
                </div>
                <InputField
                  label="Email или телефон"
                  autoComplete="username"
                  inputMode="email"
                  value={identity}
                  onChange={(event) => setIdentity(event.target.value)}
                  onFocus={() => setFocus('identity')}
                  onBlur={() => setFocus(null)}
                  required
                  autoFocus
                  className="h-11"
                />
                <div className="relative">
                  <InputField
                    label="Пароль"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    onFocus={() => setFocus('password')}
                    onBlur={() => setFocus(null)}
                    onKeyDown={onKey}
                    onKeyUp={onKey}
                    required
                    className="h-11 pr-11"
                    hint={capsLock ? 'Включён Caps Lock' : undefined}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Скрыть пароль' : 'Показать пароль'}
                    aria-pressed={showPassword}
                    className="absolute top-[26px] right-1.5 grid h-8 w-8 place-items-center rounded-lg text-faint hover:bg-white/5 hover:text-ink"
                  >
                    <Icon name={showPassword ? 'eyeOff' : 'eye'} size={16} />
                  </button>
                </div>
                <Turnstile key={captchaKey} onToken={onToken} />
                <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-white/5 bg-black/20 p-3 text-xs leading-relaxed text-muted">
                  <input
                    type="checkbox"
                    checked={accepted}
                    onChange={(event) => setAccepted(event.target.checked)}
                    className="mt-0.5 h-4 w-4 shrink-0 accent-violet-500"
                  />
                  <span>
                    Я прочитал и соблюдаю <TermsDialog onAccept={() => setAccepted(true)} />. Мои действия
                    записываются в журнал.
                  </span>
                </label>
                {error && (
                  <p role="alert" className="flex items-center gap-2 rounded-xl bg-red-500/10 px-3 py-2 text-sm text-red-200">
                    <Icon name="alert" size={15} />
                    {error}
                  </p>
                )}
                <Button
                  type="submit"
                  variant="primary"
                  busy={busy}
                  disabled={!identity || !password || captchaMissing || !accepted}
                  className="h-11 text-[15px]"
                >
                  Войти
                </Button>
              </form>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
