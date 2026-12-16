import React, { useCallback, useEffect, useState } from 'react';
import { RefreshControl, StyleSheet, View } from 'react-native';
import { Activity } from 'lucide-react-native';
import { historyService, HistoryEntry } from '../services/history.service';
import { AppText } from '../components/AppText';
import { Card } from '../components/Card';
import { Screen } from '../components/Screen';
import { colors, spacing } from '../theme';
import { humanize } from '../lib/format';

export const HistoryScreen: React.FC = () => {
  const [entries, setEntries] = useState<HistoryEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const load = useCallback(async () => {
    try { setEntries(await historyService.list()); } finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);

  return <Screen title="History" subtitle="Your order and account activity." refreshControl={<RefreshControl refreshing={loading} onRefresh={load} tintColor={colors.ink} />}>
    <Card>
      {entries.length === 0 && !loading ? <View style={styles.empty}><Activity size={22} color={colors.ink3} /><AppText variant="bodyMedium" style={styles.emptyTitle}>No activity yet</AppText><AppText variant="caption" tone="ink3" align="center">Your completed actions will appear here.</AppText></View> : entries.map((entry, index) => <View key={entry.id} style={[styles.row, index < entries.length - 1 && styles.divider]}><View style={styles.dot} /><View style={styles.copy}><AppText variant="bodyMedium">{humanize(entry.action.replace(/\./g, ' '))}</AppText><AppText variant="caption" tone="ink3">{entry.targetType} · {new Date(entry.createdAt).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' })}</AppText></View></View>)}
    </Card>
  </Screen>;
};

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md, padding: spacing.lg },
  divider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.lineStrong },
  dot: { width: 9, height: 9, borderRadius: 5, backgroundColor: colors.ink, marginTop: 5 },
  copy: { flex: 1, gap: 4 },
  empty: { alignItems: 'center', padding: spacing.xxl, gap: spacing.sm },
  emptyTitle: { marginTop: spacing.xs },
});
