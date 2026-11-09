import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { useState } from 'react';
import { Modal, Platform, Text, View } from 'react-native';
import { Pressable } from './Pressable';
import { Icon } from './icons';
import { fonts, makeStyles, useTheme } from './theme';

interface Props {
  /** The date the picker opens on. */
  value: Date;
  min?: Date;
  max?: Date;
  onPick: (d: Date) => void;
  /** Spoken label, e.g. "Choose PUC expiry date". */
  label: string;
}

/** A calendar button that opens the phone's own date picker: a sheet on iPhone, the system dialog on Android. */
export function DatePickerButton({ value, min, max, onPick, label }: Props) {
  const styles = useStyles();
  const { colors, scheme } = useTheme();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(value);

  function press() {
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({
        value,
        mode: 'date',
        minimumDate: min,
        maximumDate: max,
        onChange: (e, d) => {
          if (e.type === 'set' && d) onPick(d);
        },
      });
    } else {
      setDraft(value);
      setOpen(true);
    }
  }

  return (
    <>
      <Pressable onPress={press} accessibilityRole="button" accessibilityLabel={label} hitSlop={6} style={styles.button}>
        <Icon name="calendar" size={20} color={colors.text} />
      </Pressable>
      {Platform.OS === 'ios' && (
        <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
          <View style={styles.backdrop}>
            <View style={styles.sheet}>
              <DateTimePicker
                value={draft}
                mode="date"
                display="inline"
                minimumDate={min}
                maximumDate={max}
                themeVariant={scheme}
                onChange={(_e, d) => d && setDraft(d)}
              />
              <View style={styles.actions}>
                <Pressable onPress={() => setOpen(false)} accessibilityRole="button" style={styles.cancel}>
                  <Text style={styles.cancelText}>Cancel</Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    setOpen(false);
                    onPick(draft);
                  }}
                  accessibilityRole="button"
                  style={styles.done}
                >
                  <Text style={styles.doneText}>Done</Text>
                </Pressable>
              </View>
            </View>
          </View>
        </Modal>
      )}
    </>
  );
}

const useStyles = makeStyles((t) => {
  const c = t.colors;
  return {
    button: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
    backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' },
    sheet: { backgroundColor: c.surface, borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 16, paddingBottom: 34, gap: 12 },
    actions: { flexDirection: 'row', gap: 12 },
    cancel: { flex: 1, borderColor: c.line, borderWidth: 1, borderRadius: 11, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
    cancelText: { fontFamily: fonts.uiBold, fontSize: 16, color: c.text },
    done: { flex: 1, backgroundColor: c.ink, borderRadius: 11, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
    doneText: { fontFamily: fonts.uiBold, fontSize: 16, color: c.lime },
  } as const;
});
