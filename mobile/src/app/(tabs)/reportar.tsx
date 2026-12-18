// Reportar incidente, con evidencia desde la cámara o la galería del teléfono.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Image, KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { router, useFocusEffect } from 'expo-router';
import { api } from '../../lib/api';
import { INCIDENT_TYPES, type Incident } from '../../lib/types';
import { colors } from '../../lib/theme';
import { Button, Card, Chip, ErrorText, Field, Muted, s, Text } from '../../components/ui';
import { clearDraft, loadDraft, saveDraft, toJpeg, type Photo, type ReportForm } from '../../lib/draft';

export default function Report() {
  const empty: ReportForm = { title: '', type: 'phishing', asset: '', description: '' };
  const [form, setForm] = useState(empty);
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [busy, setBusy] = useState(false);
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState('');
  const loaded = useRef(false);
  const set = (k: keyof ReportForm) => (v: string) => setForm((f) => ({ ...f, [k]: v }));

  // Restaura el borrador (texto y foto) al entrar: así nada se pierde si Android reinicia la app.
  useFocusEffect(
    useCallback(() => {
      void loadDraft().then((d) => {
        if (!loaded.current && d.form) setForm(d.form);
        if (d.photo !== undefined) setPhoto(d.photo); // la pantalla de cámara deja aquí la foto nueva
        loaded.current = true;
      });
    }, []),
  );

  // Guarda el borrador en cada cambio.
  useEffect(() => {
    if (loaded.current) void saveDraft({ form, photo });
  }, [form, photo]);

  async function openCamera() {
    setError('');
    await saveDraft({ form, photo });
    router.push('/camara');
  }

  async function pick(source: 'camera' | 'library') {
    const perm = source === 'camera'
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Permiso denegado', 'Activa el permiso en los ajustes del teléfono para adjuntar evidencia.');
      return;
    }
    await saveDraft({ form }); // por si Android cierra la app mientras la cámara está abierta
    const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 1, exif: false };
    setPicking(true);
    try {
      const res = source === 'camera' ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
      if (!res.canceled && res.assets[0]) setPhoto(await toJpeg(res.assets[0]));
    } catch (e) {
      setError(`No se pudo obtener la foto: ${(e as Error).message}`);
    } finally {
      setPicking(false);
    }
  }

  async function submit() {
    setError('');
    if (form.title.trim().length < 5) {
      setError('El título debe tener al menos 5 caracteres.');
      return;
    }
    setBusy(true);
    try {
      let inc: Incident;
      if (photo) {
        // multipart/form-data, igual que la web: la evidencia va al Object Storage (S3)
        const fd = new FormData();
        Object.entries(form).forEach(([k, v]) => fd.append(k, v));
        fd.append('evidence', { uri: photo.uri, name: photo.name, type: 'image/jpeg' } as unknown as Blob);
        inc = await api<Incident>('/incidents', { method: 'POST', form: fd });
      } else {
        inc = await api<Incident>('/incidents', { method: 'POST', body: form });
      }
      setForm(empty);
      setPhoto(null);
      await clearDraft();
      Alert.alert('Incidente registrado', `${inc.id}: el Triage lo está clasificando.`);
      router.push(`/incidente/${inc.id}`);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView style={s.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
        <Card style={{ gap: 14 }}>
          <Field label="Título" value={form.title} onChangeText={set('title')} placeholder="Ej.: Correo falso pidiendo credenciales" maxLength={120} />
          <View style={{ gap: 6 }}>
            <Text style={s.label}>Tipo</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {INCIDENT_TYPES.map(([k, v]) => <Chip key={k} label={v} selected={form.type === k} onPress={() => set('type')(k)} />)}
            </View>
          </View>
          <Field label="Activo afectado" value={form.asset} onChangeText={set('asset')} placeholder="Ej.: servidor web, correo institucional" />
          <Field label="Descripción" value={form.description} onChangeText={set('description')} placeholder="¿Qué pasó?" multiline />
          <View style={{ gap: 8 }}>
            <Text style={s.label}>Evidencia (foto)</Text>
            {photo && <Image source={{ uri: photo.uri }} style={{ width: '100%', height: 180, borderRadius: 8 }} resizeMode="cover" />}
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <View style={{ flex: 1 }}><Button kind="ghost" title="Tomar foto" disabled={picking} onPress={() => void openCamera()} /></View>
              <View style={{ flex: 1 }}><Button kind="ghost" title="Galería" busy={picking} onPress={() => void pick('library')} /></View>
            </View>
            {photo && <Button kind="danger" title="Quitar foto" onPress={() => setPhoto(null)} />}
          </View>
          <ErrorText text={error} />
          <Button title="Reportar" onPress={submit} busy={busy} />
        </Card>
        <Muted>Al reportar se publica IncidentCreated en el Event Bus; el Triage asigna la severidad en segundos.</Muted>
        <View style={{ height: 24, backgroundColor: colors.bg }} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
