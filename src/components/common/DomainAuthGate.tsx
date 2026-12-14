import React from 'react';
import type { DomainMappingRecord } from '../../types/domainRouting';
import { PRIMARY_ROOT_DOMAIN } from '../../config/domains';

interface DomainAuthGateProps {
  mapping: DomainMappingRecord;
  isSimulated: boolean;
  primaryRootDomain?: string;
  onOpenOperationalLogin: () => void;
  onOpenPackerLogin?: () => void;
  onOpenStorefront: () => void;
  onExitSimulation?: () => void;
}

export const DomainAuthGate: React.FC<DomainAuthGateProps> = ({
  mapping,
  isSimulated,
  primaryRootDomain: _primaryRootDomain = PRIMARY_ROOT_DOMAIN,
  onOpenOperationalLogin,
  onOpenPackerLogin,
  onOpenStorefront,
  onExitSimulation,
}) => {
  const isWarehouse = mapping.module === 'warehouse';

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <header className="bg-white border-b border-slate-200 px-6 py-4">
        <div className="max-w-5xl mx-auto flex items-center justify-between gap-4">
          <span className="text-sm font-semibold text-slate-900 tracking-tight whitespace-nowrap">
            Javed Electronics
          </span>

          {isSimulated && onExitSimulation && (
            <button
              type="button"
              onClick={onExitSimulation}
              className="text-xs text-slate-500 hover:text-slate-900 transition-colors cursor-pointer whitespace-nowrap"
            >
              Exit preview
            </button>
          )}
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-5 py-12">
        <div className="w-full max-w-sm bg-white border border-slate-200 rounded-xl p-7 sm:p-8 space-y-6">
          <div className="space-y-1.5 text-center">
            <h1 className="text-xl font-semibold text-slate-900 tracking-tight">
              {mapping.label}
            </h1>
            <p className="text-sm text-slate-500">
              Sign in to continue
            </p>
          </div>

          <div className="space-y-2.5">
            <button
              type="button"
              onClick={onOpenOperationalLogin}
              className="w-full min-h-[44px] py-2.5 px-5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-medium transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
            >
              Sign In
            </button>

            {isWarehouse && onOpenPackerLogin && (
              <button
                type="button"
                onClick={onOpenPackerLogin}
                className="w-full min-h-[44px] py-2.5 px-5 rounded-lg bg-white hover:bg-slate-50 text-slate-800 border border-slate-200 text-sm font-medium transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
              >
                Packer Sign In
              </button>
            )}
          </div>

          <div className="pt-2 text-center">
            <button
              type="button"
              onClick={onOpenStorefront}
              className="text-xs text-slate-500 hover:text-slate-900 transition-colors cursor-pointer whitespace-nowrap"
            >
              Go to Store
            </button>
          </div>
        </div>
      </main>
    </div>
  );
};
