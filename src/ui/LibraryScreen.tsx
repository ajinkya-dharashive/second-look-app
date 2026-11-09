import { useMemo, useState } from 'react';
import { FlatList, Text, TextInput, View } from 'react-native';
import { Pressable } from './Pressable';
import { DASHBOARD_LIGHTS, DashboardLight, filterLights, LightLevel } from '../dashboard/dashboardLights';
import { codeCount, DtcEntry, searchCodes, URGENCIES } from '../dtc/dtcDatabase';
import { UrgencyFilter } from '../dtc/search';
import { DashboardIcon, useLightColors } from './DashboardIcon';
import { DtcModal } from './DtcModal';
import { Icon } from './icons';
import { fonts, makeStyles, useTheme } from './theme';

type Tab = 'codes' | 'lights';

const LEVEL: Record<LightLevel, { label: string; urgency: 'Critical' | 'Moderate' | 'Informational' }> = {
  stop: { label: 'STOP SAFELY', urgency: 'Critical' },
  soon: { label: 'CHECK SOON', urgency: 'Moderate' },
  info: { label: 'INFO', urgency: 'Informational' },
};

/** Most codes listed at once; the full list is thousands long and nobody scrolls it. */
const MAX_SHOWN = 150;

export function LibraryScreen({ onAskAi }: { onAskAi: (entry: DtcEntry) => void }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const lightColors = useLightColors();
  const [tab, setTab] = useState<Tab>('lights');
  const [query, setQuery] = useState('');
  const [urgency, setUrgency] = useState<UrgencyFilter>('All');
  const [selected, setSelected] = useState<DtcEntry | null>(null);
  const [openLight, setOpenLight] = useState<string | null>(null);

  // With thousands of codes only the first batch is listed; typing narrows it down.
  const found = useMemo(() => searchCodes(query.trim(), urgency, MAX_SHOWN), [query, urgency]);
  const codes = found.entries;
  const lights = useMemo(() => filterLights(DASHBOARD_LIGHTS, query.trim()), [query]);

  const header = (
    <View style={styles.header}>
      <Text style={styles.overline}>REFERENCE</Text>
      <Text style={styles.h1}>Code library</Text>

      <View style={styles.segment}>
        {(['lights', 'codes'] as const).map((t) => (
          <Pressable key={t} onPress={() => setTab(t)} accessibilityRole="tab" accessibilityState={{ selected: tab === t }} style={[styles.segBtn, tab === t && styles.segOn]}>
            <Text style={[styles.segText, tab === t && styles.segTextOn]}>
              {t === 'codes' ? `Fault codes · ${codeCount()}` : `Dashboard lights · ${DASHBOARD_LIGHTS.length}`}
            </Text>
          </Pressable>
        ))}
      </View>

      <View style={styles.search}>
        <Icon name="search" size={18} color={colors.muted} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder={tab === 'codes' ? 'Search a code or problem, e.g. P0300 or misfire' : 'Search a light, e.g. oil or brake'}
          placeholderTextColor={colors.muted}
          style={styles.searchInput}
          autoCapitalize="none"
          autoCorrect={false}
          accessibilityLabel="Search"
        />
        {query !== '' && (
          <Pressable onPress={() => setQuery('')} accessibilityLabel="Clear search" hitSlop={8}>
            <Icon name="close" size={16} color={colors.muted} />
          </Pressable>
        )}
      </View>

      {tab === 'codes' ? (
        <View style={styles.chips}>
          {(['All', ...URGENCIES] as const).map((u) => (
            <Pressable hitSlop={2} key={u} onPress={() => setUrgency(u)} style={[styles.chip, urgency === u && styles.chipOn]}>
              <Text style={[styles.chipText, urgency === u && styles.chipTextOn]}>{u}</Text>
            </Pressable>
          ))}
        </View>
      ) : (
        <View style={styles.legend}>
          {(['red', 'amber', 'blue'] as const).map((c) => (
            <View key={c} style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: lightColors[c].fg }]} />
              <Text style={styles.legendText}>{c === 'red' ? 'Red: serious' : c === 'amber' ? 'Amber: caution' : 'Blue/green: on'}</Text>
            </View>
          ))}
        </View>
      )}

      <Text style={styles.count}>
        {tab === 'codes' ? `${found.total} ${found.total === 1 ? 'code' : 'codes'}` : `${lights.length} ${lights.length === 1 ? 'light' : 'lights'}`}
      </Text>
    </View>
  );

  return (
    <>
      {tab === 'codes' ? (
        <FlatList
          data={codes}
          keyExtractor={(e) => e.code}
          ListHeaderComponent={header}
          renderItem={({ item }) => <CodeRow entry={item} onPress={() => setSelected(item)} />}
          ListEmptyComponent={<Empty text="No codes match your search." />}
          ListFooterComponent={
            <Text style={styles.disclaimer}>
              {found.total > codes.length ? `Showing the first ${codes.length} of ${found.total}. Type a code or a word to narrow it down.\n\n` : ''}
              Many code details come from the free OBDex list (CC0, github.com/foerbsnavi/obdex).
            </Text>
          }
          ItemSeparatorComponent={() => <View style={{ height: 8 }} />}
          contentContainerStyle={styles.list}
          keyboardShouldPersistTaps="handled"
          initialNumToRender={20}
        />
      ) : (
        <FlatList
          data={lights}
          keyExtractor={(l) => l.id}
          ListHeaderComponent={header}
          renderItem={({ item }) => (
            <LightCard light={item} open={openLight === item.id} onPress={() => setOpenLight((o) => (o === item.id ? null : item.id))} />
          )}
          ListEmptyComponent={<Empty text="No dashboard lights match your search." />}
          ListFooterComponent={<Text style={styles.disclaimer}>Symbols vary a little between makes. Check your owner&apos;s manual for your exact car.</Text>}
          ItemSeparatorComponent={() => <View style={{ height: 8 }} />}
          contentContainerStyle={styles.list}
          keyboardShouldPersistTaps="handled"
        />
      )}
      <DtcModal
        entry={selected}
        onClose={() => setSelected(null)}
        onAsk={(e) => {
          setSelected(null);
          onAskAi(e);
        }}
      />
    </>
  );
}

function CodeRow({ entry, onPress }: { entry: DtcEntry; onPress: () => void }) {
  const styles = useStyles();
  const { urgency } = useTheme();
  const u = urgency[entry.urgency];
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={styles.row}>
      <View style={styles.rowMain}>
        <Text style={[styles.code, { color: u.fg }]}>{entry.code}</Text>
        <Text style={styles.rowTitle} numberOfLines={2}>
          {entry.short_description}
        </Text>
        <Text style={styles.rowSub}>{entry.category}</Text>
      </View>
      <View style={[styles.pill, { backgroundColor: u.bg }]}>
        <Text style={[styles.pillText, { color: u.fg }]}>{entry.urgency.toUpperCase()}</Text>
      </View>
    </Pressable>
  );
}

function LightCard({ light, open, onPress }: { light: DashboardLight; open: boolean; onPress: () => void }) {
  const styles = useStyles();
  const { colors, urgency } = useTheme();
  const c = useLightColors()[light.color];
  const lv = LEVEL[light.level];
  const lu = urgency[lv.urgency];
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ expanded: open }} style={styles.lightCard}>
      <View style={styles.lightTop}>
        <View style={[styles.lightIcon, { backgroundColor: c.bg }]}>
          <DashboardIcon id={light.id} size={30} color={c.fg} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.rowTitle}>{light.name}</Text>
          <View style={[styles.pill, { backgroundColor: lu.bg, alignSelf: 'flex-start', marginTop: 5 }]}>
            <Text style={[styles.pillText, { color: lu.fg }]}>{lv.label}</Text>
          </View>
        </View>
        <View style={{ transform: [{ rotate: open ? '90deg' : '0deg' }] }}>
          <Icon name="chevron" size={16} color={colors.muted} />
        </View>
      </View>
      {open && (
        <View style={styles.lightBody}>
          <Text style={styles.bodyHead}>What it means</Text>
          <Text style={styles.bodyText}>{light.meaning}</Text>
          <Text style={[styles.bodyHead, { marginTop: 10 }]}>What to do</Text>
          <Text style={styles.bodyText}>{light.action}</Text>
        </View>
      )}
    </Pressable>
  );
}

function Empty({ text }: { text: string }) {
  const styles = useStyles();
  return <Text style={styles.empty}>{text}</Text>;
}

const useStyles = makeStyles((t) => {
  const c = t.colors;
  return {
    list: { width: '100%', maxWidth: 520, alignSelf: 'center', paddingHorizontal: 22, paddingBottom: 24 },
    header: { gap: 10, paddingTop: 8, paddingBottom: 12 },
    overline: { fontFamily: fonts.mono, fontSize: 12, letterSpacing: 1.4, color: c.muted },
    h1: { fontFamily: fonts.uiBold, fontSize: 30, letterSpacing: -1, color: c.text },

    segment: { flexDirection: 'row', backgroundColor: c.raised, borderRadius: 12, padding: 3, marginTop: 4 },
    segBtn: { flex: 1, paddingVertical: 9, alignItems: 'center', borderRadius: 10 },
    segOn: { backgroundColor: c.ink },
    segText: { fontFamily: fonts.uiBold, fontSize: 12, color: c.muted },
    segTextOn: { color: c.lime },

    search: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: c.surface, borderColor: c.line, borderWidth: 1, borderRadius: 12, paddingHorizontal: 12 },
    searchInput: { flex: 1, fontFamily: fonts.ui, fontSize: 16, color: c.text, paddingVertical: 12 },

    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    chip: { borderWidth: 1, borderColor: c.line, backgroundColor: c.surface, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7, minHeight: 44, justifyContent: 'center' },
    chipOn: { backgroundColor: c.ink, borderColor: c.ink },
    chipText: { fontFamily: fonts.mono, fontSize: 12, color: c.text },
    chipTextOn: { color: c.onInk },

    legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 14 },
    legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    legendDot: { width: 9, height: 9, borderRadius: 5 },
    legendText: { fontFamily: fonts.ui, fontSize: 12, color: c.muted },
    count: { fontFamily: fonts.mono, fontSize: 12, letterSpacing: 1, color: c.muted, marginTop: 2 },

    row: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: c.surface, borderColor: c.line, borderWidth: 1, borderRadius: 14, padding: 14 },
    rowMain: { flex: 1, gap: 2 },
    code: { fontFamily: fonts.mono, fontSize: 14, letterSpacing: 1 },
    rowTitle: { fontFamily: fonts.uiBold, fontSize: 16, color: c.text },
    rowSub: { fontFamily: fonts.ui, fontSize: 12, color: c.muted },
    pill: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 4 },
    pillText: { fontFamily: fonts.mono, fontSize: 12, letterSpacing: 0.8 },

    lightCard: { backgroundColor: c.surface, borderColor: c.line, borderWidth: 1, borderRadius: 16, padding: 14, ...t.shadow },
    lightTop: { flexDirection: 'row', alignItems: 'center', gap: 14 },
    lightIcon: { width: 56, height: 56, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
    lightBody: { marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: c.line },
    bodyHead: { fontFamily: fonts.uiBold, fontSize: 14, color: c.text, marginBottom: 3 },
    bodyText: { fontFamily: fonts.ui, fontSize: 15, lineHeight: 23, color: c.muted },

    empty: { fontFamily: fonts.ui, fontSize: 15, color: c.muted, textAlign: 'center', paddingVertical: 30 },
    disclaimer: { fontFamily: fonts.ui, fontSize: 12, color: c.muted, textAlign: 'center', paddingTop: 16 },
  };
});
