import { Capacitor } from '@capacitor/core';
import type { Photo } from './ai';

async function draw(src: string, max: number, quality: number): Promise<string> {
  const img = new Image(); img.src = src; await img.decode();
  const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
  const cv = document.createElement('canvas');
  cv.width = Math.max(1, Math.round(img.naturalWidth * k)); cv.height = Math.max(1, Math.round(img.naturalHeight * k));
  const g = cv.getContext('2d')!; g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height);
  g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, cv.width, cv.height);
  return cv.toDataURL('image/jpeg', quality);
}

/** Уменьшает снимок; заодно пропадают EXIF и координаты съёмки. */
export async function readPhoto(file: Blob, max = 1280): Promise<Photo> {
  const url = URL.createObjectURL(file);
  try {
    const dataUrl = await draw(url, max, 0.85);
    return { dataUrl, base64: dataUrl.slice(dataUrl.indexOf(',') + 1) };
  } catch { throw new Error('Не получилось открыть это фото'); }
  finally { URL.revokeObjectURL(url); }
}
export const toPhoto = (dataUrl: string): Photo => ({ dataUrl, base64: dataUrl.slice(dataUrl.indexOf(',') + 1) });
export const thumb = (dataUrl: string) => draw(dataUrl, 640, 0.72);

export async function shareImage(name: string, dataUrl: string) {
  const data = dataUrl.slice(dataUrl.indexOf(',') + 1);
  if (Capacitor.isNativePlatform()) {
    const [{ Filesystem, Directory }, { Share }] = await Promise.all([import('@capacitor/filesystem'), import('@capacitor/share')]);
    const { uri } = await Filesystem.writeFile({ path: name, data, directory: Directory.Cache });
    try { await Share.share({ title: 'Моя неделя', files: [uri] }); } catch (e) { if (!/cancel/i.test(String((e as Error)?.message))) throw e; }
    return;
  }
  const a = document.createElement('a'); a.href = dataUrl; a.download = name; a.click();
}

export async function shareFile(name: string, text: string, type: string) {
  if (Capacitor.isNativePlatform()) {
    const [{ Filesystem, Directory, Encoding }, { Share }] = await Promise.all([import('@capacitor/filesystem'), import('@capacitor/share')]);
    const { uri } = await Filesystem.writeFile({ path: name, data: text, directory: Directory.Cache, encoding: Encoding.UTF8 });
    try { await Share.share({ title: name, files: [uri] }); }
    catch (e) { if (!/cancel/i.test(String((e as Error)?.message))) throw e; }
    return;
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
