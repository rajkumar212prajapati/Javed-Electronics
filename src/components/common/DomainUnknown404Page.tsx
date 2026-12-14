import React from 'react';
import { Globe, ArrowRight, RotateCcw, ShieldAlert } from 'lucide-react';
import { PRIMARY_ROOT_DOMAIN } from '../../config/domains';

interface DomainUnknown404PageProps {
  hostname: string;
  isSimulated: boolean;
  primaryRootDomain?: string;
  onExitSimulation?: () => void;
}

export const DomainUnknown404Page: React.FC<DomainUnknown404PageProps> = ({
  hostname,
  isSimulated,
  primaryRootDomain = PRIMARY_ROOT_DOMAIN,
  onExitSimulation,
}) => {
  const storefrontUrl = `https://www.${primaryRootDomain}/`;

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <header className="bg-white border-b border-slate-200 px-6 py-4">
        <div className="max-w-5xl mx-auto flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#0F7652] text-white flex items-center justify-center font-semibold text-sm">
              JE
            </div>
            <span className="text-sm font-semibold text-slate-900">Javed Electronics</span>
          </div>
          <a
            href={storefrontUrl}
            className="text-xs font-medium text-[#0F7652] hover:underline whitespace-nowrap"
          >
            www.{primaryRootDomain}
          </a>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-6">
        <div className="w-full max-w-lg bg-white border border-slate-200 rounded-xl p-8 space-y-6">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 flex items-center justify-center shrink-0">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xs font-mono text-rose-700 tabular-nums">HTTP 404 · Unrecognized Host</div>
              <h1 className="text-xl font-semibold text-slate-900 mt-0.5">
                Domain Not Configured
              </h1>
            </div>
          </div>

          <p className="text-sm text-slate-600 leading-relaxed">
            The requested address{' '}
            <span className="font-mono text-slate-900 font-medium break-all">
              {hostname || 'unknown-host'}
            </span>{' '}
            is not linked to an active Javed Electronics storefront or operational portal.
          </p>

          <div className="border-t border-slate-100 pt-4 space-y-2 text-xs text-slate-500">
            <div className="font-medium text-slate-700">Authorized Application Domains</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 font-mono text-[11px]">
              <span>www.{primaryRootDomain}</span>
              <span>admin.{primaryRootDomain}</span>
              <span>warehouse.{primaryRootDomain}</span>
              <span>store.{primaryRootDomain}</span>
              <span>rider.{primaryRootDomain}</span>
              <span>ops.{primaryRootDomain}</span>
              <span>finance.{primaryRootDomain}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            {isSimulated && onExitSimulation ? (
              <button
                type="button"
                onClick={onExitSimulation}
                className="px-4 py-2.5 rounded-lg bg-[#0F7652] hover:bg-[#0c6143] text-white text-xs font-medium inline-flex items-center gap-2 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Exit Simulated Domain</span>
              </button>
            ) : (
              <a
                href={storefrontUrl}
                className="px-4 py-2.5 rounded-lg bg-[#0F7652] hover:bg-[#0c6143] text-white text-xs font-medium inline-flex items-center gap-2 transition-colors"
              >
                <Globe className="w-3.5 h-3.5" />
                <span>Go to Customer Storefront</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </a>
            )}
          </div>
        </div>
      </main>
    </div>
  );
};
