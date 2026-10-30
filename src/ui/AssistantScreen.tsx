import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { baseChatId, newChatId } from '../ai/chatHistory';
import { listChats, loadChat, saveChat } from '../ai/chatStore';
import { ask, isOnTopic, stop } from '../ai/llm';
import { formatSize } from '../ai/models';
import { buildMessages, ChatContext, ChatMessage, SCOPE_REFUSAL } from '../ai/prompt';
import { useAiModel } from '../ai/useAiModel';
import { fonts, makeStyles, useTheme } from './theme';

interface Props {
  context: ChatContext;
  /** The scan, code or general chat this belongs to; it can hold several conversations. */
  baseId: string;
  /** A specific saved conversation to reopen (from the Chats list); otherwise the latest one, or a new one. */
  resumeId?: string;
  /** Pre-filled question, so a code opened from its dialog is one tap from an answer. */
  starter?: string;
  /** Opens the list of saved chats. */
  onOpenChats: () => void;
}

/** Offline assistant: downloads a small model once, then answers using the scan facts as context. */
export function AssistantScreen({ context, baseId, resumeId, starter, onOpenChats }: Props) {
  const styles = useStyles();
  const { colors } = useTheme();
  const { model, phase, progress, error: modelError, download, cancel } = useAiModel(true);
  const [chatError, setChatError] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [chatId, setChatId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const scroll = useRef<{ scrollToEnd: (o?: { animated?: boolean }) => void } | null>(null);
  // KeyboardAvoidingView works out how much the keyboard covers from its position inside its parent, not on
  // the screen. This screen sits below the notch and the header, so it needs to be told how far down that is.
  const frame = useRef<{ measureInWindow: (done: (x: number, y: number, w: number, h: number) => void) => void } | null>(null);
  const [screenTop, setScreenTop] = useState(0);
  const error = modelError ?? chatError;

  // Reopen the chosen conversation, else the latest one for this scan or code, else start a new one.
  // The starter question is only prefilled for a new conversation.
  useEffect(() => {
    let cancelled = false;
    async function open() {
      if (resumeId) return { id: resumeId, saved: await loadChat(resumeId) };
      const latest = (await listChats()).find((c) => baseChatId(c.id) === baseId);
      return latest ? { id: latest.id, saved: latest.messages } : { id: newChatId(baseId), saved: [] };
    }
    open().then(({ id, saved }) => {
      if (cancelled) return;
      setChatId(id);
      if (saved.length) setMessages(saved);
      else if (starter) setDraft(starter);
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** The conversation so far is already saved, so this just starts a fresh one beside it. */
  function newChat() {
    if (busy) return;
    setMessages([]);
    setChatError(null);
    setDraft(starter ?? '');
    setChatId(newChatId(baseId));
  }

  async function send() {
    const question = draft.trim();
    if (!question || busy || chatId === null) return;
    setDraft('');
    setBusy(true);
    const history = messages;
    const prompt = buildMessages(context, history, question);
    setMessages([...history, { role: 'user', content: question }, { role: 'assistant', content: '' }]);
    try {
      const lastReply = [...history].reverse().find((m) => m.role === 'assistant')?.content;
      if (!(await isOnTopic(question, lastReply))) {
        const refused: ChatMessage[] = [
          ...history,
          { role: 'user', content: question },
          { role: 'assistant', content: SCOPE_REFUSAL },
        ];
        setMessages(refused);
        void saveChat(chatId, refused);
        return;
      }
      const reply = await ask(prompt, (partial) =>
        setMessages((m) => [...m.slice(0, -1), { role: 'assistant', content: partial }]),
      );
      const finished: ChatMessage[] = [
        ...history,
        { role: 'user', content: question },
        { role: 'assistant', content: reply || 'I am not sure.' },
      ];
      setMessages(finished);
      void saveChat(chatId, finished);
    } catch (e) {
      setMessages((m) => m.slice(0, -1));
      setChatError(e instanceof Error ? e.message : 'Something went wrong.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <View
      ref={(r) => {
        frame.current = r;
      }}
      style={{ flex: 1 }}
      onLayout={() => frame.current?.measureInWindow((_x, y) => setScreenTop(y))}
    >
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding" keyboardVerticalOffset={screenTop}>
        <ScrollView
          ref={(r) => {
            scroll.current = r;
          }}
          contentContainerStyle={styles.scroll}
          onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.page}>
            <View style={styles.titleRow}>
              <View>
                <Text style={styles.overline}>OFFLINE</Text>
                <Text style={styles.h1}>Assistant</Text>
              </View>
              <Pressable onPress={onOpenChats} accessibilityRole="button" style={styles.chatsBtn}>
                <Text style={styles.chatsBtnText}>Chats</Text>
              </Pressable>
            </View>

            <Text style={styles.caveat}>Offline helper. It can be wrong, so have serious faults checked by a mechanic.</Text>

            {phase !== 'ready' && (
              <View style={styles.card}>
                <Text style={styles.cardTitle}>{model.label}</Text>
                <Text style={styles.cardSub}>
                  Runs on this phone with no internet after a one-time {formatSize(model.sizeBytes)} download. Use Wi-Fi.
                </Text>
                {phase === 'idle' && (
                  <Pressable onPress={download} accessibilityRole="button" style={styles.primary}>
                    <Text style={styles.primaryText}>Download model</Text>
                  </Pressable>
                )}
                {phase === 'downloading' && (
                  <View style={{ gap: 8 }}>
                    <View style={styles.track}>
                      <View style={[styles.fill, { width: `${Math.round(progress * 100)}%` }]} />
                    </View>
                    <Text style={styles.cardSub}>{Math.round(progress * 100)}%</Text>
                    <Pressable onPress={cancel} accessibilityRole="button" style={styles.secondary}>
                      <Text style={styles.secondaryText}>Cancel</Text>
                    </Pressable>
                  </View>
                )}
                {(phase === 'loading' || phase === 'checking') && (
                  <View style={styles.inline}>
                    <ActivityIndicator color={colors.muted} />
                    <Text style={styles.cardSub}>{phase === 'checking' ? 'Checking…' : 'Loading model…'}</Text>
                  </View>
                )}
              </View>
            )}

            {error && <Text style={styles.error}>{error}</Text>}

            {phase === 'ready' && messages.length === 0 && (
              <Text style={styles.cardSub}>
                {context.codes.length
                  ? `Ask about the ${context.codes.length} code${context.codes.length > 1 ? 's' : ''} from this scan.`
                  : 'Ask a question about your car. Answers use the scan facts when there are any.'}
              </Text>
            )}

            {messages.map((m, i) => (
              <View key={i} style={[styles.bubble, m.role === 'user' ? styles.user : styles.bot]}>
                <Text style={m.role === 'user' ? styles.userText : styles.botText}>{m.content || '…'}</Text>
              </View>
            ))}

          </View>
        </ScrollView>

        {phase === 'ready' && (
          <View style={styles.composer}>
            {messages.length > 0 && !busy && (
              <Pressable onPress={newChat} accessibilityRole="button" accessibilityLabel="New chat" style={styles.newBtn}>
                <Text style={styles.newBtnText}>+</Text>
              </Pressable>
            )}
            <TextInput
              value={draft}
              onChangeText={setDraft}
              placeholder="Ask about a code…"
              placeholderTextColor={colors.muted}
              style={styles.input}
              editable={!busy}
              onSubmitEditing={send}
              returnKeyType="send"
            />
            {busy ? (
              <Pressable onPress={() => void stop()} accessibilityRole="button" style={styles.secondary}>
                <Text style={styles.secondaryText}>Stop</Text>
              </Pressable>
            ) : (
              <Pressable onPress={send} accessibilityRole="button" style={styles.primary}>
                <Text style={styles.primaryText}>Send</Text>
              </Pressable>
            )}
          </View>
        )}
      </KeyboardAvoidingView>
    </View>
  );
}

const useStyles = makeStyles((t) => {
  const c = t.colors;
  return {
    scroll: { flexGrow: 1 },
    page: { width: '100%', maxWidth: 520, alignSelf: 'center', padding: 22, gap: 12 },
    overline: { fontFamily: fonts.mono, fontSize: 11, letterSpacing: 1.4, color: c.muted },
    h1: { fontFamily: fonts.uiBold, fontSize: 30, letterSpacing: -1, color: c.text, marginBottom: 6 },
    titleRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
    chatsBtn: { borderColor: c.line, borderWidth: 1, backgroundColor: c.raised, borderRadius: 999, paddingVertical: 8, paddingHorizontal: 16, marginBottom: 8 },
    newBtn: { width: 40, height: 40, borderRadius: 20, borderColor: c.line, borderWidth: 1, backgroundColor: c.raised, alignItems: 'center', justifyContent: 'center' },
    newBtnText: { fontFamily: fonts.uiBold, fontSize: 22, lineHeight: 24, color: c.text },
    chatsBtnText: { fontFamily: fonts.mono, fontSize: 12, color: c.text },
    caveat: { fontFamily: fonts.ui, fontSize: 12, lineHeight: 18, color: c.muted },
    card: { backgroundColor: c.surface, borderColor: c.line, borderWidth: 1, borderRadius: 16, padding: 14, gap: 12 },
    cardTitle: { fontFamily: fonts.uiBold, fontSize: 15, color: c.text },
    cardSub: { fontFamily: fonts.ui, fontSize: 12, color: c.muted },
    inline: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    track: { height: 8, borderRadius: 999, backgroundColor: c.raised, overflow: 'hidden' },
    fill: { height: 8, backgroundColor: c.lime },
    primary: { backgroundColor: c.lime, borderRadius: 999, paddingVertical: 11, paddingHorizontal: 18, alignItems: 'center' },
    primaryText: { fontFamily: fonts.uiBold, fontSize: 13, color: c.onLime },
    secondary: { borderColor: c.line, borderWidth: 1, backgroundColor: c.raised, borderRadius: 999, paddingVertical: 11, paddingHorizontal: 18, alignItems: 'center' },
    secondaryText: { fontFamily: fonts.mono, fontSize: 12, color: c.text },
    error: { fontFamily: fonts.ui, fontSize: 12, color: c.danger },
    bubble: { maxWidth: '88%', borderRadius: 16, padding: 12 },
    user: { alignSelf: 'flex-end', backgroundColor: c.lime },
    bot: { alignSelf: 'flex-start', backgroundColor: c.surface, borderColor: c.line, borderWidth: 1 },
    userText: { fontFamily: fonts.ui, fontSize: 14, color: c.onLime },
    botText: { fontFamily: fonts.ui, fontSize: 14, color: c.text },
    link: { fontFamily: fonts.mono, fontSize: 11, color: c.muted, textAlign: 'center', marginTop: 10 },
    composer: { flexDirection: 'row', gap: 8, padding: 12, borderTopColor: c.line, borderTopWidth: 1, backgroundColor: c.paper },
    input: { flex: 1, fontFamily: fonts.ui, fontSize: 14, color: c.text, backgroundColor: c.surface, borderColor: c.line, borderWidth: 1, borderRadius: 999, paddingHorizontal: 16, paddingVertical: 10 },
  };
});
