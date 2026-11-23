import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useTrinetraCoach } from '../../features/coach/hooks/useTrinetraCoach';
import {
  TrinetraCoachLayout,
  TrinetraConversationList,
  TrinetraEmptyState,
  TrinetraMessageList,
  TrinetraComposer,
  DeleteConversationModal,
} from '../../design-system/coach';
import { AlertCircle, RefreshCw } from '../../design-system/icons';

export const V3CoachPage: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const {
    conversations,
    activeConversationId,
    messages,
    isLoadingConversations,
    isLoadingHistory,
    isGenerating,
    activeToolActivity,
    errorMessage,
    sendMessage,
    selectConversation,
    startNewConversation,
    renameConversation,
    deleteConversation,
    refreshConversations,
  } = useTrinetraCoach();

  // Handle incoming initial prompt from cross-page navigation
  const initialPromptProcessed = useRef(false);
  useEffect(() => {
    const prompt = (location.state as any)?.initialPrompt;
    if (prompt && !initialPromptProcessed.current && !isLoadingConversations && !isGenerating) {
      initialPromptProcessed.current = true;
      sendMessage(prompt);
      // Clean up location state
      navigate(location.pathname, { replace: true, state: {} });
    }
  }, [location.state, isLoadingConversations, isGenerating, sendMessage, navigate, location.pathname]);

  // Delete modal state
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; title: string } | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const activeConversation = conversations.find((c) => c.id === activeConversationId);
  const activeTitle = activeConversation?.title || (messages.length > 0 ? messages[0].content.substring(0, 30) : 'New Guidance Session');

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    await deleteConversation(deleteTarget.id);
    setIsDeleting(false);
    setDeleteTarget(null);
  };

  return (
    <div className="w-full h-full flex flex-col overflow-hidden relative">
      <TrinetraCoachLayout
        activeTitle={activeTitle}
        onStartNewConversation={startNewConversation}
        sidebar={
          <TrinetraConversationList
            conversations={conversations}
            activeConversationId={activeConversationId}
            onSelectConversation={selectConversation}
            onStartNewConversation={startNewConversation}
            onRenameConversation={renameConversation}
            onRequestDeleteConversation={(id, title) => setDeleteTarget({ id, title })}
            isLoading={isLoadingConversations}
          />
        }
        composer={
          <TrinetraComposer
            onSendMessage={sendMessage}
            isGenerating={isGenerating}
          />
        }
      >
        {/* Global Error Banner */}
        {errorMessage && (
          <div role="alert" className="mx-4 mt-3 p-3 rounded-2xl bg-red-500/10 border border-red-500/20 text-red-300 text-xs font-medium flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-fade-in shrink-0">
            <div className="flex min-w-0 items-center gap-2 break-words">
              <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
              <span>{errorMessage}</span>
            </div>
            <button
              type="button"
              onClick={() => void refreshConversations()}
              className="min-h-[44px] self-start px-2.5 py-1 rounded-xl bg-red-500/20 hover:bg-red-500/30 text-red-200 text-[11px] font-bold flex items-center gap-1 transition-colors shrink-0"
            >
              <RefreshCw className="w-3 h-3" />
              <span>Reload conversations</span>
            </button>
          </div>
        )}

        {/* Main Content: History Loading, Empty State, or Message List */}
        {isLoadingHistory ? (
          <div className="flex-1 flex items-center justify-center py-12">
            <div className="flex flex-col items-center gap-2 text-slate-400 text-xs font-medium">
              <RefreshCw className="w-6 h-6 animate-spin text-indigo-400" />
              <span>Loading conversation history...</span>
            </div>
          </div>
        ) : messages.length === 0 ? (
          <div className="flex-1 overflow-y-auto flex items-center justify-center p-4">
            <TrinetraEmptyState onSelectPrompt={(promptText) => sendMessage(promptText)} />
          </div>
        ) : (
          <div className="flex-1 overflow-hidden flex flex-col min-h-0">
            <TrinetraMessageList
              messages={messages}
              isGenerating={isGenerating}
              activeToolActivity={activeToolActivity}
            />
          </div>
        )}
      </TrinetraCoachLayout>

      {/* Delete Confirmation Modal */}
      <DeleteConversationModal
        isOpen={!!deleteTarget}
        conversationTitle={deleteTarget?.title}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
        isDeleting={isDeleting}
      />
    </div>
  );
};
