import { supabase } from './supabase.ts';

/** Memperkecil foto sebelum diunggah, supaya hemat kuota dan tempat simpan. */
export async function shrink(file: File, max = 512, quality = 0.85) {
  const img = await createImageBitmap(file), k = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement('canvas');
  c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  const x = c.getContext('2d')!; x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
  return new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('gambar'))), 'image/jpeg', quality));
}
export type Ember = 'struk' | 'bukti';
/** Mengunggah foto pribadi ke folder pemiliknya. Hasilnya alamat berkas, bukan tautan umum. */
export async function kirimFoto(ember: Ember, uid: string, file: File) {
  let foto: Blob;
  try { foto = await shrink(file, 1400, 0.72); } catch { throw new Error('GAMBAR_RUSAK'); }
  const path = `${uid}/${crypto.randomUUID()}.jpg`, { error } = await supabase.storage.from(ember).upload(path, foto, { contentType: 'image/jpeg' });
  if (error) throw new Error('GAMBAR_GAGAL'); return path;
}
/** Tautan sementara, hangus dalam 10 menit. */
export async function lihatFoto(ember: Ember, path: string) {
  const { data, error } = await supabase.storage.from(ember).createSignedUrl(path, 600); if (error) throw error; return data.signedUrl;
}
