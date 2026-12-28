import { useState, useEffect, useMemo } from 'react';
import {
  Brain,
  Plus,
  Trash2,
  Pin,
  Sparkles,
  Search,
  Edit2,
  Check,
  X,
  Copy,
  MessageSquare,
  MoreHorizontal,
  RefreshCw,
  AlertCircle,
} from 'lucide-react';
import { useMemoryStore } from '@/store/memoryStore';
import { useAuthStore } from '@/store/authStore';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Textarea } from '@/components/ui/Textarea';
import { Select } from '@/components/ui/Select';
import { Switch } from '@/components/ui/Switch';
import { Tabs } from '@/components/ui/Tabs';
import { Dropdown } from '@/components/ui/Dropdown';
import { Modal } from '@/components/ui/Modal';
import { Skeleton } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { toast } from '@/components/ui/Toast';
import {
  SettingsSection,
  SettingsGroup,
  SettingsRow,
} from '@/features/settings/components';
import { cn } from '@/lib/utils/cn';
import styles from './MemoryManager.module.scss';

const CATEGORY_OPTIONS = [
  { value: 'identity', label: 'Identity' },
  { value: 'preference', label: 'Preference' },
  { value: 'project', label: 'Project' },
  { value: 'instruction', label: 'Instruction' },
  { value: 'fact', label: 'Fact' },
];

const TONE_OPTIONS = [
  { value: 'default', label: 'Balanced (Default)' },
  { value: 'concise', label: 'Concise & direct' },
  { value: 'detailed', label: 'Thorough & analytical' },
  { value: 'technical', label: 'Senior engineer' },
  { value: 'casual', label: 'Casual & friendly' },
];

const FILTER_PILLS = [
  { value: 'all', label: 'All' },
  ...CATEGORY_OPTIONS,
];

const CATEGORY_LABELS = Object.fromEntries(
  CATEGORY_OPTIONS.map((opt) => [opt.value, opt.label]),
);

const MAX_MEMORIES = 200;

export function MemoryManager() {
  const { user, updateSettings } = useAuthStore();
  const {
    memories,
    isLoading,
    isSaving,
    isConsolidating,
    error,
    fetchMemories,
    addMemory,
    updateMemory,
    deleteMemory,
    clearAll,
    togglePin,
    consolidateMemories,
  } = useMemoryStore();

  const [activeSubTab, setActiveSubTab] = useState('personalization');

  // Personalization local state
  const savedInstructions = user?.settings?.personalization?.customInstructions || '';
  const savedTone = user?.settings?.personalization?.responseTone || 'default';
  const savedAiMemoryEnabled = user?.settings?.personalization?.aiMemoryEnabled !== false;

  const [customInstructions, setCustomInstructions] = useState(savedInstructions);
  const [responseTone, setResponseTone] = useState(savedTone);
  const [aiMemoryEnabled, setAiMemoryEnabled] = useState(savedAiMemoryEnabled);
  const [isSavingInstructions, setIsSavingInstructions] = useState(false);

  useEffect(() => {
    setCustomInstructions(savedInstructions);
    setResponseTone(savedTone);
    setAiMemoryEnabled(savedAiMemoryEnabled);
  }, [savedInstructions, savedTone, savedAiMemoryEnabled]);

  useEffect(() => {
    fetchMemories();
  }, [fetchMemories]);

  // Memory bank UI state
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isClearConfirmOpen, setIsClearConfirmOpen] = useState(false);
  const [isClearing, setIsClearing] = useState(false);
  const [newFact, setNewFact] = useState('');
  const [newCategory, setNewCategory] = useState('fact');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [expandedId, setExpandedId] = useState(null);
  const [editingId, setEditingId] = useState(null);
  const [editingText, setEditingText] = useState('');

  const isInstructionsDirty = customInstructions.trim() !== savedInstructions.trim();

  const persistPersonalization = async (overrides) =>
    updateSettings({
      personalization: {
        customInstructions: savedInstructions,
        responseTone,
        aiMemoryEnabled,
        ...overrides,
      },
    });

  const handleToggleLearning = async (nextVal) => {
    setAiMemoryEnabled(nextVal);
    const res = await persistPersonalization({ aiMemoryEnabled: nextVal });
    if (res?.success) {
      toast.success(nextVal ? 'Memory learning enabled' : 'Memory learning paused');
    } else {
      setAiMemoryEnabled(!nextVal);
      toast.error('Failed to update memory preference');
    }
  };

  const handleToneChange = async (e) => {
    const nextTone = e.target.value;
    const prevTone = responseTone;
    setResponseTone(nextTone);
    const res = await persistPersonalization({ responseTone: nextTone });
    if (res?.success) {
      toast.success('Response tone updated');
    } else {
      setResponseTone(prevTone);
      toast.error('Failed to update response tone');
    }
  };

  const handleSaveInstructions = async () => {
    setIsSavingInstructions(true);
    const res = await persistPersonalization({
      customInstructions: customInstructions.trim(),
    });
    setIsSavingInstructions(false);
    if (res?.success) {
      toast.success('Global instructions saved');
    } else {
      toast.error('Failed to save global instructions');
    }
  };

  const handleAddSubmit = async (e) => {
    e.preventDefault();
    if (!newFact.trim()) return;
    const created = await addMemory({ fact: newFact.trim(), category: newCategory });
    if (created) {
      setNewFact('');
      setNewCategory('fact');
      setIsAddModalOpen(false);
    }
  };

  const handleStartEdit = (mem) => {
    setExpandedId(null);
    setEditingId(mem._id);
    setEditingText(mem.fact);
  };

  const handleSaveInlineEdit = async (id) => {
    if (!editingText.trim()) return;
    await updateMemory(id, { fact: editingText.trim() });
    setEditingId(null);
    setEditingText('');
  };

  const handleCancelInlineEdit = () => {
    setEditingId(null);
    setEditingText('');
  };

  const handleCopyFact = async (text) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success('Copied to clipboard');
    } catch {
      toast.error('Failed to copy');
    }
  };

  const handleConfirmClearAll = async () => {
    setIsClearing(true);
    await clearAll();
    setIsClearing(false);
    setIsClearConfirmOpen(false);
  };

  const filteredMemories = useMemo(() => {
    const query = searchQuery.toLowerCase().trim();
    return memories.filter((mem) => {
      const matchesCategory = selectedCategory === 'all' || mem.category === selectedCategory;
      const matchesSearch = !query || mem.fact.toLowerCase().includes(query);
      return matchesCategory && matchesSearch;
    });
  }, [memories, searchQuery, selectedCategory]);

  const hasActiveFilters = selectedCategory !== 'all' || searchQuery.trim().length > 0;

  const bankOverflowItems = [
    {
      label: isConsolidating ? 'Consolidating...' : 'Consolidate with AI',
      icon: isConsolidating ? (
        <RefreshCw size={14} className={styles.spinIcon} />
      ) : (
        <Sparkles size={14} />
      ),
      disabled: isConsolidating || memories.length < 2,
      onClick: () => consolidateMemories(),
    },
    { divider: true },
    {
      label: 'Clear all memories',
      icon: <Trash2 size={14} />,
      danger: true,
      disabled: memories.length === 0,
      onClick: () => setIsClearConfirmOpen(true),
    },
  ];

  const subTabs = [
    { id: 'personalization', label: 'Personalization' },
    { id: 'bank', label: `Memory Bank (${memories.length})` },
  ];

  return (
    <div className={styles.container}>
      <Tabs
        items={subTabs}
        value={activeSubTab}
        onChange={setActiveSubTab}
        className={styles.subTabs}
      />

      {activeSubTab === 'personalization' && (
        <div className={styles.stack}>
          <SettingsSection title="Behavior">
            <SettingsGroup>
              <SettingsRow
                title="Auto-learn memories"
                description="Automatically remember your tools, name, and preferences as you chat."
                control={
                  <Switch
                    checked={aiMemoryEnabled}
                    onChange={handleToggleLearning}
                    aria-label="Toggle autonomous memory learning"
                  />
                }
              />
              <SettingsRow
                title="Response tone"
                description="Default communication style across conversations."
                control={
                  <div className={styles.selectControl}>
                    <Select
                      size="sm"
                      value={responseTone}
                      onChange={handleToneChange}
                      options={TONE_OPTIONS}
                      aria-label="Response tone"
                    />
                  </div>
                }
              />
            </SettingsGroup>
          </SettingsSection>

          <SettingsSection title="Global instructions">
            <SettingsGroup padded>
              <Textarea
                aria-label="Global custom instructions"
                placeholder="e.g. Prefer concise answers and production-ready code. Skip long intros."
                value={customInstructions}
                onChange={(e) => setCustomInstructions(e.target.value)}
                rows={4}
                hint="Applied to every conversation alongside retrieved memories."
              />
              <div className={styles.instructionsFooter}>
                <span className={styles.dirtyHint}>
                  {isInstructionsDirty ? 'Unsaved changes' : 'All changes saved'}
                </span>
                <Button
                  variant="primary"
                  size="sm"
                  loading={isSavingInstructions}
                  leftIcon={<Check size={14} />}
                  disabled={!isInstructionsDirty || isSavingInstructions}
                  onClick={handleSaveInstructions}
                >
                  Save
                </Button>
              </div>
            </SettingsGroup>
          </SettingsSection>
        </div>
      )}

      {activeSubTab === 'bank' && (
        <div className={styles.stack}>
          <div className={styles.toolbar}>
            <div className={styles.searchWrap}>
              <Input
                size="sm"
                placeholder="Search memories..."
                aria-label="Search memories by keyword"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                leftIcon={<Search size={14} />}
              />
            </div>

            <div className={styles.toolbarActions}>
              <span className={styles.countLabel}>
                {memories.length} / {MAX_MEMORIES}
              </span>
              <Button
                variant="primary"
                size="sm"
                leftIcon={<Plus size={14} />}
                onClick={() => setIsAddModalOpen(true)}
              >
                Add
              </Button>
              <Dropdown
                portal
                align="right"
                items={bankOverflowItems}
                trigger={
                  <button
                    type="button"
                    className={styles.moreBtn}
                    aria-label="More memory actions"
                    title="More actions"
                  >
                    <MoreHorizontal size={16} />
                  </button>
                }
              />
            </div>
          </div>

          {memories.length > 0 && (
            <div className={styles.filterRow} role="group" aria-label="Filter by category">
              {FILTER_PILLS.map((pill) => (
                <button
                  key={pill.value}
                  type="button"
                  className={cn(
                    styles.filterPill,
                    selectedCategory === pill.value && styles.filterPillActive,
                  )}
                  onClick={() => setSelectedCategory(pill.value)}
                  aria-pressed={selectedCategory === pill.value}
                >
                  {pill.label}
                </button>
              ))}
            </div>
          )}

          {isLoading ? (
            <SettingsGroup>
              {[1, 2, 3].map((row) => (
                <div key={row} className={styles.skeletonRow}>
                  <Skeleton width="10px" height="10px" radius="full" />
                  <Skeleton width="72%" height="14px" radius="sm" />
                </div>
              ))}
            </SettingsGroup>
          ) : error ? (
            <SettingsGroup padded className={styles.errorBox}>
              <div className={styles.errorMessage}>
                <AlertCircle size={16} aria-hidden="true" />
                <span>{error}</span>
              </div>
              <Button
                variant="secondary"
                size="sm"
                leftIcon={<RefreshCw size={14} />}
                onClick={() => fetchMemories()}
              >
                Retry
              </Button>
            </SettingsGroup>
          ) : memories.length === 0 ? (
            <SettingsGroup>
              <EmptyState
                icon={<Brain size={24} />}
                title="No memories yet"
                description="NexAI learns facts automatically as you chat, or you can add one manually."
                action={
                  <Button
                    variant="secondary"
                    size="sm"
                    leftIcon={<Plus size={14} />}
                    onClick={() => setIsAddModalOpen(true)}
                  >
                    Add memory
                  </Button>
                }
              />
            </SettingsGroup>
          ) : filteredMemories.length === 0 ? (
            <SettingsGroup>
              <EmptyState
                icon={<Search size={22} />}
                title="No matching memories"
                description="Try another keyword or clear the active category filter."
                action={
                  hasActiveFilters ? (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        setSearchQuery('');
                        setSelectedCategory('all');
                      }}
                    >
                      Clear filters
                    </Button>
                  ) : null
                }
              />
            </SettingsGroup>
          ) : (
            <SettingsGroup>
              {filteredMemories.map((mem) => {
                const category = mem.category || 'fact';
                const isEditing = editingId === mem._id;
                const isExpanded = expandedId === mem._id && !isEditing;

                const rowMenuItems = [
                  {
                    label: 'Copy fact',
                    icon: <Copy size={14} />,
                    onClick: () => handleCopyFact(mem.fact),
                  },
                  {
                    label: mem.pinned ? 'Unpin' : 'Pin to priority',
                    icon: <Pin size={14} />,
                    onClick: () => togglePin(mem._id),
                  },
                  ...(mem.sourceMessage
                    ? [
                        {
                          label: isExpanded ? 'Hide source' : 'Show source',
                          icon: <MessageSquare size={14} />,
                          onClick: () =>
                            setExpandedId((prev) => (prev === mem._id ? null : mem._id)),
                        },
                      ]
                    : []),
                  { divider: true },
                  {
                    label: 'Delete',
                    icon: <Trash2 size={14} />,
                    danger: true,
                    onClick: () => deleteMemory(mem._id),
                  },
                ];

                return (
                  <div
                    key={mem._id}
                    className={cn(styles.memoryRow, mem.pinned && styles.memoryRowPinned)}
                  >
                    <div className={styles.memoryMain}>
                      <span
                        className={cn(styles.categoryDot, styles[`dot_${category}`] || styles.dot_fact)}
                        title={CATEGORY_LABELS[category] || 'Fact'}
                        aria-hidden="true"
                      />

                      {isEditing ? (
                        <div className={styles.inlineEditRow}>
                          <input
                            type="text"
                            className={styles.inlineEditInput}
                            value={editingText}
                            onChange={(e) => setEditingText(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') handleSaveInlineEdit(mem._id);
                              if (e.key === 'Escape') handleCancelInlineEdit();
                            }}
                            aria-label="Edit memory text"
                            autoFocus
                          />
                          <button
                            type="button"
                            className={cn(styles.rowIconBtn, styles.confirmBtn)}
                            title="Save change"
                            aria-label="Save change"
                            onClick={() => handleSaveInlineEdit(mem._id)}
                          >
                            <Check size={14} />
                          </button>
                          <button
                            type="button"
                            className={styles.rowIconBtn}
                            title="Cancel edit"
                            aria-label="Cancel edit"
                            onClick={handleCancelInlineEdit}
                          >
                            <X size={14} />
                          </button>
                        </div>
                      ) : (
                        <>
                          <button
                            type="button"
                            className={styles.factButton}
                            onClick={() => {
                              if (mem.sourceMessage) {
                                setExpandedId((prev) => (prev === mem._id ? null : mem._id));
                              } else {
                                handleStartEdit(mem);
                              }
                            }}
                            title={
                              mem.sourceMessage ? 'Click to view source' : 'Click to edit'
                            }
                          >
                            <span className={styles.factText}>{mem.fact}</span>
                          </button>

                          <div className={styles.rowMeta}>
                            {mem.pinned && (
                              <span className={styles.pinnedMark} title="Pinned" aria-label="Pinned">
                                <Pin size={12} />
                              </span>
                            )}
                            <div className={styles.hoverActions}>
                              <button
                                type="button"
                                className={styles.rowIconBtn}
                                title="Edit memory"
                                aria-label="Edit memory"
                                onClick={() => handleStartEdit(mem)}
                              >
                                <Edit2 size={13} />
                              </button>
                              <Dropdown
                                portal
                                align="right"
                                items={rowMenuItems}
                                trigger={
                                  <button
                                    type="button"
                                    className={styles.rowIconBtn}
                                    title="Memory actions"
                                    aria-label="Memory actions"
                                  >
                                    <MoreHorizontal size={15} />
                                  </button>
                                }
                              />
                            </div>
                          </div>
                        </>
                      )}
                    </div>

                    {isExpanded && (
                      <div className={styles.detailStrip}>
                        <span className={styles.detailCategory}>
                          {CATEGORY_LABELS[category] || 'Fact'}
                        </span>
                        {mem.sourceMessage && (
                          <span className={styles.sourceQuote}>
                            <MessageSquare size={11} aria-hidden="true" />
                            <span>&ldquo;{mem.sourceMessage}&rdquo;</span>
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </SettingsGroup>
          )}
        </div>
      )}

      {/* Add Memory Modal */}
      <Modal
        open={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        title="Add memory"
        footer={
          <>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setIsAddModalOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              form="add-memory-form"
              variant="primary"
              size="sm"
              loading={isSaving}
              leftIcon={<Plus size={14} />}
              disabled={!newFact.trim() || isSaving}
            >
              Save memory
            </Button>
          </>
        }
      >
        <form id="add-memory-form" onSubmit={handleAddSubmit} className={styles.modalForm}>
          <Input
            label="Fact"
            placeholder="e.g. Prefers React with SCSS modules"
            value={newFact}
            onChange={(e) => setNewFact(e.target.value)}
            autoFocus
            required
          />
          <Select
            label="Category"
            value={newCategory}
            onChange={(e) => setNewCategory(e.target.value)}
            options={CATEGORY_OPTIONS}
          />
        </form>
      </Modal>

      {/* Clear All Confirmation */}
      <ConfirmDialog
        open={isClearConfirmOpen}
        title="Clear all memories?"
        description="This will permanently delete every saved memory from your profile. This action cannot be undone."
        confirmLabel="Clear all"
        tone="danger"
        loading={isClearing}
        onConfirm={handleConfirmClearAll}
        onCancel={() => setIsClearConfirmOpen(false)}
      />
    </div>
  );
}

export default MemoryManager;
