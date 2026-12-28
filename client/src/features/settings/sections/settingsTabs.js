import {
  Sliders,
  Palette,
  Cpu,
  Brain,
  Wallet as WalletIcon,
  User,
  Layers,
  Shield,
} from 'lucide-react';

export const SETTINGS_TAB_ALIASES = {
  intelligence: 'ai_engine',
  quota: 'wallet',
};

export function normalizeSettingsTab(tabId) {
  if (!tabId) return 'general';
  return SETTINGS_TAB_ALIASES[tabId] || tabId;
}

export function getSettingsTabs({ isDev = false, isAdmin = false } = {}) {
  const tabs = [
    {
      id: 'general',
      label: 'General',
      heading: 'General',
      description: 'Everyday workspace defaults and app install status.',
      icon: Sliders,
    },
    {
      id: 'appearance',
      label: 'Appearance',
      heading: 'Appearance',
      description: 'Theme mode, brand palette, typography, and layout.',
      icon: Palette,
    },
    {
      id: 'ai_engine',
      label: 'AI Engine & Tokens',
      heading: 'AI Engine & Tokens',
      description: 'Reasoning depth, context limits, tools, and image defaults.',
      icon: Cpu,
    },
    {
      id: 'memory',
      label: 'AI Memory & Tuning',
      heading: 'AI Memory & Tuning',
      description: 'Personalization directives and saved long-term memories.',
      icon: Brain,
    },
    {
      id: 'wallet',
      label: 'Wallet & Quota',
      heading: 'Wallet & Quota',
      description: 'Credits, daily Gemini allowance, and billing ledger.',
      icon: WalletIcon,
    },
    {
      id: 'profile',
      label: 'Profile & Account',
      heading: 'Profile & Account',
      description: 'Your account identity, plan, and session.',
      icon: User,
    },
  ];

  if (isDev) {
    tabs.push({
      id: 'design',
      label: 'Design System',
      heading: 'Design System',
      description: 'UI primitives, tokens, and component examples.',
      icon: Layers,
    });
  }

  if (isAdmin) {
    tabs.push({
      id: 'admin',
      label: 'Admin Console',
      heading: 'Admin Console',
      description: 'Governance rules, quota telemetry, and audit logs.',
      icon: Shield,
    });
  }

  return tabs;
}
