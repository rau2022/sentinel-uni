// Detalle del incidente: motivos de la clasificación, evidencia y cambio de estado.
import { useEffect, useState } from 'react';
import { Alert, Image, RefreshControl, ScrollView, View } from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import { api, evidenceDataUri } from '../../lib/api';
import { usePolling } from '../../lib/usePolling';
import { useSession } from '../../lib/session';
import { canManage, INCIDENT_TYPES, NEXT_STATUS, type Incident, type Status } from '../../lib/types';
import { colors, time } from '../../lib/theme';
import { Badge, Button, Card, ErrorText, Heading, Muted, s, Title, Text } from '../../components/ui';

const isImage = (name?: string) => !!name && /\.(png|jpe?g)$/i.test(name);

export default function IncidentDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useSession();
  const { data: inc, error, refreshing, refresh } = usePolling(() => api<Incident>(`/incidents/${id}`), 3000);
  const [busy, setBusy] = useState<Status | null>(null);
  // La evidencia se descarga UNA vez (con el JWT); el sondeo cada 3 s no la vuelve a pedir.
  const [evidence, setEvidence] = useState<{ uri?: string; error?: string }>({});
  const hasImage = isImage(inc?.evidenceName);
  useEffect(() => {
    if (!hasImage) return;
    let alive = true;
    evidenceDataUri(String(id))
      .then((uri) => alive && setEvidence({ uri }))
      .catch((e) => alive && setEvidence({ error: (e as Error).message }));
    return () => { alive = false; };
  }, [id, hasImage]);

  async function changeStatus(status: Status) {
    setBusy(status);
    try {
      await api(`/incidents/${id}/status`, { method: 'PATCH', body: { status } });
      await refresh();
    } catch (e) {
      Alert.alert('No se pudo cambiar el estado', (e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.accent} />}>
      <Stack.Screen options={{ title: String(id) }} />
      <ErrorText text={error} />
      {!inc ? <Muted>Cargando…</Muted> : (
        <>
          <Card>
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
              <Badge label={inc.severity} />
              <Text style={{ color: colors.accent, fontSize: 13 }}>{inc.status}</Text>
            </View>
            <Title>{inc.title}</Title>
            <Muted>{INCIDENT_TYPES.find(([k]) => k === inc.type)?.[1] ?? inc.type}{inc.asset ? ` · ${inc.asset}` : ''}</Muted>
            {!!inc.description && <Text style={{ color: colors.ink }}>{inc.description}</Text>}
            <Muted>Reportado por {inc.reportedBy} · {time(inc.createdAt)}</Muted>
          </Card>

          <Card>
            <Heading>Clasificación automática</Heading>
            {inc.triageReasons?.length
              ? inc.triageReasons.map((r) => <Text key={r} style={{ color: colors.ink, fontSize: 14 }}>• {r}</Text>)
              : <Muted>Clasificando…</Muted>}
          </Card>

          {inc.evidenceName && (
            <Card>
              <Heading>Evidencia</Heading>
              <Text style={s.mono}>{inc.evidenceName}</Text>
              {!isImage(inc.evidenceName)
                ? <Muted>Archivo adjunto (ábrelo desde la web).</Muted>
                : evidence.uri
                  ? <Image source={{ uri: evidence.uri }} style={{ width: '100%', height: 240, borderRadius: 8 }} resizeMode="contain" />
                  : evidence.error ? <ErrorText text={evidence.error} /> : <Muted>Cargando evidencia…</Muted>}
            </Card>
          )}

          {canManage(user) && NEXT_STATUS[inc.status].length > 0 && (
            <Card>
              <Heading>Cambiar estado</Heading>
              {NEXT_STATUS[inc.status].map((st) => (
                <Button key={st} title={st === 'En análisis' && inc.status === 'Resuelto' ? 'Reabrir (En análisis)' : `Pasar a ${st}`}
                  busy={busy === st} onPress={() => void changeStatus(st)} />
              ))}
            </Card>
          )}
        </>
      )}
    </ScrollView>
  );
}
