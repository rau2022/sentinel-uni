// Pestañas inferiores. El rol "reportante" no ve Avisos ni Bitácora (igual que en la web).
import { useEffect } from 'react';
import { View } from 'react-native';
import Tabs from 'expo-router/js-tabs';
import { router } from 'expo-router';
import { type ColorValue } from 'react-native';
import { Text } from '../../components/ui';
import { Boot } from '../../components/Boot';
import { useSession } from '../../lib/session';
import { canManage } from '../../lib/types';
import { colors, fonts } from '../../lib/theme';
import { recoverPendingPhoto } from '../../lib/draft';

const icon = (glyph: string) => ({ color }: { color: ColorValue }) => <Text style={{ color: color as string, fontSize: 17 }}>{glyph}</Text>;

export default function TabsLayout() {
  const { user } = useSession();
  const manager = canManage(user);

  // Si Android cerró la app mientras la cámara estaba abierta, recupera la foto y vuelve a Reportar.
  useEffect(() => {
    void recoverPendingPhoto().then((found) => {
      if (found) router.navigate('/reportar');
    });
  }, []);

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: colors.bg, borderBottomColor: colors.line, borderBottomWidth: 1 },
        headerTintColor: colors.accent,
        headerTitleStyle: { fontFamily: fonts.monoBold, color: colors.accent, fontSize: 17 },
        headerShadowVisible: false,
        tabBarStyle: { backgroundColor: colors.bg, borderTopColor: colors.line },
        tabBarLabelStyle: { fontFamily: fonts.mono, fontSize: 11 },
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.muted,
        sceneStyle: { backgroundColor: colors.bg },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Incidentes', tabBarIcon: icon('▤') }} />
      <Tabs.Screen name="reportar" options={{ title: 'Reportar', tabBarIcon: icon('＋') }} />
      <Tabs.Screen name="avisos" options={{ title: 'Avisos', tabBarIcon: icon('◉'), href: manager ? undefined : null }} />
      <Tabs.Screen name="bitacora" options={{ title: 'Bitácora', tabBarIcon: icon('≡'), href: manager ? undefined : null }} />
      <Tabs.Screen name="cuenta" options={{ title: 'Cuenta', tabBarIcon: icon('●') }} />
    </Tabs>
    <Boot />
    </View>
  );
}
