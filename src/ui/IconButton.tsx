import { StyleProp, ViewStyle } from 'react-native';
import { Pressable } from './Pressable';
import { Icon, IconName } from './icons';
import { makeStyles, useTheme } from './theme';

interface Props {
  icon: IconName;
  /** Read out by screen readers, since the button shows no words. */
  label: string;
  onPress: () => void;
  disabled?: boolean;
  danger?: boolean;
  style?: StyleProp<ViewStyle>;
}

/** A square icon-only button with a 44pt touch target. Share and delete use it everywhere so they look alike. */
export function IconButton({ icon, label, onPress, disabled, danger = false, style }: Props) {
  const styles = useStyles();
  const { colors, urgency } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={4}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      style={[styles.btn, danger && { backgroundColor: urgency.Critical.bg, borderColor: urgency.Critical.accent }, disabled && styles.off, style]}
    >
      <Icon name={icon} size={20} color={danger ? urgency.Critical.fg : colors.text} />
    </Pressable>
  );
}

export function ShareButton({ label = 'Share', ...rest }: Omit<Props, 'icon' | 'danger' | 'label'> & { label?: string }) {
  return <IconButton icon="share" label={label} {...rest} />;
}

export function DeleteButton({ label = 'Delete', ...rest }: Omit<Props, 'icon' | 'danger' | 'label'> & { label?: string }) {
  return <IconButton icon="trash" label={label} danger {...rest} />;
}

const useStyles = makeStyles((t) => ({
  btn: { width: 48, height: 48, borderRadius: 12, borderWidth: 1, borderColor: t.colors.line, backgroundColor: t.colors.surface, alignItems: 'center', justifyContent: 'center' },
  off: { opacity: 0.4 },
}));
