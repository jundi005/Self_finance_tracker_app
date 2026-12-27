# Server tiruan untuk uji otomatis widget.
import json, hashlib, sys, datetime
from http.server import BaseHTTPRequestHandler, HTTPServer
H = datetime.date.today().isoformat(); T = 'a' * 64
D = {'aktif': True, 'tugas': [['t1', 'Kirim proposal kerja sama', -2], ['t2', 'Bayar listrik', 0], ['t3', 'Belanja bahan bola susu', 1], ['t4', 'Servis motor yang sudah lama sekali tertunda sejak bulan lalu', 6], ['t5', 'Tanpa tenggat', None]],
     'rutin': [['r1', 'Sholat Subuh berjamaah', '04.30', True], ['r2', 'Murajaah 1 juz', '16.00', False], ['r3', 'Olahraga', None, False]], 'selesai': set(), 'putus': False}
class S(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_POST(self):
        b = json.loads(self.rfile.read(int(self.headers['content-length']))); f = self.path.split('/')[-1]; r = None
        print(json.dumps([f, {k: v for k, v in b.items() if k != 'p_verifier'}]), flush=True)
        if f == 'widget_claim': r = T if b['p_code'] == 'kode-uji' and hashlib.sha256(b['p_verifier'].encode()).hexdigest() == open('/tmp/sidik').read().strip() else None
        elif f != 'atur' and (b.get('p_token') != T or D['putus']): r = 'putus' if f == 'widget_centang' else None
        elif f == 'widget_data':
            t = [x for x in D['tugas'] if x[0] not in D['selesai']]
            r = {'hari': H, 'aktif': D['aktif'], 'jumlah': len(t), 'terlambat': sum(1 for x in t if x[2] is not None and x[2] < 0), 'tugas': [{'id': a, 'nama': n, 'sisa': s} for a, n, s in t], 'rutinitas': [{'id': x[0], 'nama': x[1], 'jam': x[2], 'selesai': x[3], **({'target': x[4], 'jumlah': x[5]} if len(x) > 4 else {})} for x in D['rutin']]}
        elif f == 'widget_saldo': r = 4765000
        elif f == 'widget_centang':
            if b['p_jenis'] == 'tugas': (D['selesai'].add if b['p_selesai'] else D['selesai'].discard)(b['p_id'])
            for x in D['rutin']:
                if x[0] == b['p_id']: x[3] = b['p_selesai']; x[5:] = [0] if len(x) > 4 else []
            r = 'ok'
        elif f == 'widget_jumlah':
            for x in D['rutin']:
                if x[0] == b['p_id']: x[5] = b['p_jumlah']; x[3] = x[5] >= x[4]
            r = 'ok'
        elif f == 'atur': D.update(b['isi']); r = 'ok'
        o = json.dumps(r).encode(); self.send_response(200); self.send_header('content-length', str(len(o))); self.end_headers(); self.wfile.write(o)
HTTPServer(('0.0.0.0', 8787), S).serve_forever()
