import { Text, View } from 'react-native';
import { fonts, makeStyles } from './theme';

/**
 * A plain-words name with its standard name beneath it in small grey type, so people can follow what they read
 * and still recognise the term a mechanic or a scan tool uses. The second line is left out when both are the same.
 */
export function TermLabel({ plain, standard, bold }: { plain: string; standard?: string; bold?: boolean }) {
  const styles = useStyles();
  return (
    <View style={styles.wrap}>
      <Text style={bold ? styles.bold : styles.plain}>{plain}</Text>
      {!!standard && standard !== plain && <Text style={styles.standard}>{standard}</Text>}
    </View>
  );
}

const useStyles = makeStyles((t) => {
  const c = t.colors;
  return {
    wrap: { flexShrink: 1, gap: 1 },
    plain: { fontFamily: fonts.ui, fontSize: 13, lineHeight: 19, color: c.text },
    bold: { fontFamily: fonts.uiBold, fontSize: 15, color: c.text },
    standard: { fontFamily: fonts.ui, fontSize: 11, lineHeight: 15, color: c.muted },
  } as const;
});
