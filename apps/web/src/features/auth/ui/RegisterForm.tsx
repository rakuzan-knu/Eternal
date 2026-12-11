import React, { useState, useEffect, useMemo, useRef, useId, useCallback } from 'react';
import { useForm, Controller, Control, UseFormSetValue, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useNavigate, Link } from 'react-router-dom';
import axios from 'axios';
import { useRegistrationPolicy } from '../api/useRegistrationPolicy';
import { useLanguageStore } from '@/shared/lib/language/languageStore';
import {
  calendarBirthDate,
  registrationAgeBand,
  REGISTRATION_TERMS_VERSION,
} from '@social-network/shared-contracts';

import { Input } from '../../../shared/ui/Input';
import { Button } from '../../../shared/ui/Button';
import { Select } from '../../../shared/ui/Select';
import { Turnstile } from '../../../shared/ui/Turnstile';
import { useAuthMutations } from '../api/useAuth';
import { PasswordRequirements } from './PasswordRequirements';

import { RegisterPayload, AuthResponse } from '../api/authApi';
import { registerSchema, BIRTH_MONTHS, type RegisterFields } from '../model/registerSchema';
import { useCheckUsername } from '@/entities/profile/model/useCheckUsername';
import { useAuthStore } from '@/shared/model/useAuthStore';
import { useAccountsStore } from '@/shared/model/useAccountsStore';
import { useDebounce } from '@/shared/lib/useDebounce';

import { HelpCircle, Loader2, Eye, EyeOff, AlertCircle } from 'lucide-react';
import { l10n } from '@/shared/lib/i18n';

const CURRENT_YEAR = new Date().getFullYear();
const YEARS = Array.from({ length: 151 }, (_, i) => String(CURRENT_YEAR - i));

const InfoTooltip: React.FC<{ text: string }> = ({ text }) => {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  return (
    <div ref={containerRef} className="relative flex items-center">
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        aria-label={text}
        aria-expanded={isOpen}
        className={`transition-colors focus-visible:outline-2 focus-visible:outline-purple-400 ${isOpen ? 'text-purple-400' : 'text-neutral-500 hover:text-neutral-300'}`}
      >
        <HelpCircle size={15} />
      </button>
      {isOpen && (
        <div className="absolute z-30 bottom-full left-0 mb-2 p-3 bg-neutral-900 border border-neutral-800 rounded-xl shadow-xl max-w-xs text-xs text-neutral-300 animate-fadeIn">
          {text}
        </div>
      )}
    </div>
  );
};

const UsernameField: React.FC<{
  control: Control<RegisterFields>;
  isUsernameAvailable: boolean | undefined;
  isChecking: boolean;
}> = ({ control, isUsernameAvailable, isChecking }) => {
  return (
    <Controller
      control={control}
      name="username"
      render={({ field, fieldState: { error } }) => {
        const serverError =
          isUsernameAvailable === false ? 'This username is already taken.' : undefined;
        const displayError = error?.message || serverError;

        return (
          <Input
            {...field}
            label={l10n('Username')}
            placeholder="@username"
            autoComplete="username"
            error={displayError}
            className={displayError ? 'border-red-500' : ''}
            rightElement={
              isChecking ? <Loader2 size={16} className="animate-spin text-neutral-500" /> : null
            }
            onChange={(e) => {
              let value = e.target.value;
              if (!value.startsWith('@')) value = '@' + value.replace(/@/g, '');
              field.onChange(value);
            }}
          />
        );
      }}
    />
  );
};

const BirthdayFields: React.FC<{
  control: Control<RegisterFields>;
  setValue: UseFormSetValue<RegisterFields>;
}> = ({ control, setValue }) => {
  const birthdayId = useId();
  const selectedMonth = useWatch({ control, name: 'birthMonth' });
  const selectedYear = useWatch({ control, name: 'birthYear' });
  const selectedDay = useWatch({ control, name: 'birthDay' });

  const daysInMonth = useMemo(() => {
    const monthIndex = BIRTH_MONTHS.findIndex((month) => month === selectedMonth);
    if (monthIndex === -1) return 31;
    const year = parseInt(selectedYear, 10) || 2000;
    return new Date(year, monthIndex + 1, 0).getDate();
  }, [selectedMonth, selectedYear]);

  useEffect(() => {
    if (Number(selectedDay) > daysInMonth) {
      setValue('birthDay', '', { shouldValidate: true });
    }
  }, [selectedDay, daysInMonth, setValue]);

  const daysOptions = Array.from({ length: daysInMonth }, (_, i) => String(i + 1));

  return (
    <div className="grid grid-cols-3 gap-2">
      <Controller
        control={control}
        name="birthMonth"
        render={({ field, fieldState: { error } }) => (
          <div className="min-w-0">
            <Select
              {...field}
              aria-label={l10n('Birth month')}
              aria-invalid={!!error}
              aria-describedby={error ? `${birthdayId}-month-error` : undefined}
              options={[{ value: '', label: 'Month' }, ...BIRTH_MONTHS]}
            />
            {error && (
              <p
                id={`${birthdayId}-month-error`}
                role="alert"
                className="mt-1.5 text-xs text-red-400"
              >
                {error.message}
              </p>
            )}
          </div>
        )}
      />
      <Controller
        control={control}
        name="birthDay"
        render={({ field, fieldState: { error } }) => (
          <div className="min-w-0">
            <Select
              {...field}
              aria-label={l10n('Birth day')}
              aria-invalid={!!error}
              aria-describedby={error ? `${birthdayId}-day-error` : undefined}
              options={[{ value: '', label: 'Day' }, ...daysOptions]}
            />
            {error && (
              <p
                id={`${birthdayId}-day-error`}
                role="alert"
                className="mt-1.5 text-xs text-red-400"
              >
                {error.message}
              </p>
            )}
          </div>
        )}
      />
      <Controller
        control={control}
        name="birthYear"
        render={({ field, fieldState: { error } }) => (
          <div className="min-w-0">
            <Select
              {...field}
              aria-label={l10n('Birth year')}
              aria-invalid={!!error}
              aria-describedby={error ? `${birthdayId}-year-error` : undefined}
              options={[{ value: '', label: 'Year' }, ...YEARS]}
            />
            {error && (
              <p
                id={`${birthdayId}-year-error`}
                role="alert"
                className="mt-1.5 text-xs text-red-400"
              >
                {error.message}
              </p>
            )}
          </div>
        )}
      />
    </div>
  );
};

interface RegisterFormProps {
  onSuccess?: (data: AuthResponse) => void;
  redirectOnSuccess?: boolean;
}

export const RegistrationFields: React.FC<RegisterFormProps> = ({
  onSuccess,
  redirectOnSuccess = true,
}) => {
  const { registerMutation } = useAuthMutations();
  const genderErrorId = useId();
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [turnstileToken, setTurnstileToken] = useState<string | undefined>(undefined);
  const clearTurnstileToken = useCallback(() => setTurnstileToken(undefined), []);
  const [countryOfResidence, setCountryOfResidence] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [guardianApproval, setGuardianApproval] = useState(false);
  const ukrainian = useLanguageStore((state) => state.currentLanguage === 'Українська');

  const navigate = useNavigate();

  const {
    register,
    handleSubmit,
    control,
    setValue,
    formState: { errors, isValid },
  } = useForm<RegisterFields>({
    resolver: zodResolver(registerSchema),
    mode: 'onChange',
    defaultValues: {
      username: '@',
      birthMonth: '',
      birthDay: '',
      birthYear: '',
      gender: '',
      password: '',
      confirmPassword: '',
    },
  });

  const usernameValue = useWatch({ control, name: 'username' });
  const [birthMonth, birthDay, birthYear] = useWatch({
    control,
    name: ['birthMonth', 'birthDay', 'birthYear'],
  });
  const selectedBirthday = calendarBirthDate(
    Number(birthYear),
    BIRTH_MONTHS.findIndex((month) => month === birthMonth),
    Number(birthDay),
  );
  const band = selectedBirthday ? registrationAgeBand(selectedBirthday) : 'UNKNOWN';
  const minor = band === 'AGE_13' || band === 'AGE_14_17';
  useEffect(() => setGuardianApproval(false), [band]);
  const passwordValue = useWatch({ control, name: 'password' });
  const debouncedUsername = useDebounce(usernameValue, 500);

  const { data: usernameStatus, isFetching: isCheckingUsername } = useCheckUsername(
    debouncedUsername,
    !!debouncedUsername && debouncedUsername !== '@' && debouncedUsername.length >= 4,
  );

  const isUsernameTaken = usernameStatus?.isAvailable === false;

  const onSubmit = async (data: RegisterFields) => {
    if (isUsernameTaken) return;
    if (data.gender !== 'Male' && data.gender !== 'Female' && data.gender !== 'Custom') return;
    setServerError(null);
    if (countryOfResidence !== 'UA' || !acceptedTerms || (minor && !guardianApproval)) return;

    const monthIndex = BIRTH_MONTHS.findIndex((month) => month === data.birthMonth);
    const birthday = calendarBirthDate(Number(data.birthYear), monthIndex, Number(data.birthDay));
    if (!birthday) return;
    const birthDate = birthday.toISOString();

    const cleanUsername = data.username.replace(/^@+/, '').trim();
    const displayName = `${data.firstName.trim()} ${data.lastName.trim()}`.trim() || undefined;

    const payload: RegisterPayload = {
      email: data.identity.trim().toLowerCase(),
      username: cleanUsername,
      displayName,
      password: data.password,
      birthDate,
      gender: data.gender,
      turnstileToken,
      admission: {
        countryOfResidence: 'UA',
        termsVersion: REGISTRATION_TERMS_VERSION,
        acceptedTerms: true,
        privacyNoticeAcknowledged: true,
        contractingRole: band === 'AGE_13' ? 'PARENT_FOR_CHILD' : 'SELF',
        guardianApproval: minor && guardianApproval,
      },
    };

    registerMutation.mutate(payload, {
      onSuccess: (responseData: AuthResponse) => {
        localStorage.setItem('accessToken', responseData.accessToken);
        localStorage.removeItem('refreshToken');
        useAuthStore.getState().setAuth(responseData.user.id);
        useAccountsStore.getState().upsertAccount({
          id: responseData.user.id,
          username: responseData.user.username,
          displayName: responseData.user.displayName,
          avatar: responseData.user.avatar ?? null,
        });
        onSuccess?.(responseData);
        if (redirectOnSuccess) {
          navigate('/feed');
        }
      },
      onError: (error) => {
        if (axios.isAxiosError(error)) {
          const status = error.response?.status;
          const message = error.response?.data?.message;

          if (error.response?.data?.errorCode === 'ACCOUNT_CREATED_SIGN_IN') {
            setServerError(
              ukrainian
                ? 'Акаунт створено, але вхід тимчасово недоступний. Спробуйте увійти через форму входу.'
                : 'Your account was created, but sign-in is temporarily unavailable. Please use the sign-in form.',
            );
            return;
          }

          if (status === 409) {
            setServerError(
              typeof message === 'string'
                ? message
                : 'This Email, phone number or username is already taken.',
            );
          } else if (status === 400) {
            if (Array.isArray(message)) {
              setServerError(message.join(', '));
            } else if (typeof message === 'string') {
              setServerError(message);
            } else {
              setServerError('Data validation error. Please check the entered fields.');
            }
          } else {
            setServerError(
              typeof message === 'string'
                ? message
                : 'The server is unavailable or an internal error has occurred. Please try again later.',
            );
          }
        } else {
          setServerError('An unexpected error occurred.');
        }
      },
    });
  };

  const isUsernameAvailable = usernameStatus?.isAvailable;
  const isFormDisabled =
    !isValid ||
    isCheckingUsername ||
    isUsernameAvailable === false ||
    countryOfResidence !== 'UA' ||
    !acceptedTerms ||
    (minor && !guardianApproval);

  return (
    <form
      noValidate
      onSubmit={handleSubmit(onSubmit)}
      className="flex flex-col gap-4 text-left w-full max-w-md mx-auto"
    >
      {serverError && (
        <div
          role="alert"
          className="p-3.5 bg-red-500/10 border border-red-500/20 rounded-xl flex items-start gap-2.5 text-xs text-neutral-300 animate-fadeIn"
        >
          <AlertCircle size={16} className="text-red-500 mt-0.5 shrink-0" />
          <div className="text-left leading-relaxed">{serverError}</div>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3">
        <Input
          label={l10n('Name')}
          placeholder={l10n('First name')}
          autoComplete="given-name"
          autoCapitalize="words"
          autoCorrect="off"
          {...register('firstName', {
            onBlur: (e) => setValue('firstName', e.target.value.trim(), { shouldValidate: true }),
          })}
          error={errors.firstName?.message}
        />
        <Input
          label={l10n('Last name')}
          placeholder={l10n('Last name')}
          autoComplete="family-name"
          autoCapitalize="words"
          autoCorrect="off"
          {...register('lastName', {
            onBlur: (e) => setValue('lastName', e.target.value.trim(), { shouldValidate: true }),
          })}
          error={errors.lastName?.message}
        />
      </div>

      <UsernameField
        control={control}
        isUsernameAvailable={isUsernameAvailable}
        isChecking={isCheckingUsername}
      />

      <div className="flex flex-col gap-1.5">
        <div className="flex items-center gap-1.5">
          <span className="text-xs font-semibold text-neutral-400 uppercase tracking-wider">
            {l10n('Birthday')}
          </span>
          <InfoTooltip text="Providing your birthday helps make sure you get the right experience for your age." />
        </div>
        <BirthdayFields control={control} setValue={setValue} />
      </div>

      <div className="flex flex-col gap-1.5">
        <div className="flex items-center gap-1.5">
          <span className="text-xs font-semibold text-neutral-400 uppercase tracking-wider">
            {l10n('Gender')}
          </span>
          <InfoTooltip text="You can change who sees your gender on your profile later." />
        </div>
        <Controller
          control={control}
          name="gender"
          render={({ field, fieldState: { error } }) => (
            <div>
              <Select
                {...field}
                aria-label={l10n('Gender')}
                aria-invalid={!!error}
                aria-describedby={error ? genderErrorId : undefined}
                options={[{ value: '', label: 'Select gender' }, 'Male', 'Female', 'Custom']}
              />
              {error && (
                <p id={genderErrorId} role="alert" className="mt-1.5 text-xs text-red-400">
                  {error.message}
                </p>
              )}
            </div>
          )}
        />
      </div>

      <Input
        label={l10n('Mobile number or email')}
        placeholder={l10n('Mobile number or email')}
        autoComplete="email"
        {...register('identity', {
          onBlur: (e) => setValue('identity', e.target.value.trim(), { shouldValidate: true }),
        })}
        error={errors.identity?.message}
      />

      <Input
        label={l10n('Password')}
        placeholder={l10n('New password')}
        type={showPassword ? 'text' : 'password'}
        autoComplete="new-password"
        aria-describedby="register-password-requirements"
        {...register('password', { deps: ['confirmPassword'] })}
        error={errors.password?.message}
        rightElement={
          <button
            type="button"
            onClick={() => setShowPassword(!showPassword)}
            aria-label={showPassword ? 'Hide password' : 'Show password'}
            aria-pressed={showPassword}
            className="text-neutral-500 hover:text-neutral-300 transition-colors focus-visible:outline-2 focus-visible:outline-purple-400 flex items-center justify-center"
          >
            {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
          </button>
        }
      />

      <PasswordRequirements password={passwordValue || ''} />

      <Input
        label={l10n('Confirm Password')}
        placeholder={l10n('Repeat your password')}
        type={showConfirmPassword ? 'text' : 'password'}
        autoComplete="new-password"
        {...register('confirmPassword')}
        error={errors.confirmPassword?.message}
        rightElement={
          <button
            type="button"
            onClick={() => setShowConfirmPassword(!showConfirmPassword)}
            aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
            aria-pressed={showConfirmPassword}
            className="text-neutral-500 hover:text-neutral-300 transition-colors focus-visible:outline-2 focus-visible:outline-purple-400 flex items-center justify-center"
          >
            {showConfirmPassword ? <EyeOff size={16} /> : <Eye size={16} />}
          </button>
        }
      />

      <div className="flex flex-col gap-2">
        <span className="text-sm text-neutral-300">
          {ukrainian ? 'Країна проживання' : 'Country of residence'}
        </span>
        <Select
          aria-label={ukrainian ? 'Країна проживання' : 'Country of residence'}
          value={countryOfResidence}
          onChange={setCountryOfResidence}
          options={[
            { value: '', label: ukrainian ? 'Оберіть країну' : 'Select your country' },
            { value: 'UA', label: ukrainian ? 'Україна' : 'Ukraine' },
            { value: 'OTHER', label: ukrainian ? 'Інша країна' : 'Another country' },
          ]}
        />
        {countryOfResidence === 'OTHER' && (
          <p role="status" className="text-sm text-neutral-300">
            {ukrainian
              ? 'Перший запуск доступний для мешканців України.'
              : 'The initial launch is available to residents of Ukraine.'}
          </p>
        )}
      </div>

      {minor && (
        <label className="flex items-start gap-2 text-sm text-neutral-300">
          <input
            type="checkbox"
            checked={guardianApproval}
            onChange={(event) => setGuardianApproval(event.target.checked)}
            className="mt-1"
          />
          {band === 'AGE_13'
            ? ukrainian
              ? 'Я є одним із батьків або законним представником цієї дитини та приймаю умови від її імені.'
              : 'I am this child’s parent or legal guardian and accept the terms on their behalf.'
            : ukrainian
              ? 'Мої батьки або законний представник прочитали умови та погодили моє користування Eternal.'
              : 'My parent or legal guardian has read the terms and agreed to my use of Eternal.'}
        </label>
      )}

      <label className="flex items-start gap-2 text-sm text-neutral-300">
        <input
          type="checkbox"
          checked={acceptedTerms}
          onChange={(event) => setAcceptedTerms(event.target.checked)}
          className="mt-1"
        />
        {ukrainian
          ? 'Я приймаю Умови користування та ознайомився/ознайомилася з Політикою приватності.'
          : 'I accept the Terms of Use and have read the Privacy Policy.'}
      </label>
      <p className="text-xs text-neutral-500 leading-relaxed mt-1">
        <Link to="/terms" target="_blank" className="text-purple-400 font-medium hover:underline">
          {ukrainian ? 'Умови користування' : 'Terms'}
        </Link>
        ,{' '}
        <Link to="/privacy" target="_blank" className="text-purple-400 font-medium hover:underline">
          {ukrainian ? 'Політика приватності' : 'Privacy Policy'}
        </Link>
      </p>

      <Turnstile
        onVerify={setTurnstileToken}
        onError={clearTurnstileToken}
        onExpire={clearTurnstileToken}
      />

      <Button
        type="submit"
        className={`mt-4 transition-all duration-200 ${isFormDisabled ? 'opacity-40 cursor-not-allowed select-none' : 'active:scale-[0.98]'}`}
        loading={registerMutation.isPending}
        disabled={isFormDisabled}
      >
        {ukrainian ? 'Створити акаунт' : 'Create Account'}
      </Button>
    </form>
  );
};

export const RegisterForm: React.FC<RegisterFormProps> = (props) => {
  const policy = useRegistrationPolicy();
  const language = useLanguageStore((state) => state.currentLanguage);
  const ukrainian = language === 'Українська';
  const titleId = useId();
  if (policy.isSuccess && policy.data.registrationOpen) return <RegistrationFields {...props} />;
  const title = ukrainian
    ? 'Нові реєстрації тимчасово недоступні'
    : 'New registrations are temporarily unavailable';
  const message = policy.isPending
    ? ukrainian
      ? 'Перевіряємо доступність реєстрації…'
      : 'Checking registration availability…'
    : policy.isError
      ? ukrainian
        ? 'Не вдалося перевірити доступність. Реєстрація залишається закритою; спробуйте ще раз.'
        : 'Availability could not be checked. Registration remains closed; please try again.'
      : ukrainian
        ? 'Ми перевіряємо регіональні вимоги до допуску й захисту неповнолітніх. Наразі жоден ринок не відкрито для нових реєстрацій.'
        : 'We are reviewing regional admission requirements and protections for minors. No market is currently open for new registrations.';
  return (
    <section
      aria-labelledby={titleId}
      className="flex flex-col gap-4 text-left w-full max-w-md mx-auto"
    >
      <h3 id={titleId} className="text-lg font-semibold text-white">
        {title}
      </h3>
      <p
        role={policy.isError ? 'alert' : 'status'}
        className="text-sm text-neutral-300 leading-relaxed"
      >
        {message}
      </p>
      <p className="text-sm text-neutral-400 leading-relaxed">
        {ukrainian
          ? 'Наявні акаунти можуть входити, експортувати свої дані та користуватися налаштуваннями приватності. Запити на видалення й інші звернення щодо ваших прав залишаються доступними.'
          : 'Existing accounts can still sign in, export their data, and use privacy settings. Deletion requests and other privacy-rights requests remain available.'}
      </p>
      <Link
        to="/login"
        className="text-sm text-purple-400 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4"
      >
        {ukrainian ? 'Увійти в наявний акаунт' : 'Sign in to an existing account'}
      </Link>
      <a
        href="mailto:eternalnet.support@proton.me"
        className="text-sm text-purple-400 break-all hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4"
      >
        {l10n('eternalnet.support@proton.me')}
      </a>
      {policy.isError && (
        <Button
          type="button"
          variant="secondary"
          onClick={() => {
            void policy.refetch();
          }}
          loading={policy.isFetching}
        >
          {ukrainian ? 'Спробувати ще раз' : 'Try again'}
        </Button>
      )}
    </section>
  );
};
