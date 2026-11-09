import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, ScrollView, Text, TextInput, View } from 'react-native';
import { Pressable } from './Pressable';
import { baseChatId, GENERAL_CHAT_ID, newChatId } from '../ai/chatHistory';
import { openChatId, rememberOpenChat } from '../ai/chatSession';
import { listChats, loadChat, saveChat } from '../ai/chatStore';
import { ask, isOnTopic, stop } from '../ai/llm';
import { formatSize } from '../ai/models';
import { buildMessages, ChatContext, ChatMessage, SCOPE_REFUSAL } from '../ai/prompt';
import { useAiModel } from '../ai/useAiModel';
import { ModelChoice } from './ModelChoice';
import { Icon } from './icons';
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
  const { model, models, recommendedId, ram, phase, progress, error: modelError, download, cancel, load, remove, select } = useAiModel(true);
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
  // False once the screen has closed, so a reply still being written is stopped and neither shown nor saved.
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      void stop();
    };
  }, []);

  // Reopen the chosen conversation. The general chat comes back as it was while the app is running, but starts
  // empty on a fresh launch. A scan's or code's chat reopens its latest conversation. Otherwise start a new one.
  // The starter question is only prefilled for a new conversation.
  useEffect(() => {
    let cancelled = false;
    async function open() {
      if (resumeId) {
        rememberOpenChat(baseId, resumeId);
        return { id: resumeId, saved: await loadChat(resumeId) };
      }
      if (baseId === GENERAL_CHAT_ID) {
        const open = openChatId(baseId);
        if (open) return { id: open, saved: await loadChat(open) };
        const fresh = newChatId(baseId);
        rememberOpenChat(baseId, fresh);
        return { id: fresh, saved: [] };
      }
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
    const fresh = newChatId(baseId);
    rememberOpenChat(baseId, fresh);
    setChatId(fresh);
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
        alive.current && setMessages((m) => [...m.slice(0, -1), { role: 'assistant', content: partial }]),
      );
      if (!alive.current) return;
      const finished: ChatMessage[] = [
        ...history,
        { role: 'user', content: question },
        { role: 'assistant', content: reply || 'I am not sure.' },
      ];
      setMessages(finished);
      void saveChat(chatId, finished);
    } catch (e) {
      if (!alive.current) return;
      setMessages((m) => m.slice(0, -1));
      setChatError(e instanceof Error ? e.message : 'Something went wrong.');
    } finally {
      if (alive.current) setBusy(false);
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
        <View style={styles.header}>
          <View style={styles.headerInner}>
            <View style={styles.titleRow}>
              <View>
                <Text style={styles.overline}>OFFLINE</Text>
                <Text style={styles.h1} accessibilityRole="header">
                  Assistant
                </Text>
              </View>
              <Pressable onPress={onOpenChats} accessibilityRole="button" accessibilityLabel="Chat history" style={styles.chatsBtn}>
                <Icon name="history" size={22} color={colors.text} />
              </Pressable>
            </View>
            <Text style={styles.caveat}>Offline helper. It can be wrong, so have serious faults checked by a mechanic.</Text>
          </View>
        </View>

        <ScrollView
          ref={(r) => {
            scroll.current = r;
          }}
          contentContainerStyle={styles.scroll}
          onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.page}>
            {phase !== 'ready' && (
              <View style={styles.card}>
                <Text style={styles.cardTitle}>{phase === 'idle' ? 'Choose an AI model' : model.label}</Text>
                <Text style={styles.cardSub}>
                  {phase === 'broken'
                    ? 'The model is on this phone but would not start. Close other apps and try again, or delete it and download it afresh.'
                    : phase === 'idle'
                    ? 'It runs on this phone with no internet after a one-time download, so use Wi-Fi. Only one model is kept; you can swap it later in Manage AI.'
                    : `Runs on this phone with no internet after a one-time ${formatSize(model.sizeBytes)} download. Use Wi-Fi.`}
                </Text>
                {phase === 'idle' && (
                  <>
                    <ModelChoice models={models} selectedId={model.id} recommendedId={recommendedId} ram={ram} onSelect={select} />
                    <Pressable onPress={download} accessibilityRole="button" style={styles.primary}>
                      <Text style={styles.primaryText}>
                        Download {model.label} · {formatSize(model.sizeBytes)}
                      </Text>
                    </Pressable>
                  </>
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
                {phase === 'broken' && (
                  <View style={{ gap: 8 }}>
                    <Pressable onPress={load} accessibilityRole="button" style={styles.primary}>
                      <Text style={styles.primaryText}>Try again</Text>
                    </Pressable>
                    <Pressable onPress={() => void remove()} accessibilityRole="button" style={styles.secondary}>
                      <Text style={styles.secondaryText}>Delete the model</Text>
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
                <Text selectable style={m.role === 'user' ? styles.userText : styles.botText}>
                  {m.content || '…'}
                </Text>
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
              placeholder="Ask about your car or a code…"
              accessibilityLabel="Your question"
              placeholderTextColor={colors.muted}
              style={styles.input}
              editable={!busy}
              multiline
              // Grows with the question up to a few lines, then scrolls inside the field. Return adds a new
              // line; the Send button sends.
              scrollEnabled
            />
            {busy ? (
              <Pressable onPress={() => void stop()} accessibilityRole="button" accessibilityLabel="Stop" style={styles.stopBtn}>
                <Icon name="stop" size={24} color={colors.text} />
              </Pressable>
            ) : (
              <Pressable
                onPress={send}
                disabled={draft.trim() === ''}
                accessibilityRole="button"
                accessibilityLabel="Send"
                accessibilityState={{ disabled: draft.trim() === '' }}
                style={[styles.sendBtn, draft.trim() === '' && styles.sendOff]}
              >
                <Icon name="send" size={22} color={colors.onLime} />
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
    page: { width: '100%', maxWidth: 520, alignSelf: 'center', padding: 22, paddingTop: 16, gap: 12 },
    header: { backgroundColor: c.paper, borderBottomColor: c.line, borderBottomWidth: 1 },
    headerInner: { width: '100%', maxWidth: 520, alignSelf: 'center', paddingHorizontal: 22, paddingTop: 14, paddingBottom: 12, gap: 6 },
    overline: { fontFamily: fonts.mono, fontSize: 12, letterSpacing: 1.4, color: c.muted },
    h1: { fontFamily: fonts.uiBold, fontSize: 28, letterSpacing: -1, color: c.text },
    titleRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
    chatsBtn: { borderColor: c.line, borderWidth: 1, backgroundColor: c.raised, borderRadius: 22, width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
    stopBtn: { width: 44, height: 44, borderRadius: 22, borderColor: c.line, borderWidth: 1, backgroundColor: c.raised, alignItems: 'center', justifyContent: 'center' },
    sendBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: c.lime, alignItems: 'center', justifyContent: 'center' },
    sendOff: { opacity: 0.4 },
    newBtn: { width: 44, height: 44, borderRadius: 22, borderColor: c.line, borderWidth: 1, backgroundColor: c.raised, alignItems: 'center', justifyContent: 'center' },
    newBtnText: { fontFamily: fonts.uiBold, fontSize: 22, lineHeight: 24, color: c.text },
    caveat: { fontFamily: fonts.ui, fontSize: 14, lineHeight: 21, color: c.muted },
    card: { backgroundColor: c.surface, borderColor: c.line, borderWidth: 1, borderRadius: 16, padding: 14, gap: 12 },
    cardTitle: { fontFamily: fonts.uiBold, fontSize: 17, color: c.text },
    cardSub: { fontFamily: fonts.ui, fontSize: 14, color: c.muted },
    inline: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    track: { height: 8, borderRadius: 999, backgroundColor: c.raised, overflow: 'hidden' },
    fill: { height: 8, backgroundColor: c.lime },
    primary: { backgroundColor: c.lime, borderRadius: 999, minHeight: 44, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center' },
    primaryText: { fontFamily: fonts.uiBold, fontSize: 15, color: c.onLime },
    secondary: { borderColor: c.line, borderWidth: 1, backgroundColor: c.raised, borderRadius: 999, minHeight: 44, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center' },
    secondaryText: { fontFamily: fonts.mono, fontSize: 14, color: c.text },
    error: { fontFamily: fonts.ui, fontSize: 14, color: c.danger },
    bubble: { maxWidth: '88%', borderRadius: 16, padding: 12 },
    user: { alignSelf: 'flex-end', backgroundColor: c.lime },
    bot: { alignSelf: 'flex-start', backgroundColor: c.surface, borderColor: c.line, borderWidth: 1 },
    userText: { fontFamily: fonts.ui, fontSize: 16, color: c.onLime },
    botText: { fontFamily: fonts.ui, fontSize: 16, color: c.text },
    link: { fontFamily: fonts.mono, fontSize: 12, color: c.muted, textAlign: 'center', marginTop: 10 },
    composer: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, padding: 12, borderTopColor: c.line, borderTopWidth: 1, backgroundColor: c.paper },
    input: { flex: 1, fontFamily: fonts.ui, fontSize: 17, color: c.text, backgroundColor: c.surface, borderColor: c.line, borderWidth: 1, borderRadius: 22, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 12, minHeight: 44, maxHeight: 128, lineHeight: 23, textAlignVertical: 'center' },
  };
});
