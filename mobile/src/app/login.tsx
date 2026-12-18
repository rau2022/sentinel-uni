// Inicio de sesión. Las credenciales van al API Gateway por HTTPS; quien las valida es Keycloak.
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { getServerUrl, setServerUrl } from '../lib/api';
import { useSession } from '../lib/session';
import { Brand, Button, Card, ErrorText, Field, Muted, s } from '../components/ui';

export default function Login() {
  const { signIn } = useSession();
  const [server, setServer] = useState(getServerUrl());
  const [username, setUsername] = useState('analista');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit() {
    setError('');
    if (!/^https:\/\//.test(server.trim())) {
      setError('La URL del servidor debe empezar con https:// (por ejemplo, la del túnel de Cloudflare).');
      return;
    }
    setBusy(true);
    try {
      await setServerUrl(server);
      await signIn(username.trim(), password);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={s.screen}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={[s.content, { flexGrow: 1, justifyContent: 'center' }]} keyboardShouldPersistTaps="handled">
          <View style={{ alignItems: 'center', gap: 8, marginBottom: 8 }}>
            <Brand size={44} />
            <Muted>Mini-SOC para reportar y resolver incidentes de seguridad</Muted>
          </View>
          <Card style={{ gap: 14 }}>
            <Field label="Servidor (URL HTTPS del túnel o de tu PC)" value={server} onChangeText={setServer}
              autoCapitalize="none" autoCorrect={false} keyboardType="url" placeholder="https://xxxx.trycloudflare.com" />
            <Field label="Usuario" value={username} onChangeText={setUsername} autoCapitalize="none" autoCorrect={false} />
            <Field label="Contraseña" value={password} onChangeText={setPassword} secureTextEntry onSubmitEditing={submit} />
            <ErrorText text={error} />
            <Button title="Ingresar" onPress={submit} busy={busy} />
            <Muted>Usuarios de prueba: analista / analista123, admin / admin123, usuario / usuario123</Muted>
          </Card>
          <Muted>Identidad con Keycloak (JWT RS256). El token se guarda cifrado en el teléfono.</Muted>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
