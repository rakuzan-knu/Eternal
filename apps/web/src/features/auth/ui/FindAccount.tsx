import React, { useId, useRef, useState } from 'react';
import { AlertCircle, X, Loader2 } from 'lucide-react';
import { Button } from '../../../shared/ui/Button';
import { FoundUserResponse } from '../model/types';
import { useAuthMutations } from '../api/useAuth';
import axios from 'axios';
import { l10n } from '@/shared/lib/i18n';

interface FindAccountProps {
  onSuccess: (userData: FoundUserResponse) => void;
}

export const FindAccount: React.FC<FindAccountProps> = ({ onSuccess }) => {
  const errorId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [inputValue, setInputValue] = useState('');
  const [error, setError] = useState<string | null>(null);
  const { findAccountMutation } = useAuthMutations();

  const validateInput = (value: string): 'email' | 'phone' | 'invalid' => {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    const phoneRegex = /^\+?[1-9]\d{1,14}$|^[0-9]{10,12}$/;

    const cleanValue = value.replace(/[\s\-()]/g, '');
    if (emailRegex.test(value)) return 'email';
    if (phoneRegex.test(cleanValue)) return 'phone';
    return 'invalid';
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const target = inputValue.trim();

    if (!target) {
      setError('Please enter your email address or phone number.');
      return;
    }

    const inputType = validateInput(target);
    if (inputType === 'invalid') {
      setError('Please enter the correct Email or phone number format.');
      return;
    }

    try {
      setError(null);
      const realUserData = await findAccountMutation.mutateAsync(target);
      onSuccess(realUserData);
    } catch (err) {
      if (
        axios.isAxiosError(err) &&
        err.response?.status === 404 &&
        err.response.data?.errorCode === 'ACCOUNT_NOT_FOUND'
      ) {
        setError('The user with this phone number or e-mail does not exist.');
      } else {
        setError('There was an error searching for your account. Please try again later.');
      }
    }
  };

  const isPending = findAccountMutation.isPending;

  return (
    <form noValidate onSubmit={handleSubmit} className="flex flex-col gap-4">
      <div className="relative">
        <input
          ref={inputRef}
          type="text"
          aria-label={l10n('Email address or phone number')}
          autoComplete="username"
          aria-invalid={Boolean(error)}
          aria-describedby={error ? errorId : undefined}
          value={inputValue}
          disabled={isPending}
          onChange={(e) => {
            setInputValue(e.target.value);
            if (error) setError(null);
          }}
          placeholder={l10n('Email or number')}
          className={`w-full px-4 py-3 bg-[#121214]/60 rounded-xl border text-sm transition-all focus:outline-none placeholder-neutral-600 ${
            error
              ? 'border-red-500/80 focus:border-red-500 shadow-[0_0_10px_rgba(239,68,68,0.15)] pr-10'
              : 'border-neutral-800/80 focus:border-purple-500/80'
          } ${isPending ? 'opacity-50 cursor-not-allowed' : ''}`}
        />
        {inputValue && !isPending && (
          <button
            type="button"
            aria-label={l10n('Clear email address or phone number')}
            onClick={() => {
              setInputValue('');
              setError(null);
              inputRef.current?.focus();
            }}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-500 hover:text-neutral-300 transition-colors"
          >
            <X size={16} />
          </button>
        )}
      </div>

      {error && (
        <div
          id={errorId}
          role="alert"
          className="flex items-start gap-2 text-red-400 text-xs px-1 animate-slideUp"
        >
          <AlertCircle size={14} className="mt-[2px] flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <Button
        type="submit"
        disabled={isPending}
        className="w-full mt-2 flex items-center justify-center gap-2"
      >
        {isPending ? (
          <>
            <Loader2 size={16} className="animate-spin" />
            {l10n('Search account...')}
          </>
        ) : (
          'Continue'
        )}
      </Button>
    </form>
  );
};
