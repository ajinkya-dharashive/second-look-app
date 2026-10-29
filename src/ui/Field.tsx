import { Text, TextInput, View } from 'react-native';
import { fonts, makeStyles, useTheme } from './theme';

type Props = {
  label: string;
  error?: string;
  /** Muted helper line shown under the input when there is no error. */
  hint?: string;
  flex?: boolean;
  mono?: boolean;
} & React.ComponentProps<typeof TextInput>;

/** Labelled text input in the app's form style, with an inline error line. */
export function Field({ label, error, hint, flex, mono, ...input }: Props) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <View style={[styles.field, flex && { flex: 1 }]}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        {...input}
        placeholderTextColor={colors.muted}
        style={[styles.input, mono && { fontFamily: fonts.mono, letterSpacing: 1 }, !!error && styles.inputError]}
      />
      {!!error && <Text style={styles.error}>{error}</Text>}
      {!error && !!hint && <Text style={styles.hint}>{hint}</Text>}
    </View>
  );
}

const useStyles = makeStyles((t) => {
  const c = t.colors;
  return {
    field: { gap: 6 },
    label: { fontFamily: fonts.mono, fontSize: 9, letterSpacing: 1.2, color: c.muted },
    input: {
      fontFamily: fonts.ui,
      fontSize: 15,
      color: c.text,
      backgroundColor: c.raised,
      borderRadius: 11,
      paddingHorizontal: 12,
      paddingVertical: 12,
      borderWidth: 1,
      borderColor: 'transparent',
    },
    inputError: { borderColor: c.danger },
    error: { fontFamily: fonts.ui, fontSize: 11, color: c.danger },
    hint: { fontFamily: fonts.ui, fontSize: 11, color: c.muted },
  } as const;
});
