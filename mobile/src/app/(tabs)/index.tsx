// Lista de incidentes con indicadores. Toca un incidente para ver el detalle.
import { router } from 'expo-router';
import { FlatList, Pressable, RefreshControl, View } from 'react-native';
import { api } from '../../lib/api';
import { usePolling } from '../../lib/usePolling';
import { useSession } from '../../lib/session';
import { canManage, INCIDENT_TYPES, type AuditStats, type Incident } from '../../lib/types';
import { colors, fonts, time } from '../../lib/theme';
import { Badge, Card, ErrorText, Heading, Muted, s, Title, Text } from '../../components/ui';
import { Radar } from '../../components/Radar';

const typeLabel = (t: string) => INCIDENT_TYPES.find(([k]) => k === t)?.[1] ?? t;

function Kpi({ value, label, color }: { value: number; label: string; color?: string }) {
  return (
    <View style={[s.card, { flex: 1, gap: 0, padding: 10 }]}>
      <Text style={{ fontFamily: fonts.crt, color: color ?? colors.accent, fontSize: 40, lineHeight: 42, textShadowColor: color ?? colors.accent, textShadowRadius: 8 }}>
        {String(value).padStart(2, '0')}
      </Text>
      <Text style={{ color: colors.muted, fontSize: 11 }}>{label}</Text>
    </View>
  );
}

export default function Incidents() {
  const { user } = useSession();
  const manager = canManage(user);
  const { data, error, refreshing, refresh } = usePolling(() => api<Incident[]>('/incidents'), 4000);
  const stats = usePolling(() => (manager ? api<AuditStats>('/audit/stats') : Promise.resolve(null)), 8000);
  const incidents = data ?? [];

  return (
    <FlatList
      style={s.screen}
      contentContainerStyle={s.content}
      data={incidents}
      keyExtractor={(i) => i.id}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.accent} />}
      ListHeaderComponent={
        <View style={{ gap: 12 }}>
          <Card style={{ alignItems: 'stretch', gap: 12 }}>
            <Heading>{manager ? 'Radar de amenazas' : 'Mis incidentes abiertos'}</Heading>
            <Radar incidents={incidents} />
          </Card>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Kpi value={incidents.length} label={manager ? 'Total' : 'Míos'} />
            <Kpi value={incidents.filter((i) => i.severity === 'Crítica').length} label="Críticos" color={colors.crit} />
            <Kpi value={incidents.filter((i) => i.severity === 'Alta').length} label="Altos" color={colors.high} />
            {manager && <Kpi value={stats.data?.totalEvents ?? 0} label="Eventos" />}
          </View>
          <ErrorText text={error} />
        </View>
      }
      ListEmptyComponent={data ? <Muted>Sin incidentes registrados. Reporta el primero en la pestaña Reportar.</Muted> : <Muted>Cargando…</Muted>}
      renderItem={({ item }) => (
        <Pressable onPress={() => router.push(`/incidente/${item.id}`)} accessibilityRole="button">
          <Card>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <Text style={s.mono}>{item.id}</Text>
              <Badge label={item.severity} />
            </View>
            <Title>{item.title}</Title>
            <Muted>{typeLabel(item.type)}{item.asset ? ` · ${item.asset}` : ''}{item.evidenceName ? ' · con evidencia' : ''}</Muted>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={{ color: colors.accent, fontSize: 13 }}>{item.status}</Text>
              <Muted>{item.reportedBy} · {time(item.createdAt)}</Muted>
            </View>
          </Card>
        </Pressable>
      )}
    />
  );
}
