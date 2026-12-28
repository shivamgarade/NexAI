import PropTypes from 'prop-types';
import { ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { SettingsGroup, SettingsRow } from '../components';

export function ShortcutSection({ title, description, actionLabel, onAction }) {
  return (
    <SettingsGroup>
      <SettingsRow
        title={title}
        description={description}
        control={
          <Button
            variant="secondary"
            size="sm"
            rightIcon={<ArrowRight size={14} />}
            onClick={onAction}
          >
            {actionLabel}
          </Button>
        }
      />
    </SettingsGroup>
  );
}

ShortcutSection.propTypes = {
  title: PropTypes.string.isRequired,
  description: PropTypes.string.isRequired,
  actionLabel: PropTypes.string.isRequired,
  onAction: PropTypes.func.isRequired,
};
