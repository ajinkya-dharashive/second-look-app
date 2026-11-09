import { Text, TextInput, View } from 'react-native';
import { fonts, makeStyles, useTheme } from './theme';

type Props = {
  label: string;
  error?: string;
  /** Muted helper line shown under the input when there is no error. */
  hint?: string;
  flex?: boolean;
  mono?: boolean;
  /** Marks the field with a red asterisk; fields without it are optional. */
  required?: boolean;
  /** Something shown inside the input's right edge, such as a button. */
  right?: React.ReactNode;
} & React.ComponentProps<typeof TextInput>;

/** Labelled text input in the app's form style, with an inline error line. */
export function Field({ label, error, hint, flex, mono, required, right, ...input }: Props) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <View style={[styles.field, flex && { flex: 1 }]}>
      <Text style={styles.label}>
        {label}
        {required && <Text style={styles.star}> *</Text>}
      </Text>
      <View>
        <TextInput
          {...input}
          placeholderTextColor={colors.muted}
          style={[styles.input, mono && { fontFamily: fonts.mono, letterSpacing: 1 }, !!error && styles.inputError, !!right && styles.inputWithRight]}
        />
        {!!right && <View style={styles.right}>{right}</View>}
      </View>
      {!!error && <Text style={styles.error}>{error}</Text>}
      {!error && !!hint && <Text style={styles.hint}>{hint}</Text>}
    </View>
  );
}

const useStyles = makeStyles((t) => {
  const c = t.colors;
  return {
    field: { gap: 6 },
    label: { fontFamily: fonts.mono, fontSize: 12, letterSpacing: 1.2, color: c.muted },
    star: { color: c.danger },
    input: {
      fontFamily: fonts.ui,
      fontSize: 17,
      color: c.text,
      backgroundColor: c.raised,
      borderRadius: 11,
      paddingHorizontal: 12,
      paddingVertical: 12,
      borderWidth: 1,
      borderColor: 'transparent',
    },
    inputWithRight: { paddingRight: 48 },
    right: { position: 'absolute', right: 4, top: 0, bottom: 0, justifyContent: 'center' },
    inputError: { borderColor: c.danger },
    error: { fontFamily: fonts.ui, fontSize: 12, color: c.danger },
    hint: { fontFamily: fonts.ui, fontSize: 12, color: c.muted },
  } as const;
});
