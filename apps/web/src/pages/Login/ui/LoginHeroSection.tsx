import React from 'react';
import { l10n } from '@/shared/lib/i18n';

export const HeroSection: React.FC = () => {
  return (
    <div className="max-w-md select-none text-left z-10">
      <h1 className="text-5xl md:text-6xl font-extrabold tracking-tight text-white leading-[1.1] mb-6">
        {l10n('Connect|hero')} <br /> {l10n('with|hero')}{' '}
        <span className="text-transparent bg-clip-text bg-gradient-to-r from-purple-400 to-indigo-400">
          {l10n('people|hero')}
        </span>{' '}
        <br /> {l10n('who matter.|hero')}
      </h1>
      <p className="text-lg text-neutral-500 font-medium">
        {l10n('The place where ideas live and communities thrive.')}
      </p>
    </div>
  );
};
