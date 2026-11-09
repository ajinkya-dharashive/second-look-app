import { Text, View } from 'react-native';
import type { DtcEntry } from '../dtc/dtcDatabase';
import { entryNotes } from '../dtc/entryNotes';
import { fonts, makeStyles } from './theme';

/** Small plain-words notes about how far to trust a code's details; nothing is drawn when there are none. */
export function EntryNotes({ entry }: { entry: DtcEntry }) {
  const styles = useStyles();
  const notes = entryNotes(entry);
  if (notes.length === 0) return null;
  return (
    <View style={styles.box}>
      {notes.map((n) => (
        <Text key={n} style={styles.note}>
          {n}
        </Text>
      ))}
    </View>
  );
}

const useStyles = makeStyles((t) => {
  const c = t.colors;
  return {
    box: { marginTop: 12, padding: 10, gap: 4, borderRadius: 10, backgroundColor: c.raised, borderColor: c.line, borderWidth: 1 },
    note: { fontFamily: fonts.ui, fontSize: 12, lineHeight: 17, color: c.muted },
  };
});
