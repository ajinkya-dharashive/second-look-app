import { View } from 'react-native';
import { Icon } from './icons';
import { Pressable } from './Pressable';
import { makeStyles, useTheme } from './theme';

interface Props {
  checked: boolean;
  onToggle: () => void;
  /** Read aloud by a screen reader, such as "Select P0171". */
  label: string;
  disabled?: boolean;
}

/** A tick box with a 44-point tap area. Use it on a row that can be selected; the row itself can stay tappable too. */
export function Checkbox({ checked, onToggle, label, disabled = false }: Props) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <Pressable
      hitSlop={4}
      onPress={onToggle}
      disabled={disabled}
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      accessibilityState={{ checked, disabled }}
      style={styles.tap}
    >
      <View style={[styles.box, checked && styles.boxOn, disabled && styles.boxOff]}>{checked && <Icon name="check" size={16} color={colors.onLime} />}</View>
    </Pressable>
  );
}

const useStyles = makeStyles((t) => {
  const c = t.colors;
  return {
    tap: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
    box: { width: 24, height: 24, borderRadius: 7, borderWidth: 1.5, borderColor: c.muted, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center' },
    boxOn: { backgroundColor: c.lime, borderColor: c.lime },
    boxOff: { opacity: 0.4 },
  } as const;
});
