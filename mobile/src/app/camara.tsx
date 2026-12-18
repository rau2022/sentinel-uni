// Cámara dentro de la app (expo-camera). No se abre la app de cámara del sistema, así Android
// no cierra SentinelUNI por falta de memoria y no se pierde el reporte.
import { useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { router } from 'expo-router';
import { saveDraft, toJpeg } from '../lib/draft';
import { colors } from '../lib/theme';
import { Button, ErrorText, Muted, s, Text } from '../components/ui';

export default function Camera() {
  const [permission, requestPermission] = useCameraPermissions();
  const camera = useRef<CameraView>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [facing, setFacing] = useState<'back' | 'front'>('back');
  const [error, setError] = useState('');

  if (!permission) return <View style={s.screen} />;

  if (!permission.granted) {
    return (
      <View style={[s.screen, s.content, { justifyContent: 'center', gap: 16 }]}>
        <Muted>SentinelUNI necesita la cámara para adjuntar evidencia al incidente.</Muted>
        <Button title="Permitir cámara" onPress={() => void requestPermission()} />
        {!permission.canAskAgain && <Muted>El permiso fue bloqueado: actívalo en Ajustes › Apps › Expo Go › Permisos.</Muted>}
      </View>
    );
  }

  async function shoot() {
    if (!camera.current || !ready || busy) return;
    setBusy(true);
    setError('');
    try {
      const pic = await camera.current.takePictureAsync({ quality: 0.7, shutterSound: false });
      const photo = await toJpeg({ uri: pic.uri, width: pic.width, height: pic.height });
      await saveDraft({ photo });
      router.back();
    } catch (e) {
      setError(`No se pudo tomar la foto: ${(e as Error).message}`);
      setBusy(false);
    }
  }

  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      <CameraView ref={camera} style={{ flex: 1 }} facing={facing} onCameraReady={() => setReady(true)} />
      <View style={{ padding: 20, paddingBottom: 36, gap: 10, backgroundColor: colors.bg }}>
        <ErrorText text={error} />
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Pressable onPress={() => router.back()} hitSlop={12}>
            <Text style={{ color: colors.muted, fontSize: 16 }}>Cancelar</Text>
          </Pressable>
          <Pressable
            onPress={() => void shoot()}
            disabled={!ready || busy}
            style={{
              width: 72, height: 72, borderRadius: 36, borderWidth: 5, borderColor: colors.ink,
              backgroundColor: busy ? colors.muted : colors.accent, opacity: ready ? 1 : 0.5,
            }}
          />
          <Pressable onPress={() => setFacing((f) => (f === 'back' ? 'front' : 'back'))} hitSlop={12}>
            <Text style={{ color: colors.muted, fontSize: 16 }}>Girar</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}
