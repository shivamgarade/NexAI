import { useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Palette,
  Sparkles,
  Globe,
  User,
  ArrowRight,
  Cpu,
  Brain,
  ShieldCheck,
  Check,
  Sun,
  Moon,
  Download,
  Smartphone,
  Zap,
} from 'lucide-react';
import { PageHeader } from '@/components/common/PageHeader';
import { Card } from '@/components/ui/Card';
import { Switch } from '@/components/ui/Switch';
import { Select } from '@/components/ui/Select';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { toast } from '@/components/ui/Toast';
import { useTheme } from '@/hooks/useTheme';
import { usePWAInstall } from '@/hooks/usePWAInstall';
import { useAuthStore } from '@/store/authStore';
import { useChatStore } from '@/store/chatStore';
import { useWalletStore } from '@/store/walletStore';
import { MemoryManager } from '@/features/memory';
import { ImageSettingsSection } from '@/features/images';
import { BrandPalettePicker } from '@/components/common/BrandPalettePicker';
import { ROUTES } from '@/constants/routes';
import { cn } from '@/lib/utils/cn';
import styles from './SettingsPage.module.scss';

const SETTINGS_TABS = [
  {
    id: 'general',
    label: 'General',
    description: 'Appearance & workspace profile',
    icon: Palette,
  },
  {
    id: 'intelligence',
    label: 'AI & Intelligence',
    description: 'Models, reasoning & autonomous tools',
    icon: Sparkles,
  },
  {
    id: 'memory',
    label: 'Personalization & Memory',
    description: 'Cross-chat memory bank & custom directives',
    icon: Brain,
  },
  {
    id: 'quota',
    label: 'Account & Quota',
    description: 'Gemini free-tier allowance & token usage',
    icon: ShieldCheck,
  },
];

export default function SettingsPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get('tab') || 'general';

  const { isDark, toggleTheme } = useTheme();
  const { isInstallable, isInstalled, promptInstall } = usePWAInstall();
  const { user, updateSettings } = useAuthStore();
  const { thinkingLevel, setThinkingLevel, isSimulation, toggleSimulation } = useChatStore();
  const { governance, wallet, fetchWallet, updateGovernanceMode } = useWalletStore();

  useEffect(() => {
    fetchWallet();
  }, [fetchWallet]);

  const isQuotaFree = governance?.billingEnforcementMode !== 'credit_strict';

  const handleToggleBillingMode = async () => {
    const nextMode = isQuotaFree ? 'credit_strict' : 'quota_free';
    const res = await updateGovernanceMode(nextMode);
    if (res.success) {
      toast.success(
        nextMode === 'quota_free'
          ? 'Quota-Free Mode activated (1,500 Daily Free Gemini Requests)'
          : 'Credit-Strict Mode activated (Tokens deducted from balance)',
      );
    } else {
      toast.error(res.error || 'Failed to update billing mode');
    }
  };

  const currentModel = user?.settings?.defaultModel || 'flash';
  const webSearchDefaultOn = user?.settings?.webSearchDefaultOn !== false;
  const toolExecutionMode = user?.settings?.toolExecutionMode || 'auto';

  const dailyLimit = governance?.dailyGeminiQuotaLimit || 1500;
  const requestsRemaining = governance?.dailyRequestsRemaining ?? dailyLimit;
  const totalTokens = wallet?.totalTokensConsumed ?? user?.wallet?.totalTokensConsumed ?? 0;

  const handleTabChange = (tabId) => {
    setSearchParams({ tab: tabId });
  };

  const handleThemeChange = async () => {
    toggleTheme();
    const nextTheme = isDark ? 'light' : 'dark';
    if (user) {
      await updateSettings({ theme: nextTheme });
    }
  };

  const handleSelectThemeMode = async (mode) => {
    if ((mode === 'dark' && !isDark) || (mode === 'light' && isDark)) {
      toggleTheme();
      if (user) {
        await updateSettings({ theme: mode });
      }
    }
  };

  const handleModelChange = async (e) => {
    const newModel = e.target.value;
    const res = await updateSettings({ defaultModel: newModel });
    if (res.success) {
      toast.success('Default model preference updated');
    } else {
      toast.error('Failed to update preference');
    }
  };

  const handleToolExecutionModeChange = async (e) => {
    const newMode = e.target.value;
    const res = await updateSettings({ toolExecutionMode: newMode });
    if (res.success) {
      toast.success('Tool execution policy updated');
    } else {
      toast.error('Failed to update tool policy');
    }
  };

  const handleThinkingChange = async (e) => {
    const level = e.target.value;
    setThinkingLevel(level);
    const res = await updateSettings({ thinkingLevel: level });
    if (res.success) {
      toast.success(`Thinking depth set to ${level.toUpperCase()}`);
    }
  };

  const handleWebSearchToggle = async () => {
    const nextVal = !webSearchDefaultOn;
    const res = await updateSettings({ webSearchDefaultOn: nextVal });
    if (res.success) {
      toast.success(nextVal ? 'Web search default enabled' : 'Web search default disabled');
    }
  };

  return (
    <div className={styles.container}>
      <PageHeader
        title="Settings & Preferences"
        description="Configure your appearance, default AI engine, thinking levels, memory directives, and API quota."
      />

      <div className={styles.settingsLayout}>
        {/* Responsive Tab Navigation */}
        <nav className={styles.tabNav} aria-label="Settings navigation">
          {SETTINGS_TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                className={cn(styles.tabBtn, isActive && styles.activeTab)}
                onClick={() => handleTabChange(tab.id)}
              >
                <div className={styles.tabIconWrapper}>
                  <Icon size={18} />
                </div>
                <div className={styles.tabLabelGroup}>
                  <span className={styles.tabTitle}>{tab.label}</span>
                  <span className={styles.tabSubtitle}>{tab.description}</span>
                </div>
              </button>
            );
          })}
        </nav>

        {/* Tab Content Display Area */}
        <main className={styles.tabContentPanel}>
          {/* TAB 1: GENERAL & APPEARANCE */}
          {activeTab === 'general' && (
            <div className={styles.tabSectionStack}>
              <Card padding="md" className={styles.sectionCard}>
                <Card.Header>
                  <div className={styles.cardHeaderContent}>
                    <div className={styles.headerIcon}>
                      <Palette size={18} />
                    </div>
                    <div className={styles.headerText}>
                      <h3 className={styles.cardTitle}>Appearance & Theme</h3>
                      <p className={styles.cardSubtitle}>
                        Select your preferred workspace visual tone
                      </p>
                    </div>
                  </div>
                </Card.Header>
                <Card.Body className={styles.cardBody}>
                  <div className={styles.themeSelectorGrid}>
                    <button
                      type="button"
                      className={cn(styles.themePreviewCard, isDark && styles.selectedTheme)}
                      onClick={() => handleSelectThemeMode('dark')}
                    >
                      <div className={styles.themeCardHeader}>
                        <Moon size={16} />
                        <span>Dark Modern</span>
                        {isDark && <Check size={14} className={styles.checkIcon} />}
                      </div>
                      <div className={styles.themeMiniPreviewDark}>
                        <div className={styles.previewSidebar} />
                        <div className={styles.previewCanvas}>
                          <div className={styles.previewHeader} />
                          <div className={styles.previewBubble} />
                        </div>
                      </div>
                    </button>

                    <button
                      type="button"
                      className={cn(styles.themePreviewCard, !isDark && styles.selectedTheme)}
                      onClick={() => handleSelectThemeMode('light')}
                    >
                      <div className={styles.themeCardHeader}>
                        <Sun size={16} />
                        <span>Light Mode</span>
                        {!isDark && <Check size={14} className={styles.checkIcon} />}
                      </div>
                      <div className={styles.themeMiniPreviewLight}>
                        <div className={styles.previewSidebar} />
                        <div className={styles.previewCanvas}>
                          <div className={styles.previewHeader} />
                          <div className={styles.previewBubble} />
                        </div>
                      </div>
                    </button>
                  </div>

                  <div className={styles.settingRow} style={{ flexDirection: 'column', alignItems: 'stretch', gap: 'var(--space-3)' }}>
                    <div className={styles.settingInfo}>
                      <span className={styles.settingLabel}>Brand Color Palette</span>
                      <span className={styles.settingDesc}>
                        Pick your preferred workspace color identity. Changes apply live in both dark and light modes.
                      </span>
                    </div>
                    <BrandPalettePicker />
                  </div>

                  <div className={styles.settingRow}>
                    <div className={styles.settingInfo}>
                      <span className={styles.settingLabel}>Toggle Theme Switch</span>
                      <span className={styles.settingDesc}>
                        Quickly toggle appearance between light and dark modes
                      </span>
                    </div>
                    <Switch
                      checked={isDark}
                      onChange={handleThemeChange}
                      aria-label="Toggle dark theme"
                    />
                  </div>
                </Card.Body>
              </Card>

              {/* Progressive Web App Configuration */}
              <Card padding="md" className={styles.sectionCard}>
                <Card.Header>
                  <div className={styles.cardHeaderContent}>
                    <div className={styles.headerIcon}>
                      <Smartphone size={18} />
                    </div>
                    <div className={styles.headerText}>
                      <h3 className={styles.cardTitle}>Mobile & Desktop PWA</h3>
                      <p className={styles.cardSubtitle}>
                        Install NexAI locally as a standalone application
                      </p>
                    </div>
                  </div>
                </Card.Header>
                <Card.Body className={styles.cardBody}>
                  <div className={styles.settingRow}>
                    <div className={styles.settingInfo}>
                      <span className={styles.settingLabel}>Standalone Application Status</span>
                      <span className={styles.settingDesc}>
                        {isInstalled
                          ? 'NexAI is currently installed and operating as a native progressive web application.'
                          : 'Install NexAI to your home screen or desktop taskbar for full-screen immersive access and offline caching.'}
                      </span>
                    </div>
                    {isInstalled ? (
                      <Badge tone="success">Installed</Badge>
                    ) : isInstallable ? (
                      <Button
                        size="sm"
                        variant="secondary"
                        leftIcon={<Download size={14} />}
                        onClick={promptInstall}
                      >
                        Install App
                      </Button>
                    ) : (
                      <Badge tone="neutral">Browser Mode</Badge>
                    )}
                  </div>
                </Card.Body>
              </Card>
            </div>
          )}

          {/* TAB 2: AI & INTELLIGENCE */}
          {activeTab === 'intelligence' && (
            <div className={styles.tabSectionStack}>
              <Card padding="md" className={styles.sectionCard}>
                <Card.Header>
                  <div className={styles.cardHeaderContent}>
                    <div className={styles.headerIcon}>
                      <Sparkles size={18} />
                    </div>
                    <div className={styles.headerText}>
                      <h3 className={styles.cardTitle}>AI Engine & Model Preferences</h3>
                      <p className={styles.cardSubtitle}>
                        Configure foundation models, reasoning intensity, and tools
                      </p>
                    </div>
                  </div>
                </Card.Header>
                <Card.Body className={styles.cardBody}>
                  <div className={styles.selectWrapper}>
                    <Select
                      label="Default Foundation Model"
                      value={currentModel}
                      onChange={handleModelChange}
                      options={[
                        {
                          value: 'flash',
                          label: 'Gemini 3.5 Flash Lite (Fast & Quota-Efficient • 1,500 RPD)',
                        },
                        {
                          value: 'pro',
                          label: 'Gemini 3.1 Pro (Deep Reasoning & Multimodal Depth)',
                        },
                      ]}
                      hint="Powered directly by Google Gemini API with real token consumption tracking."
                    />
                  </div>

                  <div className={styles.selectWrapper}>
                    <Select
                      label="Default Reasoning / Thinking Level"
                      value={thinkingLevel}
                      onChange={handleThinkingChange}
                      options={[
                        { value: 'off', label: 'Off (Instant response, lowest latency)' },
                        { value: 'low', label: 'Low (Quick structural outline & sanity checks)' },
                        { value: 'medium', label: 'Medium (Balanced chain-of-thought analysis)' },
                        { value: 'high', label: 'High (Deep mathematical & architectural reasoning)' },
                      ]}
                      hint="Extended thinking reveals step-by-step reasoning in the Thought Drawer."
                    />
                  </div>

                  <div className={styles.selectWrapper}>
                    <Select
                      label="Agent Tool Execution Policy"
                      value={toolExecutionMode}
                      onChange={handleToolExecutionModeChange}
                      options={[
                        {
                          value: 'auto',
                          label: 'Autonomous (Execute web search, schema tools automatically)',
                        },
                        {
                          value: 'ask',
                          label: 'Review First (Prompt before external searches or generation)',
                        },
                      ]}
                      hint="Controls whether autonomous skill tools execute seamlessly during chat."
                    />
                  </div>

                  <div className={styles.settingRow}>
                    <div className={styles.settingInfo}>
                      <span className={styles.settingLabel}>
                        <Globe size={15} style={{ color: 'var(--color-accent)' }} />
                        Default Web Search Grounding
                      </span>
                      <span className={styles.settingDesc}>
                        Automatically ground answers with live Google Search results when answering current events and technical documentation queries
                      </span>
                    </div>
                    <Switch
                      checked={webSearchDefaultOn}
                      onChange={handleWebSearchToggle}
                      aria-label="Toggle web search default"
                    />
                  </div>

                  <div className={styles.settingRow}>
                    <div className={styles.settingInfo}>
                      <span className={styles.settingLabel}>
                        <Cpu size={15} style={{ color: 'var(--color-accent)' }} />
                        Simulation Mode (Offline / Sandbox)
                      </span>
                      <span className={styles.settingDesc}>
                        Generate synthetic responses locally for testing and UI review without calling Google Gemini API or consuming daily quota
                      </span>
                    </div>
                    <Switch
                      checked={isSimulation}
                      onChange={toggleSimulation}
                      aria-label="Toggle simulation mode"
                    />
                  </div>
                </Card.Body>
              </Card>

              <Card padding="md" className={styles.sectionCard}>
                <Card.Body className={styles.cardBody}>
                  <ImageSettingsSection mode="config" />
                </Card.Body>
              </Card>
            </div>
          )}

          {/* TAB 3: PERSONALIZATION & MEMORY (THE MEMORY HUB) */}
          {activeTab === 'memory' && (
            <div className={styles.tabSectionStack}>
              <MemoryManager />
            </div>
          )}

          {/* TAB 4: ACCOUNT & API QUOTA */}
          {activeTab === 'quota' && (
            <div className={styles.tabSectionStack}>
              <Card padding="md" className={styles.sectionCard}>
                <Card.Header>
                  <div className={styles.cardHeaderContent}>
                    <div className={styles.headerIcon}>
                      <ShieldCheck size={18} />
                    </div>
                    <div className={styles.headerText}>
                      <h3 className={styles.cardTitle}>Account &amp; API Quota Telemetry</h3>
                      <p className={styles.cardSubtitle}>
                        Live Google Gemini free-tier allowance, rate limits, and token metrics
                      </p>
                    </div>
                  </div>
                </Card.Header>
                <Card.Body className={styles.cardBody}>
                  <div className={styles.accountDetailRow}>
                    <span className={styles.accountLabel}>Email:</span>
                    <span className={styles.accountValue}>{user?.email || 'N/A'}</span>
                  </div>
                  <div className={styles.accountDetailRow}>
                    <span className={styles.accountLabel}>Workspace Role:</span>
                    <span className={styles.accountValue}>
                      <Badge tone={user?.role === 'admin' ? 'accent' : 'neutral'}>
                        {user?.role === 'admin' ? 'Administrator' : 'Standard User'}
                      </Badge>
                    </span>
                  </div>
                  <div className={styles.accountDetailRow}>
                    <span className={styles.accountLabel}>Active Plan:</span>
                    <span className={styles.accountValue}>
                      Academic Free Tier (Google Gemini 1,500 RPD)
                    </span>
                  </div>
                  <div className={styles.accountDetailRow}>
                    <span className={styles.accountLabel}>Billing Enforcement:</span>
                    <span className={styles.accountValue}>
                      <Badge tone={isQuotaFree ? 'accent' : 'neutral'}>
                        {isQuotaFree ? 'Quota-Free Mode (1,500 RPD)' : 'Credit-Strict Mode (Metered)'}
                      </Badge>
                    </span>
                  </div>

                  {/* Dual Mode Switch for All Users */}
                  <div className={styles.settingRow}>
                    <div className={styles.settingInfo}>
                      <span className={styles.settingLabel}>
                        <Zap size={15} style={{ color: 'var(--color-accent)' }} />
                        Free Quota Mode (Quota-Free vs Credit-Strict)
                      </span>
                      <span className={styles.settingDesc}>
                        Bypass per-message credit limits and utilize Google Gemini&apos;s 1,500 daily free tier requests. Toggle off to enforce strict credit deduction and payment recharge prompts.
                      </span>
                    </div>
                    <Switch
                      checked={isQuotaFree}
                      onChange={handleToggleBillingMode}
                      aria-label="Toggle Free Quota Mode"
                    />
                  </div>

                  {/* Quota Telemetry Mini Grid */}
                  <div className={styles.quotaTelemetryGrid}>
                    <div className={styles.quotaMetricBox}>
                      <span className={styles.metricLabel}>Daily Quota Limit</span>
                      <span className={styles.metricValue}>
                        {dailyLimit.toLocaleString()} <span style={{ fontSize: 13, fontWeight: 500 }}>RPD</span>
                      </span>
                      <span className={styles.metricSub}>Google AI Studio Free Tier</span>
                    </div>
                    <div className={styles.quotaMetricBox}>
                      <span className={styles.metricLabel}>Calls Left Today</span>
                      <span className={styles.metricValue + ' ' + styles.accent}>
                        {requestsRemaining.toLocaleString()}
                      </span>
                      <span className={styles.metricSub}>Resets at 00:00 UTC</span>
                    </div>
                    <div className={styles.quotaMetricBox}>
                      <span className={styles.metricLabel}>Total Tokens Consumed</span>
                      <span className={styles.metricValue}>
                        {totalTokens.toLocaleString()}
                      </span>
                      <span className={styles.metricSub}>Cumulative Gemini token usage</span>
                    </div>
                  </div>

                  <Button
                    variant="secondary"
                    size="sm"
                    className={styles.viewWalletBtn}
                    rightIcon={<ArrowRight size={14} />}
                    onClick={() => navigate(ROUTES.WALLET)}
                  >
                    View Detailed Wallet &amp; Ledger
                  </Button>
                </Card.Body>
              </Card>

              <Card padding="md" className={styles.sectionCard}>
                <Card.Body className={styles.cardBody}>
                  <ImageSettingsSection mode="quota" />
                </Card.Body>
              </Card>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
