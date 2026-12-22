import React, { useEffect, useState } from 'react';
import { Briefcase, FileText } from 'lucide-react';
import { FranchiseAgreementsManager } from './FranchiseAgreementsManager';
import { OwnershipModelsManager } from './OwnershipModelsManager';

export interface FranchiseAndOwnershipHubProps {
  initialSubTab?: 'contracts' | 'models';
}

export const FranchiseAndOwnershipHub: React.FC<FranchiseAndOwnershipHubProps> = ({
  initialSubTab = 'contracts',
}) => {
  const [subTab, setSubTab] = useState<'contracts' | 'models'>(initialSubTab);

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-2xl p-2 flex flex-wrap items-center gap-2 shadow-2xs">
        <button
          type="button"
          onClick={() => setSubTab('contracts')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
            subTab === 'contracts'
              ? 'bg-slate-900 text-white'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <FileText className="w-4 h-4" />
          <span>Franchise Contracts</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('models')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
            subTab === 'models'
              ? 'bg-slate-900 text-white'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <Briefcase className="w-4 h-4" />
          <span>Ownership Models</span>
        </button>
      </div>

      {subTab === 'contracts' ? (
        <FranchiseAgreementsManager />
      ) : (
        <OwnershipModelsManager />
      )}
    </div>
  );
};
