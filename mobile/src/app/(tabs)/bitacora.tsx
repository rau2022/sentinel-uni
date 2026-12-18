// Bitácora de eventos (Audit Service): todo lo que pasó por el Event Bus.
import { FlatList, RefreshControl, View } from 'react-native';
import { api } from '../../lib/api';
import { usePolling } from '../../lib/usePolling';
import type { AuditEntry } from '../../lib/types';
import { colors, time } from '../../lib/theme';
import { Card, ErrorText, Muted, s, Text } from '../../components/ui';

export default function AuditLog() {
  const { data, error, refreshing, refresh } = usePolling(() => api<AuditEntry[]>('/audit'), 5000);
  return (
    <FlatList
      style={s.screen}
      contentContainerStyle={s.content}
      data={data ?? []}
      keyExtractor={(e) => e.id}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.accent} />}
      ListHeaderComponent={<ErrorText text={error} />}
      ListEmptyComponent={<Muted>Aún no hay eventos.</Muted>}
      renderItem={({ item }) => (
        <Card style={{ gap: 4 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Text style={{ color: colors.accent, fontFamily: 'monospace', fontSize: 13 }}>{item.type}</Text>
            <Muted>{time(item.timestamp)}</Muted>
          </View>
          <Muted>{item.source}{item.incidentId ? ` · ${item.incidentId}` : ''}</Muted>
        </Card>
      )}
    />
  );
}
