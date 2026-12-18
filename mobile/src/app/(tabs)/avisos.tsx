// Notificaciones (Notification Service): incidentes Alta/Crítica y resueltos.
import { FlatList, RefreshControl, View } from 'react-native';
import { api } from '../../lib/api';
import { usePolling } from '../../lib/usePolling';
import type { Notification } from '../../lib/types';
import { colors, time } from '../../lib/theme';
import { Badge, Button, Card, ErrorText, Muted, s, Text } from '../../components/ui';

export default function Notifications() {
  const { data, error, refreshing, refresh } = usePolling(() => api<Notification[]>('/notifications'), 5000);

  async function markRead(id: string) {
    await api(`/notifications/${id}/read`, { method: 'PATCH' }).catch(() => undefined);
    void refresh();
  }

  return (
    <FlatList
      style={s.screen}
      contentContainerStyle={s.content}
      data={data ?? []}
      keyExtractor={(n) => n.id}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.accent} />}
      ListHeaderComponent={<ErrorText text={error} />}
      ListEmptyComponent={<Muted>Sin avisos. Llegan cuando un incidente es Alto o Crítico.</Muted>}
      renderItem={({ item }) => (
        <Card style={item.read ? { opacity: 0.55 } : undefined}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Badge label={item.severity} />
            <Muted>{time(item.createdAt)}</Muted>
          </View>
          <Text style={{ color: colors.ink, fontSize: 15 }}>{item.message}</Text>
          {!item.read && <Button kind="ghost" title="Marcar como leída" onPress={() => void markRead(item.id)} />}
        </Card>
      )}
    />
  );
}
