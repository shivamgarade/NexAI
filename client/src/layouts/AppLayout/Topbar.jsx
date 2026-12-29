import { useState, useRef, useEffect, useCallback } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { Menu, MessageSquareDashed, Check, SquarePen, MoreHorizontal, Edit2, Zap } from 'lucide-react';
import { useUiStore } from '@/store/uiStore';
import { useChatStore } from '@/store/chatStore';
import { useWalletStore } from '@/store/walletStore';
import { useIsCoarsePointer } from '@/hooks/useIsMobile';
import { IconButton } from '@/components/ui/IconButton';
import { Sheet } from '@/components/ui/Sheet';
import { ROUTES } from '@/constants/routes';
import { cn } from '@/lib/utils/cn';
import styles from './Topbar.module.scss';

export function Topbar() {
  const navigate = useNavigate();
  const isCoarsePointer = useIsCoarsePointer();
  const setDrawerOpen = useUiStore((state) => state.setDrawerOpen);
  const storeGovernance = useWalletStore((state) => state.governance);
  const quotaRemaining = storeGovernance?.dailyRequestsRemaining ?? 1500;
  const quotaLimit = storeGovernance?.dailyGeminiQuotaLimit ?? 1500;
  const location = useLocation();
  const {
    chats,
    activeChatId,
    isTemporaryChat,
    selectChat,
    startTemporaryChat,
    clearTemporaryChat,
    updateChatTitle,
  } = useChatStore();

  const [isEditing, setIsEditing] = useState(false);
  const [isChatMenuOpen, setIsChatMenuOpen] = useState(false);
  const [titleInput, setTitleInput] = useState('');
  const [justSaved, setJustSaved] = useState(false);
  const inputRef = useRef(null);
  const debounceTimerRef = useRef(null);
  const justSavedTimerRef = useRef(null);
  const lastSavedTitleRef = useRef('');

  const handleToggleTemporaryChat = () => {
    if (isTemporaryChat) {
      clearTemporaryChat();
    } else {
      startTemporaryChat();
    }
  };

  // Determine active conversation title on /chat/:id
  const isChatRoute = location.pathname.startsWith('/chat');
  const pathChatId = location.pathname.split('/')[2];
  const targetChatId = pathChatId || activeChatId;
  const currentChat = isChatRoute && targetChatId
    ? chats.find((c) => c._id === targetChatId)
    : null;

  const chatTitle = isTemporaryChat
    ? 'Temporary Chat'
    : currentChat?.title;

  // Sync title input when currentChat changes or updates externally
  useEffect(() => {
    if (!isEditing && currentChat?.title) {
      setTitleInput(currentChat.title);
      lastSavedTitleRef.current = currentChat.title;
    }
  }, [currentChat?._id, currentChat?.title, isEditing]);

  // Reset editing mode when switching chats
  useEffect(() => {
    setIsEditing(false);
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }
  }, [targetChatId]);

  // Focus and select input text when entering edit mode
  useEffect(() => {
    if (isEditing && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [isEditing]);

  // Cleanup timers on unmount
  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
      if (justSavedTimerRef.current) clearTimeout(justSavedTimerRef.current);
    };
  }, []);

  const saveTitle = useCallback(async (newTitle, exitEdit = false) => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }

    if (!currentChat?._id || isTemporaryChat) {
      if (exitEdit) setIsEditing(false);
      return;
    }

    const trimmed = (newTitle ?? '').trim();
    // If empty, revert to the last saved title
    if (!trimmed) {
      setTitleInput(lastSavedTitleRef.current);
      if (exitEdit) setIsEditing(false);
      return;
    }

    // If unchanged, do not trigger API call
    if (trimmed === lastSavedTitleRef.current) {
      if (exitEdit) setIsEditing(false);
      return;
    }

    const previousTitle = lastSavedTitleRef.current;
    lastSavedTitleRef.current = trimmed;
    if (exitEdit) {
      setIsEditing(false);
    }

    try {
      await updateChatTitle(currentChat._id, trimmed);
      setJustSaved(true);
      if (justSavedTimerRef.current) clearTimeout(justSavedTimerRef.current);
      justSavedTimerRef.current = setTimeout(() => {
        setJustSaved(false);
      }, 1500);
    } catch {
      // Revert on error
      lastSavedTitleRef.current = previousTitle;
      setTitleInput(previousTitle);
    }
  }, [currentChat?._id, isTemporaryChat, updateChatTitle]);

  const handleStartEditing = () => {
    if (isTemporaryChat || !currentChat) return;
    setTitleInput(currentChat.title || '');
    lastSavedTitleRef.current = currentChat.title || '';
    setIsEditing(true);
  };

  const handleTitleChange = (e) => {
    const val = e.target.value;
    setTitleInput(val);

    // Debounce auto-save after user stops typing for 1000ms
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }
    debounceTimerRef.current = setTimeout(() => {
      saveTitle(val, false);
    }, 1000);
  };

  const handleBlur = () => {
    saveTitle(titleInput, true);
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      saveTitle(titleInput, true);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
      setTitleInput(lastSavedTitleRef.current);
      setIsEditing(false);
    }
  };

  return (
    <header className={styles.topbar}>
      <div className={styles.leftGroup}>
        <div className={styles.menuButton}>
          <IconButton
            icon={<Menu size={20} />}
            label="Open navigation drawer"
            onClick={() => setDrawerOpen(true)}
          />
        </div>

        {/* In-place Editable Chat Title (plain text on touch to avoid accidental renames) */}
        {chatTitle ? (
          <div
            className={cn(
              styles.chatTitleWrap,
              isTemporaryChat && styles.temporaryTitle,
              !isTemporaryChat && currentChat && !isCoarsePointer && styles.isEditable,
              isEditing && styles.isEditing
            )}
            onClick={!isEditing && !isTemporaryChat && currentChat && !isCoarsePointer ? handleStartEditing : undefined}
            role={!isTemporaryChat && currentChat && !isEditing && !isCoarsePointer ? 'button' : undefined}
            tabIndex={!isTemporaryChat && currentChat && !isEditing && !isCoarsePointer ? 0 : undefined}
            onKeyDown={!isTemporaryChat && currentChat && !isEditing && !isCoarsePointer ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                handleStartEditing();
              }
            } : undefined}
            title={!isTemporaryChat && currentChat && !isEditing && !isCoarsePointer ? 'Click to rename chat' : undefined}
          >
            {isEditing ? (
              <input
                ref={inputRef}
                type="text"
                className={styles.titleInput}
                value={titleInput}
                onChange={handleTitleChange}
                onBlur={handleBlur}
                onKeyDown={handleKeyDown}
                maxLength={100}
                aria-label="Edit chat title"
              />
            ) : (
              <span className={styles.titleText} title={chatTitle}>
                {chatTitle}
              </span>
            )}

            {justSaved && (
              <Check size={13} className={styles.saveIndicator} title="Saved" aria-label="Saved" />
            )}

            {isTemporaryChat && (
              <span className={styles.tempBadge}>Ephemeral</span>
            )}
          </div>
        ) : (
          (isChatRoute || location.pathname === '/') && (
            <span className={styles.mobileBrandTitle}>NexAI</span>
          )
        )}
      </div>

      {/* Right Group */}
      <div className={styles.rightGroup}>
        {!targetChatId && !isTemporaryChat && (isChatRoute || location.pathname === '/') && (
          <button
            type="button"
            className={styles.mobileQuotaPill}
            onClick={() => navigate(ROUTES.WALLET)}
            title={`Daily Quota: ${quotaRemaining.toLocaleString()} / ${quotaLimit.toLocaleString()} calls remaining`}
            aria-label="View quota and wallet"
          >
            <Zap size={12} className={styles.mobileQuotaIcon} />
            <span>{quotaRemaining.toLocaleString()}</span>
          </button>
        )}
        {isChatRoute && targetChatId && !isTemporaryChat && (
          <IconButton
            icon={<SquarePen size={17} />}
            label="New chat"
            size="sm"
            variant="ghost"
            onClick={() => {
              selectChat(null);
              navigate(ROUTES.CHAT);
            }}
            className={styles.newChatMobileBtn}
          />
        )}
        {isCoarsePointer && isChatRoute && currentChat && !isTemporaryChat && (
          <IconButton
            icon={<MoreHorizontal size={18} />}
            label="Chat options"
            size="sm"
            variant="ghost"
            onClick={() => setIsChatMenuOpen(true)}
            className={styles.newChatMobileBtn}
          />
        )}
        {(isTemporaryChat || (!targetChatId && (isChatRoute || location.pathname === '/'))) && (
          <button
            type="button"
            onClick={handleToggleTemporaryChat}
            className={cn(styles.roundFloatingBtn, isTemporaryChat && styles.activeTempBtn)}
            title={isTemporaryChat ? 'Exit temporary chat' : 'Start temporary chat'}
            aria-label={isTemporaryChat ? 'Exit temporary chat' : 'Start temporary chat'}
          >
            <MessageSquareDashed size={16} />
          </button>
        )}
      </div>

      <Sheet
        open={isChatMenuOpen}
        onClose={() => setIsChatMenuOpen(false)}
        title="Chat options"
        side="bottom"
      >
        <div className={styles.mobileSheetActions}>
          <button
            type="button"
            className={styles.mobileSheetBtn}
            onClick={() => {
              setIsChatMenuOpen(false);
              handleStartEditing();
            }}
          >
            <Edit2 size={16} />
            <span>Rename chat</span>
          </button>
          <button
            type="button"
            className={styles.mobileSheetBtn}
            onClick={() => {
              setIsChatMenuOpen(false);
              selectChat(null);
              navigate(ROUTES.CHAT);
            }}
          >
            <SquarePen size={16} />
            <span>New chat</span>
          </button>
        </div>
      </Sheet>
    </header>
  );
}
