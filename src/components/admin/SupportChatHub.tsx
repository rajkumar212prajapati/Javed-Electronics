import React, { useEffect, useState } from 'react';
import { Bot, Headphones } from 'lucide-react';
import { StudioLiveChatManager } from './StudioLiveChatManager';
import { ChatbotAiTrainingManager } from './ChatbotAiTrainingManager';

export interface SupportChatHubProps {
  initialSubTab?: 'live_chat' | 'ai_training';
}

export const SupportChatHub: React.FC<SupportChatHubProps> = ({
  initialSubTab = 'live_chat',
}) => {
  const [subTab, setSubTab] = useState<'live_chat' | 'ai_training'>(initialSubTab);

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-2xl p-2 flex flex-wrap items-center gap-2 shadow-2xs">
        <button
          type="button"
          onClick={() => setSubTab('live_chat')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
            subTab === 'live_chat'
              ? 'bg-slate-900 text-white'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <Headphones className="w-4 h-4" />
          <span>Executive Live Chat</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('ai_training')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
            subTab === 'ai_training'
              ? 'bg-slate-900 text-white'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <Bot className="w-4 h-4" />
          <span>Chatbot AI &amp; Training</span>
        </button>
      </div>

      {subTab === 'live_chat' ? (
        <StudioLiveChatManager />
      ) : (
        <ChatbotAiTrainingManager />
      )}
    </div>
  );
};
