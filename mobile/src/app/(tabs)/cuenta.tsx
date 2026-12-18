// Cuenta: usuario, rol, servidor y estado de los microservicios.
import { useCallback, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import Constants from 'expo-constants';
import { getServerUrl, health } from '../../lib/api';
import { useSession } from '../../lib/session';
import { ROLE_LABEL } from '../../lib/types';
import { colors } from '../../lib/theme';
import { Badge, Button, Card, Heading, Muted, s, Title, Text } from '../../components/ui';

export default function Account() {
  const { user, signOut } = useSession();
  const [services, setServices] = useState<Array<[string, boolean]>>([]);

  useFocusEffect(useCallback(() => {
    void health().then(setServices);
  }, []));

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content}>
      <Card>
        <Title>{user?.name}</Title>
        <Muted>@{user?.username}</Muted>
        {user && <Badge label={ROLE_LABEL[user.role]} color={colors.accent} />}
      </Card>
      <Card>
        <Heading>Servidor</Heading>
        <Text style={{ color: colors.ink }} selectable>{getServerUrl()}</Text>
        <Heading>Microservicios</Heading>
        <Muted>A través del WAF y el API Gateway</Muted>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {services.map(([name, ok]) => <Badge key={name} label={name} color={ok ? colors.low : colors.crit} />)}
        </View>
      </Card>
      <Card>
        <Muted>Autenticación: Keycloak · JWT RS256</Muted>
        <Muted>Token guardado cifrado (expo-secure-store)</Muted>
        <Muted>Versión de la app: {Constants.expoConfig?.version ?? '1.0.0'}</Muted>
      </Card>
      <Button kind="danger" title="Cerrar sesión" onPress={() => void signOut()} />
    </ScrollView>
  );
}
