import { Pressable, Text, View } from 'react-native';
import { Icon } from './icons';
import { Logo } from './Logo';
import { fonts, makeStyles, useTheme } from './theme';

/**
 * App header bar: logo and name, plus a "<" back button (icon only) on screens reached from Home,
 * a tab, or another page.
 */
export function Header({ onBack }: { onBack?: () => void }) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <View style={styles.bar}>
      <View style={styles.inner}>
        {onBack && (
          <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={onBack} style={styles.back} hitSlop={8}>
            <Icon name="back" size={20} color={colors.text} />
          </Pressable>
        )}
        <Logo size={34} />
        <Text style={styles.name} accessibilityRole="header">
          Second Look
        </Text>
      </View>
    </View>
  );
}

const useStyles = makeStyles((t) => {
  const c = t.colors;
  return {
    bar: { borderBottomWidth: 1, borderBottomColor: c.line, backgroundColor: c.paper },
    inner: { width: '100%', maxWidth: 520, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 22, paddingVertical: 10 },
    name: { fontFamily: fonts.uiBold, fontSize: 18, letterSpacing: -0.5, color: c.text },
    back: {
      width: 40,
      height: 40,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: c.surface,
      borderColor: c.line,
      borderWidth: 1,
      marginRight: 2,
    },
  } as const;
});
