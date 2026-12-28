import { useState, useEffect } from 'react';
import PropTypes from 'prop-types';
import { Monitor, Sun, Moon, RotateCcw } from 'lucide-react';
import { useAuthStore } from '@/store/authStore';
import { useUiStore, toast } from '@/store/uiStore';
import { useTheme } from '@/hooks/useTheme';
import { Select } from '@/components/ui/Select';
import { Switch } from '@/components/ui/Switch';
import { BrandPalettePicker } from '@/components/common/BrandPalettePicker';
import {
  SettingsSection,
  SettingsGroup,
  SettingsRow,
  SettingsAccordion,
  SettingsSegmentedControl,
} from '../components';
import styles from './sections.module.scss';

const LIGHT_PRESETS = {
  'Default Light': { bg: '#F6F6F4', fg: '#161816', accent: '#2B725B' },
  'Warm Cream': { bg: '#F7F6F2', fg: '#1A1814', accent: '#8C6214' },
  'Cool Mist': { bg: '#F5F7F7', fg: '#14181A', accent: '#1B6871' },
  'Pure Paper': { bg: '#F5F5F5', fg: '#141414', accent: '#1A1A1A' },
  'GitHub Light': { bg: '#F6F8FA', fg: '#1F2328', accent: '#0969DA' },
};

const DARK_PRESETS = {
  'Default Dark': { bg: '#0E0F0E', fg: '#F3F4F2', accent: '#2F7D63' },
  'Warm Charcoal': { bg: '#0F0E0C', fg: '#F5F2EB', accent: '#D4A853' },
  'Mineral Dark': { bg: '#0D0F10', fg: '#F2F4F5', accent: '#1E737D' },
  'Ink Dark': { bg: '#0C0C0C', fg: '#F5F5F5', accent: '#EDEDED' },
  'Nord Midnight': { bg: '#2E3440', fg: '#ECEFF4', accent: '#88C0D0' },
};

const FONT_OPTIONS = [
  'Google Sans',
  'Inter',
  'Geist',
  'Plus Jakarta Sans',
  'JetBrains Mono',
  'Fira Code',
  'System Default',
].map((name) => ({ value: name, label: name }));

const FONT_SIZE_OPTIONS = ['12px', '13px', '14px', '15px', '16px'].map((sz) => ({
  value: sz,
  label: sz,
}));

const LIGHT_PRESET_OPTIONS = Object.keys(LIGHT_PRESETS).map((name) => ({
  value: name,
  label: name,
}));

const DARK_PRESET_OPTIONS = Object.keys(DARK_PRESETS).map((name) => ({
  value: name,
  label: name,
}));

const LEGACY_DARK_ACCENTS = new Set(['#A2FF00', '#007ACC', '#2563EB']);

function ColorPickerControl({ value, onChange, ariaLabel }) {
  const [draft, setDraft] = useState(value.replace(/^#/, ''));

  useEffect(() => {
    setDraft(value.replace(/^#/, ''));
  }, [value]);

  const handleHexChange = (e) => {
    const clean = e.target.value.replace(/[^0-9A-Fa-f]/g, '').slice(0, 6);
    setDraft(clean);
    if (clean.length === 6) {
      onChange(`#${clean.toUpperCase()}`);
    }
  };

  return (
    <div className={styles.colorControl}>
      <label className={styles.swatchLabel} title={`Pick ${ariaLabel}`}>
        <input
          type="color"
          value={value}
          onChange={(e) => onChange(e.target.value.toUpperCase())}
          className={styles.hiddenColorInput}
          aria-label={ariaLabel}
        />
        <span className={styles.colorSwatch} style={{ backgroundColor: value }} />
      </label>
      <div className={styles.hexWrap}>
        <span className={styles.hexHash}>#</span>
        <input
          type="text"
          value={draft}
          maxLength={6}
          onChange={handleHexChange}
          onBlur={() => {
            if (draft.length !== 6) {
              setDraft(value.replace(/^#/, ''));
            }
          }}
          className={styles.hexInput}
          aria-label={`${ariaLabel} hex code`}
        />
      </div>
    </div>
  );
}

ColorPickerControl.propTypes = {
  value: PropTypes.string.isRequired,
  onChange: PropTypes.func.isRequired,
  ariaLabel: PropTypes.string.isRequired,
};

function CodeSnippetPreview({ bg, fg, accent }) {
  return (
    <div
      className={styles.codePreviewBox}
      style={{ backgroundColor: bg, color: fg }}
    >
      <div>
        <span className={styles.codeKeyword} style={{ color: accent }}>function</span>{' '}
        <span className={styles.codeKeyword}>calculateTotal</span>(tokens, rate) &#123;
      </div>
      <div className={styles.codeIndent}>
        <span className={styles.codeComment}>{'// Real-time utility billing computation'}</span>
      </div>
      <div className={styles.codeIndent}>
        <span className={styles.codeKeyword} style={{ color: accent }}>const</span> credits = Math.ceil(tokens / rate);
      </div>
      <div className={styles.codeIndent}>
        <span className={styles.codeKeyword} style={{ color: accent }}>return</span> credits;
      </div>
      <div>&#125;</div>
    </div>
  );
}

CodeSnippetPreview.propTypes = {
  bg: PropTypes.string.isRequired,
  fg: PropTypes.string.isRequired,
  accent: PropTypes.string.isRequired,
};

export function AppearanceSection() {
  const { isDark, toggleTheme } = useTheme();
  const { user, updateSettings } = useAuthStore();
  const setTheme = useUiStore((state) => state.setTheme);

  const customColors = user?.settings?.customColors || {};
  const lightBg = customColors.lightBg || '#F6F6F4';
  const lightFg = customColors.lightFg || '#161816';
  const lightAccent = customColors.lightAccent || '#2B725B';

  const isLegacyDarkAccent =
    typeof customColors.darkAccent === 'string' &&
    LEGACY_DARK_ACCENTS.has(customColors.darkAccent.trim().toUpperCase());
  const darkBg = customColors.darkBg || '#0E0F0E';
  const darkFg = customColors.darkFg || '#F3F4F2';
  const darkAccent =
    !isLegacyDarkAccent && customColors.darkAccent ? customColors.darkAccent : '#2F7D63';

  const activeThemeMode =
    user?.settings?.theme === 'system'
      ? 'system'
      : isDark
        ? 'dark'
        : 'light';

  const handleThemeModeChange = (mode) => {
    if (mode === 'system') {
      updateSettings({ theme: 'system' });
      setTheme('system');
      return;
    }
    if ((mode === 'light' && isDark) || (mode === 'dark' && !isDark)) {
      toggleTheme();
    }
    updateSettings({ theme: mode });
    setTheme(mode);
  };

  const handleColorChange = (key, val) => {
    updateSettings({
      customColors: {
        ...customColors,
        [key]: val,
      },
    });
  };

  const handleLightPresetChange = (presetName) => {
    const preset = LIGHT_PRESETS[presetName] || LIGHT_PRESETS['Default Light'];
    updateSettings({
      themePresetLight: presetName,
      customColors: {
        ...customColors,
        lightBg: preset.bg,
        lightFg: preset.fg,
        lightAccent: preset.accent,
      },
    });
  };

  const handleDarkPresetChange = (presetName) => {
    const preset = DARK_PRESETS[presetName] || DARK_PRESETS['Default Dark'];
    updateSettings({
      themePresetDark: presetName,
      customColors: {
        ...customColors,
        darkBg: preset.bg,
        darkFg: preset.fg,
        darkAccent: preset.accent,
      },
    });
  };

  const handleResetDarkTheme = () => {
    handleDarkPresetChange('Default Dark');
    toast.success('Dark theme reset to Default Dark');
  };

  const lightPresetValue =
    user?.settings?.themePresetLight && LIGHT_PRESETS[user.settings.themePresetLight]
      ? user.settings.themePresetLight
      : 'Default Light';

  const darkPresetValue =
    user?.settings?.themePresetDark && DARK_PRESETS[user.settings.themePresetDark]
      ? user.settings.themePresetDark
      : 'Default Dark';

  return (
    <div className={styles.stack}>
      <SettingsSection title="Chat">
        <SettingsGroup>
          <SettingsRow
            title="Conversation steps"
            description="Choose how much detail is shown during a conversation."
            control={
              <SettingsSegmentedControl
                ariaLabel="Conversation steps"
                value={user?.settings?.conversationSteps || 'default'}
                onChange={(step) => updateSettings({ conversationSteps: step })}
                options={[
                  { value: 'default', label: 'Default' },
                  { value: 'verbose', label: 'Verbose' },
                ]}
              />
            }
          />
        </SettingsGroup>
      </SettingsSection>

      <SettingsSection title="Theme & Typography">
        <SettingsGroup>
          <SettingsRow
            title="Theme"
            control={
              <SettingsSegmentedControl
                ariaLabel="Theme mode"
                iconOnly
                value={activeThemeMode}
                onChange={handleThemeModeChange}
                options={[
                  { value: 'system', icon: <Monitor size={15} />, title: 'System theme' },
                  { value: 'light', icon: <Sun size={15} />, title: 'Light mode' },
                  { value: 'dark', icon: <Moon size={15} />, title: 'Dark mode' },
                ]}
              />
            }
          />
          <SettingsRow
            stacked
            title="Brand color palette"
            description="Choose your workspace identity. Deep Pine is the default pairing."
          >
            <BrandPalettePicker />
          </SettingsRow>
          <SettingsRow
            title="Contrast"
            control={
              <SettingsSegmentedControl
                ariaLabel="Contrast"
                value={user?.settings?.contrast || 'default'}
                onChange={(c) => updateSettings({ contrast: c })}
                options={[
                  { value: 'default', label: 'Default' },
                  { value: 'strong', label: 'Strong' },
                ]}
              />
            }
          />
          <SettingsRow
            title="Font"
            control={
              <div className={styles.selectControlCompact}>
                <Select
                  size="sm"
                  value={user?.settings?.font || 'Google Sans'}
                  onChange={(e) => updateSettings({ font: e.target.value })}
                  options={FONT_OPTIONS}
                  aria-label="Font family"
                />
              </div>
            }
          />
          <SettingsRow
            title="Font size"
            control={
              <div className={styles.selectControlCompact}>
                <Select
                  size="sm"
                  value={user?.settings?.fontSize || '14px'}
                  onChange={(e) => updateSettings({ fontSize: e.target.value })}
                  options={FONT_SIZE_OPTIONS}
                  aria-label="Font size"
                />
              </div>
            }
          />
        </SettingsGroup>
      </SettingsSection>

      <SettingsAccordion
        title="Custom theme colors"
        description="Fine-tune light & dark presets"
        defaultOpen={false}
      >
        <SettingsSection title="Light Theme">
          <SettingsGroup>
            <SettingsRow
              title="Preset"
              control={
                <div className={styles.selectControlCompact}>
                  <Select
                    size="sm"
                    value={lightPresetValue}
                    onChange={(e) => handleLightPresetChange(e.target.value)}
                    options={LIGHT_PRESET_OPTIONS}
                    aria-label="Light theme preset"
                  />
                </div>
              }
            />
            <SettingsRow
              title="Background"
              control={
                <ColorPickerControl
                  value={lightBg}
                  onChange={(v) => handleColorChange('lightBg', v)}
                  ariaLabel="Light background color"
                />
              }
            />
            <SettingsRow
              title="Foreground"
              control={
                <ColorPickerControl
                  value={lightFg}
                  onChange={(v) => handleColorChange('lightFg', v)}
                  ariaLabel="Light foreground color"
                />
              }
            />
            <SettingsRow
              title="Accent"
              control={
                <ColorPickerControl
                  value={lightAccent}
                  onChange={(v) => handleColorChange('lightAccent', v)}
                  ariaLabel="Light accent color"
                />
              }
            />
            <SettingsAccordion variant="row" title="Code preview" defaultOpen={false}>
              <CodeSnippetPreview bg={lightBg} fg={lightFg} accent={lightAccent} />
            </SettingsAccordion>
          </SettingsGroup>
        </SettingsSection>

        <SettingsSection title="Dark Theme">
          <SettingsGroup>
            <SettingsRow
              title="Preset"
              control={
                <div className={styles.presetControl}>
                  <button
                    type="button"
                    className={styles.resetBtn}
                    onClick={handleResetDarkTheme}
                    title="Reset to Default Dark"
                    aria-label="Reset dark theme"
                  >
                    <RotateCcw size={13} />
                  </button>
                  <div className={styles.selectControlCompact}>
                    <Select
                      size="sm"
                      value={darkPresetValue}
                      onChange={(e) => handleDarkPresetChange(e.target.value)}
                      options={DARK_PRESET_OPTIONS}
                      aria-label="Dark theme preset"
                    />
                  </div>
                </div>
              }
            />
            <SettingsRow
              title="Background"
              control={
                <ColorPickerControl
                  value={darkBg}
                  onChange={(v) => handleColorChange('darkBg', v)}
                  ariaLabel="Dark background color"
                />
              }
            />
            <SettingsRow
              title="Foreground"
              control={
                <ColorPickerControl
                  value={darkFg}
                  onChange={(v) => handleColorChange('darkFg', v)}
                  ariaLabel="Dark foreground color"
                />
              }
            />
            <SettingsRow
              title="Accent"
              control={
                <ColorPickerControl
                  value={darkAccent}
                  onChange={(v) => handleColorChange('darkAccent', v)}
                  ariaLabel="Dark accent color"
                />
              }
            />
            <SettingsAccordion variant="row" title="Code preview" defaultOpen={false}>
              <CodeSnippetPreview bg={darkBg} fg={darkFg} accent={darkAccent} />
            </SettingsAccordion>
          </SettingsGroup>
        </SettingsSection>
      </SettingsAccordion>

      <SettingsAccordion
        title="Advanced"
        description="Layout width & accessibility"
        defaultOpen={false}
      >
        <SettingsGroup>
          <SettingsRow
            title="Conversation width"
            description="Maximum width of the chat panel."
            control={
              <SettingsSegmentedControl
                ariaLabel="Conversation width"
                value={user?.settings?.conversationWidth || 'wide'}
                onChange={(w) => updateSettings({ conversationWidth: w })}
                options={[
                  { value: 'narrow', label: 'Narrow' },
                  { value: 'default', label: 'Default' },
                  { value: 'wide', label: 'Wide' },
                  { value: 'fill', label: 'Fill' },
                ]}
              />
            }
          />
          <SettingsRow
            title="Screen reader mode"
            description="Optimize output announcements for screen readers."
            control={
              <Switch
                checked={Boolean(user?.settings?.screenReaderMode)}
                onChange={(checked) => updateSettings({ screenReaderMode: checked })}
                aria-label="Toggle screen reader mode"
              />
            }
          />
        </SettingsGroup>
      </SettingsAccordion>
    </div>
  );
}
