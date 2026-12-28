import { Select } from '@/components/ui/Select';
import { Switch } from '@/components/ui/Switch';
import { useAuthStore } from '@/store/authStore';
import { useChatStore } from '@/store/chatStore';
import { toast } from '@/store/uiStore';
import { ImageSettingsSection } from '@/features/images';
import {
  SettingsSection,
  SettingsGroup,
  SettingsRow,
} from '../components';
import styles from './sections.module.scss';

const THINKING_OPTIONS = [
  { value: 'off', label: 'Off (Instant)' },
  { value: 'dynamic', label: 'Dynamic Auto' },
  { value: 'low', label: 'Low (1k budget)' },
  { value: 'medium', label: 'Medium (4k budget)' },
  { value: 'high', label: 'High (8k budget)' },
];

const CONTEXT_OPTIONS = [
  { value: '10', label: '10 turns (Fastest)' },
  { value: '20', label: '20 turns (Balanced)' },
  { value: '30', label: '30 turns (Deep recall)' },
];

const TOOL_POLICY_OPTIONS = [
  { value: 'auto', label: 'Autonomous' },
  { value: 'confirm', label: 'Confirm first' },
  { value: 'manual', label: 'Manual only' },
];

const GUARDRAIL_OPTIONS = [
  { value: 'strict_socratic', label: 'Strict Socratic' },
  { value: 'guided', label: 'Guided hints' },
  { value: 'direct', label: 'Unrestricted' },
];

export function AiEngineSection() {
  const { user, updateSettings } = useAuthStore();
  const { thinkingLevel, setThinkingLevel } = useChatStore();

  const currentThinking = user?.settings?.thinkingLevel || thinkingLevel || 'dynamic';
  const currentContext = String(user?.settings?.maxContextTurns || 20);
  const currentToolMode = user?.settings?.toolExecutionMode || 'auto';
  const currentGuardrail = user?.settings?.interviewGuardrailLevel || 'strict_socratic';
  const smartOptimization = user?.settings?.smartTokenOptimization !== false;

  const handleThinkingChange = async (e) => {
    const level = e.target.value;
    setThinkingLevel(level);
    const res = await updateSettings({ thinkingLevel: level });
    if (res.success) {
      toast.success(`Thinking depth set to ${level}`);
    } else {
      toast.error('Failed to update thinking depth');
    }
  };

  const handleOptimizationToggle = async (checked) => {
    const res = await updateSettings({ smartTokenOptimization: checked });
    if (res.success) {
      toast.success(
        checked ? 'Token optimization enabled' : 'Token optimization disabled',
      );
    } else {
      toast.error('Failed to update token optimization');
    }
  };

  const handleContextChange = async (e) => {
    const res = await updateSettings({ maxContextTurns: Number(e.target.value) });
    if (res.success) {
      toast.success('Context window updated');
    } else {
      toast.error('Failed to update context window');
    }
  };

  const handleToolModeChange = async (e) => {
    const res = await updateSettings({ toolExecutionMode: e.target.value });
    if (res.success) {
      toast.success('Tool execution policy updated');
    } else {
      toast.error('Failed to update tool policy');
    }
  };

  const handleGuardrailChange = async (e) => {
    const res = await updateSettings({ interviewGuardrailLevel: e.target.value });
    if (res.success) {
      toast.success('Interview guidance policy updated');
    } else {
      toast.error('Failed to update interview policy');
    }
  };

  return (
    <div className={styles.stack}>
      <SettingsSection title="Reasoning & Context">
        <SettingsGroup>
          <SettingsRow
            title="Thinking depth"
            description="Controls internal reasoning budget before answering."
            tooltip="Dynamic Auto spends zero thinking tokens on simple prompts and reserves deeper reasoning for complex coding or architecture questions."
            control={
              <div className={styles.selectControl}>
                <Select
                  size="sm"
                  value={currentThinking}
                  onChange={handleThinkingChange}
                  options={THINKING_OPTIONS}
                  aria-label="Thinking depth"
                />
              </div>
            }
          />
          <SettingsRow
            title="Smart token optimization"
            description="Prunes old attachments to reduce token burn."
            tooltip="Compresses historical context and strips redundant base64 attachments from past turns without losing conversation continuity."
            control={
              <Switch
                checked={smartOptimization}
                onChange={handleOptimizationToggle}
                aria-label="Toggle smart token optimization"
              />
            }
          />
          <SettingsRow
            title="Context window"
            description="Maximum conversation turns passed to Gemini."
            control={
              <div className={styles.selectControl}>
                <Select
                  size="sm"
                  value={currentContext}
                  onChange={handleContextChange}
                  options={CONTEXT_OPTIONS}
                  aria-label="Context window"
                />
              </div>
            }
          />
        </SettingsGroup>
      </SettingsSection>

      <SettingsSection title="Agents & Tools">
        <SettingsGroup>
          <SettingsRow
            title="Tool execution policy"
            description="Choose whether agent tools run automatically."
            control={
              <div className={styles.selectControl}>
                <Select
                  size="sm"
                  value={currentToolMode}
                  onChange={handleToolModeChange}
                  options={TOOL_POLICY_OPTIONS}
                  aria-label="Tool execution policy"
                />
              </div>
            }
          />
          <SettingsRow
            title="Interview guidance"
            description="Anti-cheating guardrail level during mock interviews."
            control={
              <div className={styles.selectControl}>
                <Select
                  size="sm"
                  value={currentGuardrail}
                  onChange={handleGuardrailChange}
                  options={GUARDRAIL_OPTIONS}
                  aria-label="Interview guidance policy"
                />
              </div>
            }
          />
        </SettingsGroup>
      </SettingsSection>

      <ImageSettingsSection mode="config" />
    </div>
  );
}
