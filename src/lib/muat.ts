/** Selama menyiapkan bagian lain di belakang layar, kegagalan jaringan tidak boleh memuat ulang halaman. */
export const diam = { aktif: false };

/** Halaman setelah masuk. */
export const tujuan = () => { const t = sessionStorage.getItem('sft_tujuan') ?? ''; return /^\/widget\?/.test(t) ? t : '/beranda'; };
