const dots = (n: number) => String(Math.round(Math.abs(n))).replace(/\B(?=(\d{3})+$)/g, '.');
export const rp = (n: number) => (n < 0 ? '−' : '') + 'Rp' + dots(n);
export const signed = (n: number) => (n < 0 ? '−' : n > 0 ? '+' : '') + 'Rp' + dots(n);
export const digits = (s: string) => s.replace(/\D/g, '').replace(/^0+(?=\d)/, '').slice(0, 13);
export const withDots = (s: string) => s.replace(/\B(?=(\d{3})+$)/g, '.');
export const short = (n: number) => (n >= 1e9 ? (n / 1e9).toFixed(1) + ' M' : n >= 1e6 ? (n / 1e6).toFixed(1) + ' jt' : Math.round(n / 1e3) + ' rb').replace('.', ',').replace(',0 ', ' ');
export const waLink = (phone: string, text: string) => `https://wa.me/${phone.replace(/\D/g, '').replace(/^0/, '62')}?text=${encodeURIComponent(text)}`;
export const waLabel = (p: string) => { const d = p.replace(/\D/g, '').replace(/^62/, '0'); return `${d.slice(0, 4)} ${d.slice(4, 8)} ${d.slice(8)}`.trim(); };
export const newId = () => crypto.randomUUID();
