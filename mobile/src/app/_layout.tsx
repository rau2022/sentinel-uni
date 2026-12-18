// Raíz de la app (Expo Router): sesión + navegación protegida.
// Sin sesión solo se puede ver /login; con sesión, las pestañas y el detalle de incidente.
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ActivityIndicator, View } from 'react-native';
import { useFonts } from 'expo-font';
// Solo los 3 archivos que usa la app (importar el paquete entero sumaría ~2 MB de fuentes)
import { IBMPlexMono_400Regular } from '@expo-google-fonts/ibm-plex-mono/400Regular';
import { IBMPlexMono_600SemiBold } from '@expo-google-fonts/ibm-plex-mono/600SemiBold';
import { VT323_400Regular } from '@expo-google-fonts/vt323/400Regular';
import { SessionProvider, useSession } from '../lib/session';
import { colors, fonts } from '../lib/theme';

function RootNavigator() {
  const { ready, user } = useSession();
  // Mismas fuentes que la web: IBM Plex Mono (texto) y VT323 (marca y cifras), incluidas en la app.
  const [fontsLoaded, fontError] = useFonts({ IBMPlexMono_400Regular, IBMPlexMono_600SemiBold, VT323_400Regular });
  if (!ready || (!fontsLoaded && !fontError)) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg, justifyContent: 'center' }}>
        <ActivityIndicator color={colors.accent} size="large" />
      </View>
    );
  }
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.bg },
        headerTintColor: colors.accent,
        headerTitleStyle: { fontFamily: fonts.monoBold, color: colors.accent },
        headerShadowVisible: false,
        contentStyle: { backgroundColor: colors.bg },
      }}
    >
      <Stack.Protected guard={!!user}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="incidente/[id]" options={{ title: 'Incidente' }} />
        <Stack.Screen name="camara" options={{ title: 'Tomar foto de evidencia', headerShown: false, animation: 'slide_from_bottom' }} />
      </Stack.Protected>
      <Stack.Protected guard={!user}>
        <Stack.Screen name="login" options={{ headerShown: false }} />
      </Stack.Protected>
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <SessionProvider>
      <StatusBar style="light" />
      <RootNavigator />
    </SessionProvider>
  );
}
