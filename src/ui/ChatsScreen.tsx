import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, Text, View } from 'react-native';
import { Pressable } from './Pressable';
import { parseChatId, SavedChat } from '../ai/chatHistory';
import { deleteChat, listChats } from '../ai/chatStore';
import { ScanResult } from '../obd/scanner';
import { fonts, makeStyles, useTheme } from './theme';

interface Props {
  /** Looked up to name the vehicle on chats that belong to a scan. */
  history: ScanResult[];
  onOpen: (chat: SavedChat) => void;
}

const shortDate = (ts: number) =>
  new Date(ts).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

function describe(chat: SavedChat, history: ScanResult[]): string {
  const target = parseChatId(chat.id);
  const parts: string[] = [];
  if (target?.kind === 'scan') {
    const scan = history.find((s) => s.timestamp === target.timestamp);
    parts.push(scan?.vehicle ? `Scan · ${scan.vehicle}` : `Scan · ${shortDate(target.timestamp)}`);
  } else if (target?.kind === 'code') {
    parts.push(`Code ${target.code}`);
  } else {
    parts.push('General');
  }
  if (chat.updatedAt > 0) parts.push(shortDate(chat.updatedAt));
  return parts.join(' · ');
}

/** Every saved chat, newest first; tap one to pick the conversation back up. */
export function ChatsScreen({ history, onOpen }: Props) {
  const styles = useStyles();
  const { colors } = useTheme();
  const [chats, setChats] = useState<SavedChat[] | null>(null);

  useEffect(() => {
    listChats().then(setChats);
  }, []);

  function confirmDelete(chat: SavedChat) {
    Alert.alert('Delete this chat?', chat.title, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => void deleteChat(chat.id).then(() => listChats().then(setChats)),
      },
    ]);
  }

  return (
    <ScrollView contentContainerStyle={styles.scroll}>
      <View style={styles.page}>
        <Text style={styles.overline}>OFFLINE AI</Text>
        <Text style={styles.h1}>Chats</Text>

        {chats === null && <ActivityIndicator color={colors.muted} />}
        {chats?.length === 0 && (
          <Text style={styles.empty}>No saved chats yet. Ask the assistant something and it will show up here.</Text>
        )}

        {chats?.map((chat) => (
          <View key={chat.id} style={styles.row}>
            <Pressable onPress={() => onOpen(chat)} accessibilityRole="button" style={styles.main}>
              <Text style={styles.title} numberOfLines={2}>
                {chat.title}
              </Text>
              <Text style={styles.sub} numberOfLines={1}>
                {describe(chat, history)}
              </Text>
            </Pressable>
            <Pressable
              onPress={() => confirmDelete(chat)}
              accessibilityRole="button"
              accessibilityLabel={`Delete chat: ${chat.title}`}
              hitSlop={8}
              style={styles.del}
            >
              <Text style={styles.delText}>Delete</Text>
            </Pressable>
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

const useStyles = makeStyles((t) => {
  const c = t.colors;
  return {
    scroll: { flexGrow: 1 },
    page: { width: '100%', maxWidth: 520, alignSelf: 'center', padding: 22, gap: 10 },
    overline: { fontFamily: fonts.mono, fontSize: 11, letterSpacing: 1.4, color: c.muted },
    h1: { fontFamily: fonts.uiBold, fontSize: 30, letterSpacing: -1, color: c.text, marginBottom: 6 },
    empty: { fontFamily: fonts.ui, fontSize: 13, color: c.muted },
    row: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: c.surface, borderColor: c.line, borderWidth: 1, borderRadius: 16, padding: 14 },
    main: { flex: 1, gap: 3 },
    title: { fontFamily: fonts.uiBold, fontSize: 14, color: c.text },
    sub: { fontFamily: fonts.ui, fontSize: 12, color: c.muted },
    del: { paddingVertical: 6, paddingHorizontal: 4 },
    delText: { fontFamily: fonts.mono, fontSize: 11, color: c.danger },
  };
});
