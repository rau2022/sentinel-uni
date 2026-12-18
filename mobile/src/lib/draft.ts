// Borrador del reporte: sobrevive si Android cierra la app mientras la cámara está abierta.
import * as SecureStore from 'expo-secure-store';
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

export type ReportForm = { title: string; type: string; asset: string; description: string };
export type Photo = { uri: string; name: string };
export type Draft = { form?: ReportForm; photo?: Photo | null };

const KEY = 'reportDraft';

export async function loadDraft(): Promise<Draft> {
  try {
    const raw = await SecureStore.getItemAsync(KEY);
    return raw ? (JSON.parse(raw) as Draft) : {};
  } catch {
    return {};
  }
}

export async function saveDraft(patch: Draft) {
  try {
    const current = await loadDraft();
    await SecureStore.setItemAsync(KEY, JSON.stringify({ ...current, ...patch }));
  } catch {
    /* el borrador es una ayuda, no debe romper el formulario */
  }
}

export async function clearDraft() {
  await SecureStore.deleteItemAsync(KEY).catch(() => undefined);
}

/**
 * Reduce la foto a 1280 px en JPEG (pesa poco; iPhone usa HEIC). Si el teléfono no puede
 * procesarla, se envía la original cuando ya es JPEG.
 */
export async function toJpeg(asset: { uri: string; width?: number; height?: number }): Promise<Photo> {
  const name = `evidencia-${Date.now()}.jpg`;
  try {
    const width = Math.min(asset.width || 1280, 1280);
    const image = await ImageManipulator.manipulate(asset.uri).resize({ width }).renderAsync();
    const result = await image.saveAsync({ compress: 0.7, format: SaveFormat.JPEG });
    return { uri: result.uri, name };
  } catch {
    return { uri: asset.uri, name };
  }
}

/**
 * Android puede cerrar la app mientras la cámara está abierta; al volver, la foto queda
 * "pendiente". Si la hay, la guarda en el borrador y devuelve true.
 */
export async function recoverPendingPhoto(): Promise<boolean> {
  try {
    const res = await ImagePicker.getPendingResultAsync();
    if (!res || 'code' in res || res.canceled || !res.assets?.[0]) return false;
    await saveDraft({ photo: await toJpeg(res.assets[0]) });
    return true;
  } catch {
    return false;
  }
}
