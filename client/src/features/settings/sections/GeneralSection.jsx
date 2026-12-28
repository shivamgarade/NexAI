import { Download } from 'lucide-react';
import { Select } from '@/components/ui/Select';
import { Switch } from '@/components/ui/Switch';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { useAuthStore } from '@/store/authStore';
import { useChatStore } from '@/store/chatStore';
import { usePWAInstall } from '@/hooks/usePWAInstall';
import { toast } from '@/store/uiStore';
import {
  SettingsSection,
  SettingsGroup,
  SettingsRow,
} from '../components';
import styles from './sections.module.scss';

const MODEL_OPTIONS = [
  { value: 'flash', label: 'Flash — Fast & efficient' },
  { value: 'pro', label: 'Pro — Deep reasoning' },
];

export function GeneralSection() {
  const { user, updateSettings } = useAuthStore();
  const { isSimulation, toggleSimulation } = useChatStore();
  const { isInstallable, isInstalled, promptInstall } = usePWAInstall();

  const currentModel = user?.settings?.defaultModel || 'flash';
  const webSearchDefaultOn = user?.settings?.webSearchDefaultOn !== false;

  const handleModelChange = async (e) => {
    const res = await updateSettings({ defaultModel: e.target.value });
    if (res.success) {
      toast.success('Default model updated');
    } else {
      toast.error('Failed to update default model');
    }
  };

  const handleWebSearchToggle = async (nextVal) => {
    const res = await updateSettings({ webSearchDefaultOn: nextVal });
    if (res.success) {
      toast.success(nextVal ? 'Web search grounding enabled' : 'Web search grounding disabled');
    } else {
      toast.error('Failed to update web search preference');
    }
  };

  return (
    <div className={styles.stack}>
      <SettingsSection title="Defaults">
        <SettingsGroup>
          <SettingsRow
            title="Default model"
            description="Foundation model used for new chats and skills."
            control={
              <div className={styles.selectControl}>
                <Select
                  size="sm"
                  value={currentModel}
                  onChange={handleModelChange}
                  options={MODEL_OPTIONS}
                  aria-label="Default model"
                />
              </div>
            }
          />
          <SettingsRow
            title="Web search grounding"
            description="Ground answers with live web sources when relevant."
            control={
              <Switch
                checked={webSearchDefaultOn}
                onChange={handleWebSearchToggle}
                aria-label="Toggle web search grounding"
              />
            }
          />
          <SettingsRow
            title="Simulation sandbox mode"
            description="Zero-token demo replies without calling Gemini."
            control={
              <Switch
                checked={isSimulation}
                onChange={toggleSimulation}
                aria-label="Toggle simulation mode"
              />
            }
          />
        </SettingsGroup>
      </SettingsSection>

      <SettingsSection title="App">
        <SettingsGroup>
          <SettingsRow
            title="Install NexAI"
            description={
              isInstalled
                ? 'Running as an installed standalone app.'
                : 'Add to your desktop or home screen for quick access.'
            }
            control={
              isInstalled ? (
                <Badge tone="success">Installed</Badge>
              ) : isInstallable ? (
                <Button
                  size="sm"
                  variant="secondary"
                  leftIcon={<Download size={14} />}
                  onClick={promptInstall}
                >
                  Install
                </Button>
              ) : (
                <Badge tone="neutral">Browser</Badge>
              )
            }
          />
        </SettingsGroup>
      </SettingsSection>
    </div>
  );
}
