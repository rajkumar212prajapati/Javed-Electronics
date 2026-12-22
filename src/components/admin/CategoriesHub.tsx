import React, { useEffect, useState } from 'react';
import { FolderTree, Layers } from 'lucide-react';
import { CategoryMasterManager } from './CategoryMasterManager';
import { CategoryApprovalManager } from './CategoryApprovalManager';

export interface CategoriesHubProps {
  initialSubTab?: 'master' | 'formats';
  onOpenProductStudioWithCategory: () => void;
}

export const CategoriesHub: React.FC<CategoriesHubProps> = ({
  initialSubTab = 'master',
  onOpenProductStudioWithCategory,
}) => {
  const [subTab, setSubTab] = useState<'master' | 'formats'>(initialSubTab);

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-2xl p-2 flex flex-wrap items-center gap-2 shadow-2xs">
        <button
          type="button"
          onClick={() => setSubTab('master')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
            subTab === 'master'
              ? 'bg-slate-900 text-white'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <Layers className="w-4 h-4" />
          <span>Categories &amp; Subcategories</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('formats')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
            subTab === 'formats'
              ? 'bg-slate-900 text-white'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <FolderTree className="w-4 h-4" />
          <span>Category Formats &amp; Approvals</span>
        </button>
      </div>

      {subTab === 'master' ? (
        <CategoryMasterManager />
      ) : (
        <CategoryApprovalManager
          onOpenProductStudioWithCategory={onOpenProductStudioWithCategory}
        />
      )}
    </div>
  );
};
