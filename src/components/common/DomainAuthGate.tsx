import React from 'react';
import {
  ShieldCheck,
  KeyRound,
  PackageCheck,
  ArrowRight,
  Globe,
  RotateCcw,
} from 'lucide-react';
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
  primaryRootDomain = PRIMARY_ROOT_DOMAIN,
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
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#0F7652] text-white flex items-center justify-center font-semibold text-sm shrink-0">
              JE
            </div>
            <span className="text-sm font-semibold text-slate-900 truncate">
              Javed Electronics
            </span>
          </div>

          <div className="flex items-center gap-4 text-xs">
            <span className="font-mono text-slate-500 hidden sm:inline">{mapping.hostname}</span>
            {isSimulated && onExitSimulation && (
              <button
                type="button"
                onClick={onExitSimulation}
                className="text-slate-600 hover:text-slate-900 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Exit simulation</span>
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-6">
        <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-7 space-y-6">
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <ShieldCheck className="w-4 h-4 text-[#0F7652]" />
              <span>Protected Operational Portal</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono text-slate-700">{mapping.hostname}</span>
            </div>
            <h1 className="text-xl font-semibold text-slate-900">{mapping.label}</h1>
            <p className="text-sm text-slate-600 leading-relaxed">{mapping.description}</p>
          </div>

          <div className="border-t border-slate-100 pt-4 space-y-2.5">
            <button
              type="button"
              onClick={onOpenOperationalLogin}
              className="w-full py-2.5 px-4 rounded-lg bg-[#0F7652] hover:bg-[#0c6143] text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <KeyRound className="w-4 h-4" />
              <span>Sign In to {mapping.label}</span>
              <ArrowRight className="w-4 h-4" />
            </button>

            {isWarehouse && onOpenPackerLogin && (
              <button
                type="button"
                onClick={onOpenPackerLogin}
                className="w-full py-2.5 px-4 rounded-lg bg-white hover:bg-slate-50 text-slate-800 border border-slate-200 text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <PackageCheck className="w-4 h-4 text-[#0F7652]" />
                <span>Packer Login (Mobile + Store Desk OTP)</span>
              </button>
            )}
          </div>

          <div className="border-t border-slate-100 pt-4 flex items-center justify-between gap-3 text-xs text-slate-500">
            <span>Looking for online shopping?</span>
            <button
              type="button"
              onClick={onOpenStorefront}
              className="text-[#0F7652] hover:underline font-medium inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <Globe className="w-3.5 h-3.5" />
              <span>www.{primaryRootDomain}</span>
            </button>
          </div>
        </div>
      </main>
    </div>
  );
};
