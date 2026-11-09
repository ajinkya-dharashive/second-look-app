import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, Text, View } from 'react-native';
import { Pressable } from './Pressable';
import { clearAllChats, countChats } from '../ai/chatStore';
import { formatSize } from '../ai/models';
import { useAiModel } from '../ai/useAiModel';
import { ModelChoice } from './ModelChoice';
import { fonts, makeStyles, useTheme } from './theme';

/** Where the on-device model and saved chats are managed; the chat screen itself only chats. */
export function ManageAiScreen() {
  const styles = useStyles();
  const { colors } = useTheme();
  const { model, models, recommendedId, ram, phase, progress, error, download, cancel, load, remove, select } = useAiModel(false);
  const [chatCount, setChatCount] = useState<number | null>(null);
  const onDevice = phase === 'downloaded' || phase === 'ready' || phase === 'broken';

  useEffect(() => {
    countChats().then(setChatCount);
  }, []);

  function confirmDeleteModel() {
    Alert.alert('Delete the AI model?', `It frees ${formatSize(model.sizeBytes)}. You can then download this or a different model.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => void remove() },
    ]);
  }

  function confirmDeleteChats() {
    Alert.alert('Delete all saved chats?', 'This removes every saved conversation from this device.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => void clearAllChats().then(() => countChats().then(setChatCount)),
      },
    ]);
  }

  return (
    <ScrollView contentContainerStyle={styles.scroll}>
      <View style={styles.page}>
        <Text style={styles.overline}>OFFLINE AI</Text>
        <Text style={styles.h1}>Manage AI</Text>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>{phase === 'idle' ? 'CHOOSE A MODEL' : 'MODEL'}</Text>

          {phase === 'checking' && <ActivityIndicator color={colors.muted} />}

          {phase === 'idle' && (
            <>
              <ModelChoice models={models} selectedId={model.id} recommendedId={recommendedId} ram={ram} onSelect={select} />
              <Pressable onPress={download} accessibilityRole="button" style={styles.primary}>
                <Text style={styles.primaryText}>
                  Download {model.label} · {formatSize(model.sizeBytes)}
                </Text>
              </Pressable>
              <Text style={styles.sub}>Only one model is kept on your phone. Delete it later to choose a different one.</Text>
            </>
          )}

          {phase !== 'checking' && phase !== 'idle' && (
            <>
              <Text style={styles.name}>{model.label}</Text>
              <Text style={styles.sub}>
                {formatSize(model.sizeBytes)} · {phase === 'broken' ? 'Downloaded, but it would not start' : onDevice ? 'Downloaded' : phase === 'downloading' ? 'Downloading…' : 'Loading…'}
              </Text>
            </>
          )}

          {phase === 'downloading' && (
            <View style={{ gap: 8 }}>
              <View style={styles.track}>
                <View style={[styles.fill, { width: `${Math.round(progress * 100)}%` }]} />
              </View>
              <Text style={styles.sub}>{Math.round(progress * 100)}%</Text>
              <Pressable onPress={cancel} accessibilityRole="button" style={styles.secondary}>
                <Text style={styles.secondaryText}>Cancel</Text>
              </Pressable>
            </View>
          )}
          {phase === 'broken' && (
            <Pressable onPress={load} accessibilityRole="button" style={styles.secondary}>
              <Text style={styles.secondaryText}>Try again</Text>
            </Pressable>
          )}
          {onDevice && (
            <>
              <Pressable onPress={confirmDeleteModel} accessibilityRole="button" style={styles.danger}>
                <Text style={styles.dangerText}>Delete model</Text>
              </Pressable>
              <Text style={styles.sub}>Delete it to choose a different model.</Text>
            </>
          )}
          {error && <Text style={styles.error}>{error}</Text>}
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>This device</Text>
          <Text style={styles.sub}>Memory: {ram == null ? 'unknown' : formatSize(ram)}</Text>
          <Text style={styles.sub}>The model marked Recommended suits the memory on this device.</Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Saved chats</Text>
          <Text style={styles.sub}>
            {chatCount == null ? 'Counting…' : chatCount === 0 ? 'No saved chats' : `${chatCount} saved chat${chatCount > 1 ? 's' : ''}`}
          </Text>
          <Pressable
            onPress={confirmDeleteChats}
            disabled={!chatCount}
            accessibilityRole="button"
            accessibilityState={{ disabled: !chatCount }}
            style={[styles.danger, !chatCount && styles.disabled]}
          >
            <Text style={styles.dangerText}>Delete all chats</Text>
          </Pressable>
        </View>

        <Text style={styles.note}>The model and your chats stay on this device. Nothing is sent anywhere.</Text>
      </View>
    </ScrollView>
  );
}

const useStyles = makeStyles((t) => {
  const c = t.colors;
  return {
    scroll: { flexGrow: 1 },
    page: { width: '100%', maxWidth: 520, alignSelf: 'center', padding: 22, gap: 14 },
    overline: { fontFamily: fonts.mono, fontSize: 12, letterSpacing: 1.4, color: c.muted },
    h1: { fontFamily: fonts.uiBold, fontSize: 30, letterSpacing: -1, color: c.text, marginBottom: 6 },
    card: { backgroundColor: c.surface, borderColor: c.line, borderWidth: 1, borderRadius: 16, padding: 14, gap: 10 },
    cardTitle: { fontFamily: fonts.mono, fontSize: 12, letterSpacing: 1.2, color: c.muted },
    name: { fontFamily: fonts.uiBold, fontSize: 17, color: c.text },
    sub: { fontFamily: fonts.ui, fontSize: 14, color: c.muted },
    track: { height: 8, borderRadius: 999, backgroundColor: c.raised, overflow: 'hidden' },
    fill: { height: 8, backgroundColor: c.lime },
    primary: { backgroundColor: c.lime, borderRadius: 999, paddingVertical: 11, alignItems: 'center' },
    primaryText: { fontFamily: fonts.uiBold, fontSize: 15, color: c.onLime },
    secondary: { borderColor: c.line, borderWidth: 1, backgroundColor: c.raised, borderRadius: 999, paddingVertical: 11, alignItems: 'center' },
    secondaryText: { fontFamily: fonts.mono, fontSize: 14, color: c.text },
    danger: { borderColor: c.danger, borderWidth: 1, borderRadius: 999, paddingVertical: 11, alignItems: 'center' },
    dangerText: { fontFamily: fonts.uiBold, fontSize: 15, color: c.danger },
    disabled: { opacity: 0.4 },
    error: { fontFamily: fonts.ui, fontSize: 14, color: c.danger },
    note: { fontFamily: fonts.ui, fontSize: 12, color: c.muted, textAlign: 'center', marginTop: 6 },
  };
});
