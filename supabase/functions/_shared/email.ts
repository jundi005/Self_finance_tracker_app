/** Email langganan Kashari, dikirim lewat Resend. Kuncinya disimpan di Secrets dengan nama RESEND_API_KEY. */
const SITUS = 'https://kashari.web.id', F = 'font-family:Arial,Helvetica,sans-serif';
export type Kiriman = { email: string; nama: string; key: string; jenis: string; isi: Record<string, unknown> };
/** Nama dan alasan ditulis orang lain, jadi tidak boleh menjadi HTML. */
const aman = (t: unknown) => String(t ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

type Surat = { subjek: string; judul: string; paragraf: string[]; kotak?: [string, string][]; tombol: string; url: string; kaki?: string };
function isiSurat({ jenis, isi, nama }: Kiriman): Surat | null {
  const salam = `Assalamu’alaikum${nama ? `, ${aman(nama)}` : ''}. `, x = (k: string) => aman(isi[k]);
  if (jenis === 'selamat') return { subjek: 'Akun Kashari Anda sudah siap', judul: 'Akun Anda sudah siap', paragraf: [`${salam}Mulai dari tiga hal ini, sekitar 5 menit:`, '<strong>1.</strong> Isi saldo tunai, bank, dan e-wallet.<br><strong>2.</strong> Atur budget bulan ini.<br><strong>3.</strong> Catat satu pengeluaran hari ini.'], kotak: [['Masa gratis sampai', x('sampai')]], tombol: 'Buka Kashari', url: '/beranda', kaki: `Panduan bergambar: <a href="${SITUS}/panduan" style="color:#6d28d9">kashari.web.id/panduan</a>` };
  if (jenis === 'masa') { const apa = isi.gratis ? 'Masa gratis' : 'Masa aktif', a = apa.toLowerCase(); return { subjek: `${apa} Kashari berakhir 3 hari lagi`, judul: `${apa} berakhir 3 hari lagi`, paragraf: [`${salam}${apa} Anda berakhir pada ${x('sampai')}.`, `Pilih paket supaya tetap bisa mencatat. Kalau ${a} tidak dilanjutkan, tidak ada tagihan, dan data lama tetap bisa dilihat serta diunduh.`], kotak: ((isi.paket ?? []) as [string, string][]).map(([p, h]) => [aman(p), aman(h)]), tombol: 'Pilih paket', url: '/langganan' }; }
  if (jenis === 'aktif') return { subjek: 'Pembayaran diterima, paket Kashari Anda aktif', judul: 'Paket Anda sudah aktif', paragraf: [`${salam}Terima kasih, pembayaran Anda sudah kami terima.`], kotak: [['Paket', x('paket')], ['Dibayar', x('dibayar')], ['Berlaku sampai', x('sampai')]], tombol: 'Buka Kashari', url: '/beranda' };
  if (jenis === 'tolak') return { subjek: 'Bukti transfer Anda perlu dikirim ulang', judul: 'Bukti transfer perlu dikirim ulang', paragraf: [`${salam}Bukti transfer Anda belum bisa kami terima.`, 'Setelah diperbaiki, kirim lagi dari halaman Langganan. Kalau ada yang kurang jelas, tanyakan lewat WhatsApp.'], kotak: [['Alasan', x('alasan')]], tombol: 'Kirim ulang bukti', url: '/langganan' };
  return null;
}
const polos = (h: string) => h.replace(/<br>/g, '\n').replace(/<[^>]+>/g, '').replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)));
export function susun(k: Kiriman): { subject: string; html: string; text: string } | null {
  const s = isiSurat(k); if (!s) return null; const kotak = s.kotak ?? [], url = SITUS + s.url;
  const baris = kotak.map(([a, b], i) => { const p = `padding:${i ? 4 : 14}px 18px ${i === kotak.length - 1 ? 14 : 4}px;${F};font-size:15px;line-height:22px`; return `<tr><td style="${p};color:#625c80">${a}</td><td align="right" style="${p};font-weight:bold;color:#1b1246">${b}</td></tr>`; }).join('');
  const html = `<!DOCTYPE html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${s.judul}</title></head><body style="margin:0;padding:0;background:#f3f1f8"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3f1f8"><tr><td align="center" style="padding:28px 14px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px">
<tr><td style="padding:0 4px 18px"><table role="presentation" cellpadding="0" cellspacing="0"><tr><td><img src="${SITUS}/icon-192.png" width="38" height="38" alt="" style="display:block;border:0"></td><td style="padding-left:11px;${F};font-size:21px;font-weight:bold;color:#1b1246">Kashari</td></tr></table></td></tr>
<tr><td style="background:#ffffff;border-radius:18px;padding:32px 28px"><h1 style="margin:0 0 14px;${F};font-size:24px;line-height:32px;color:#1b1246">${s.judul}</h1>${s.paragraf.map((p) => `<p style="margin:0 0 14px;${F};font-size:16px;line-height:25px;color:#3f3a5c">${p}</p>`).join('')}
${baris ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:6px 0 20px;background:#f3f1f8;border-radius:12px">${baris}</table>` : ''}<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 6px"><tr><td style="background:#6d28d9;border-radius:12px"><a href="${url}" style="display:inline-block;padding:15px 28px;${F};font-size:16px;font-weight:bold;color:#ffffff;text-decoration:none">${s.tombol}</a></td></tr></table></td></tr>
<tr><td style="padding:20px 6px 0;${F};font-size:13px;line-height:20px;color:#625c80">${s.kaki ? s.kaki + '<br><br>' : ''}Kashari tidak pernah meminta kata sandi, PIN, atau OTP bank Anda lewat email.<br>Butuh bantuan? <a href="https://wa.me/6282134342089" style="color:#6d28d9">WhatsApp 0821 3434 2089</a></td></tr></table></td></tr></table></body></html>`;
  const text = [s.judul, ...s.paragraf.map(polos), kotak.map(([a, b]) => `${polos(a)}: ${polos(b)}`).join('\n'), `${s.tombol}: ${url}`, 'Butuh bantuan? WhatsApp 0821 3434 2089'].filter(Boolean).join('\n\n');
  return { subject: s.subjek, html, text };
}
/** 'ok', 'lewati' bila alamatnya memang tidak bisa dikirimi, atau 'berhenti' bila Resend sedang menolak semuanya. */
export async function kirimEmail(kunci: string, dari: string, k: Kiriman): Promise<'ok' | 'lewati' | 'berhenti'> {
  const s = susun(k); if (!s) return 'lewati';
  const r = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: `Bearer ${kunci}`, 'Content-Type': 'application/json', 'Idempotency-Key': k.key.slice(0, 200) }, body: JSON.stringify({ from: dari, to: [k.email], ...s }) });
  if (r.ok) return 'ok';
  const t = await r.text().catch(() => ''); console.error('email', r.status, t.slice(0, 200));
  return r.status === 422 || r.status === 400 ? 'lewati' : 'berhenti';
}
