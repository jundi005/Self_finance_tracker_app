#!/bin/bash
# Uji otomatis di emulator. Hasil: tangkapan layar dan daftar LOLOS/GAGAL.
cd "$(dirname "$0")"; O=${1:-/tmp/hasil}; V=$2; mkdir -p "$O"; P=id.kashari.app; L=/tmp/server-$V.log
catat() { if [ "$2" = ya ]; then echo "$V LOLOS $1"; else echo "$V GAGAL $1"; fi | tee -a "$O/uji.txt"; }
foto() { adb exec-out screencap -p > "$O/$V-$1.png"; }
pohon() { rm -f /tmp/u.xml; for i in 1 2 3 4 5 6; do adb shell rm -f /sdcard/u.xml; adb shell uiautomator dump /sdcard/u.xml >/dev/null 2>&1; adb exec-out cat /sdcard/u.xml > /tmp/u.xml 2>/dev/null; grep -q "<node" /tmp/u.xml && break; sleep 1; done; }
ada() { pohon; grep -qF "$1" /tmp/u.xml && echo ya || echo tidak; }
tekan() { pohon; python3 - "$1" <<'PY'
import re,sys,subprocess
s=open('/tmp/u.xml').read()
for n in re.findall(r'<node [^>]*>',s):
    if 'content-desc="%s"'%sys.argv[1] in n or 'text="%s"'%sys.argv[1] in n:
        a=list(map(int,re.findall(r'\d+',re.search(r'bounds="([^"]*)"',n).group(1)))); subprocess.run(['adb','shell','input','tap',str((a[0]+a[2])//2),str((a[1]+a[3])//2)]); break
else: print('tidak ketemu:',sys.argv[1])
PY
}
nyala() { python3 server.py >> $L 2>&1 & SV=$!; sleep 1; }
atur() { curl -s -X POST -d "{\"isi\":$1}" http://127.0.0.1:8787/atur >/dev/null; }
layar() { adb shell am start -n $P/.Uji --ei hal $1 ${2:+--ei t $2} >/dev/null; sleep 3; }
# emulator yang baru menyala sering menampilkan dialog "tidak merespons" milik peluncurnya sendiri
adb shell settings put global hide_error_dialogs 1; sleep 40; for i in 1 2 3; do [ "$(ada "responding")" = ya ] && tekan "Close app" && sleep 4; done
# Chrome tanpa layar perkenalan, dan anggap aplikasi uji sudah terverifikasi (tanda tangannya berbeda dari yang rilis)
adb shell "echo 'chrome --disable-fre --no-first-run --no-default-browser-check --disable-digital-asset-link-verification-for-url=https://kashari.web.id' > /data/local/tmp/chrome-command-line"; adb shell am set-debug-app --persistent com.android.chrome; adb shell am force-stop com.android.chrome
nyala
adb install -r -g ../app/build/outputs/apk/debug/app-debug.apk; adb shell appwidget grantbind --package $P --user 0
adb shell settings put global hide_error_dialogs 1; adb shell settings put global window_animation_scale 0; adb shell settings put global transition_animation_scale 0; adb shell cmd uimode night no
layar 1; for i in $(seq 15); do [ "$(ada "Hubungkan akun")" = ya ] && break; sleep 5; done; foto 1-belum-terhubung; catat "tampilan belum terhubung" $(ada "Hubungkan akun")
layar 2; foto 2-belum-terhubung
# menghubungkan: aplikasi membuat rahasia dan membuka halaman website
adb shell am start -n $P/.Hubungkan >/dev/null; sleep 6
adb shell run-as $P cat shared_prefs/widget.xml > /tmp/w.xml; R=$(grep -oP 'name="rahasia">\K[^<]+' /tmp/w.xml); S=$(grep -oP 'name="tanda">\K[^<]+' /tmp/w.xml); echo -n "$R" | sha256sum | cut -d' ' -f1 > /tmp/sidik
catat "alamat halaman memuat sidik, bukan rahasia" $(adb shell dumpsys activity activities | grep -q "$R" && echo tidak || echo ya)
adb shell am start -a android.intent.action.VIEW -d kashari://widget --es kode kode-uji --es s salah --es url http://10.0.2.2:8787 --es kunci x $P >/dev/null; sleep 3; foto 3-tanda-salah
catat "tanda yang salah ditolak" $(ada "sudah tidak berlaku"); catat "server tidak dihubungi saat tanda salah" $([ $(grep -c widget_claim $L) = 0 ] && echo ya || echo tidak)
adb shell am start -n $P/.Hubungkan >/dev/null; sleep 5; adb shell run-as $P cat shared_prefs/widget.xml > /tmp/w.xml; R=$(grep -oP 'name="rahasia">\K[^<]+' /tmp/w.xml); S=$(grep -oP 'name="tanda">\K[^<]+' /tmp/w.xml); echo -n "$R" | sha256sum | cut -d' ' -f1 > /tmp/sidik
adb shell am start -a android.intent.action.VIEW -d kashari://widget --es kode kode-uji --es s $S --es url http://10.0.2.2:8787 --es kunci x $P >/dev/null; sleep 5
adb shell am start -n $P/.Uji --ei diam 1 >/dev/null; sleep 4; foto 16-terpasang-lalu-terhubung; catat "widget lama ikut berubah setelah terhubung" $(ada "Hubungkan ke akun Anda" | sed 's/ya/x/;s/tidak/ya/;s/x/tidak/'); catat "isi widget lama tampil" $(ada "Lewat 2 hari")
layar 1; foto 4-besar-terang; catat "widget terhubung dan berisi" $(ada "5 belum selesai, 1 terlambat"); catat "tenggat terlambat" $(ada "Lewat 2 hari"); catat "rutinitas tampil" $(ada "Rutinitas hari ini, 1 dari 3")
adb shell cmd uimode night yes; sleep 3; layar 1; foto 5-besar-gelap; layar 2; foto 6-kecil-gelap; catat "jumlah tugas" $(ada 'text="5"')
layar 1; tekan "Tandai selesai: Bayar listrik"; sleep 4; foto 7-dicentang
catat "centang terkirim" $(grep widget_centang $L | grep t2 | grep -q true && echo ya || echo tidak); catat "tercoret dan jumlah berkurang" $(ada "4 belum selesai, 1 terlambat")
tekan "Batalkan centang: Bayar listrik"; sleep 4; catat "batal centang" $(ada "5 belum selesai, 1 terlambat")
tekan "Tandai selesai: Murajaah 1 juz"; sleep 4; catat "centang rutinitas" $(ada "Rutinitas hari ini, 2 dari 3")
layar 2; tekan "Tampilkan saldo"; sleep 4; foto 8-saldo; catat "saldo tampil" $(ada "Rp4.765.000"); sleep 45; catat "saldo tertutup lagi" $(ada "Rp4.765.000" | sed 's/ya/x/;s/tidak/ya/;s/x/tidak/')
# internet putus
kill $SV; sleep 1; layar 1; tekan "Segarkan"; sleep 7; catat "keterangan saat putus" $(ada "Diperbarui terakhir"); tekan "Tandai selesai: Bayar listrik"; sleep 6; foto 9-putus; catat "centang tetap tampil saat putus" $(ada "Batalkan centang: Bayar listrik")
nyala; sleep 1; tekan "Segarkan"; sleep 6; catat "centang tertunda terkirim setelah tersambung" $(tail -5 $L | grep widget_centang | grep t2 | grep -q true && echo ya || echo tidak); catat "tugas selesai hilang setelah disegarkan" $(ada "Bayar listrik" | sed 's/ya/x/;s/tidak/ya/;s/x/tidak/')
atur '{"aktif":false}'; tekan "Segarkan"; sleep 4; tekan "Tandai selesai: Belanja bahan bola susu"; sleep 3; foto 10-habis; catat "masa aktif habis" $(ada "Masa aktif habis"); catat "tidak bisa mencentang saat habis" $(grep widget_centang $L | grep -q t3 && echo tidak || echo ya); atur '{"aktif":true}'
layar 1 230; foto 11-pendek; layar 1 600; foto 12-tinggi
# daftar panjang: digulir sampai bawah, rutinitas berjumlah ditambah satu per satu
geser() { adb shell input swipe 500 $1 500 $2 400; sleep 2; }
atur '{"tugas":[["p1","Tugas panjang 1",0],["p2","Tugas panjang 2",0],["p3","Tugas panjang 3",0],["p4","Tugas panjang 4",0],["p5","Tugas panjang 5",0],["p6","Tugas panjang 6",0],["p7","Tugas panjang 7",0],["p8","Tugas panjang 8",0],["p9","Tugas panjang 9",0],["p10","Tugas panjang 10",0],["p11","Tugas panjang 11",0],["p12","Tugas terakhir",0]],"rutin":[["h1","Murajaah halaman","06.00",false,4,2],["h2","Baca buku","21.30",false]]}'; layar 1; tekan "Segarkan"; sleep 5; foto 20-panjang
catat "tugas ke-12 belum terlihat sebelum digulir" $(ada "Tugas terakhir" | sed 's/ya/x/;s/tidak/ya/;s/x/tidak/')
geser 900 300; geser 900 300; geser 900 300; foto 21-digulir; catat "digulir sampai tugas terakhir" $(ada "Tugas terakhir"); catat "rutinitas berjumlah tampil" $(ada "2 dari 4"); catat "rutinitas terakhir tampil" $(ada "Baca buku")
tekan "Tambah satu: Murajaah halaman"; sleep 5; foto 22-ditambah; catat "tombol tambah menjadi 3 dari 4" $(ada "3 dari 4"); catat "jumlah terkirim" $(grep widget_jumlah $L | grep h1 | grep -q '"p_jumlah": 3' && echo ya || echo tidak); catat "posisi gulir tetap setelah menekan" $(ada "Baca buku")
tekan "Tambah satu: Murajaah halaman"; sleep 5; catat "penuh langsung tercentang" $(ada "Batalkan centang: Murajaah halaman"); foto 23-penuh
tekan "Tandai selesai: Tugas terakhir"; sleep 5; catat "centang tugas di bawah" $(grep widget_centang $L | grep p12 | grep -q true && echo ya || echo tidak)
layar 2; geser 500 300; geser 500 300; geser 500 300; geser 500 300; geser 500 300; foto 24-sedang-digulir; catat "widget sedang bisa digulir" $(ada "Tugas panjang 11")
layar 1; tekan "Tugas panjang 1"; sleep 8; catat "menekan nama membuka aplikasi" $(adb shell dumpsys activity activities | grep ResumedActivity | grep -qiE "chrome|$P/.Buka" && echo ya || echo tidak); adb shell input keyevent KEYCODE_HOME; sleep 2
atur '{"tugas":[],"rutin":[]}'; layar 1; tekan "Segarkan"; sleep 4; foto 13-kosong; catat "semua selesai" $(ada "Semua tugas selesai")
atur '{"rutin":[["r1","Tasmi Halaqah","05.00",true],["r2","Al Muharror","05.30",true],["r3","Tidur malam","23.00",false]]}'; tekan "Segarkan"; sleep 4; foto 17-tanpa-tugas; catat "tanpa tugas, rutinitas tetap tampil" $(ada "Tidur malam")
atur '{"tugas":[["t9","Tugas baru",0]]}'; tekan "Segarkan"; sleep 4; foto 18-tugas-baru; catat "tugas baru muncul setelah kosong" $(ada "Tugas baru")
# ide: ditulis dari widget tanpa membuka aplikasi
adb shell cmd uimode night no; atur '{"tugas":[["t9","Tugas baru",0]]}'; layar 3; tekan "Segarkan ide"; sleep 4; foto 30-ide; catat "widget ide berisi" $(ada "2 belum diolah"); catat "jam ide" $(ada "09.30")
tekan "Tulis ide"; sleep 4; foto 31-tulis; catat "kotak tulis muncul" $(ada "Ide baru"); catat "papan ketik langsung muncul" $(adb shell dumpsys input_method | grep -q "mInputShown=true" && echo ya || echo tidak)
adb shell input text "Ide%spertama"; adb shell input keyevent 66; adb shell input text "Ide%skedua"; sleep 2; foto 32-dua; tekan "Simpan 2 ide"; sleep 5; foto 33-tersimpan
catat "dua ide terkirim" $(grep widget_ide $L | tail -1 | grep -i "ide pertama" | grep -qi "ide kedua" && echo ya || echo tidak); catat "ide baru tampil" $(ada "4 belum diolah"); catat "kembali ke layar utama" $(adb shell dumpsys activity activities | grep ResumedActivity | grep -q "Uji" && echo ya || echo tidak)
tekan "Tandai selesai: Jual paket kopi untuk kantor"; sleep 4; catat "ide dicentang" $(grep widget_centang $L | grep i1 | grep -q true && echo ya || echo tidak); catat "hitungan ide berkurang" $(ada "3 belum diolah")
tekan "Tulis ide"; sleep 3; adb shell input text "Belum%sdisimpan"; sleep 1; adb shell input keyevent KEYCODE_BACK; sleep 1; adb shell input keyevent KEYCODE_BACK; sleep 2; layar 3; tekan "Tulis ide"; sleep 3; catat "tulisan tidak hilang saat tertutup" $(ada "elum disimpan"); tekan "Batal"; sleep 2; tekan "Tulis ide"; sleep 3; catat "batal mengosongkan" $(ada "elum disimpan" | sed 's/ya/x/;s/tidak/ya/;s/x/tidak/')
kill $SV; sleep 1; adb shell input text "Tanpa%sinternet"; sleep 1; tekan "Simpan"; sleep 7; foto 34-putus; catat "ide tetap tampil saat putus" $(ada "anpa internet"); nyala; atur '{"ide":[]}'; sleep 1; tekan "Segarkan ide"; sleep 6; catat "ide tertunda terkirim" $(grep widget_ide $L | tail -1 | grep -qi "tanpa internet" && echo ya || echo tidak); catat "ide tidak dobel" $(ada "1 belum diolah")
atur '{"tanpa_ide":true,"tugas":[["t9","Tugas server lama",0]]}'; tekan "Tulis ide"; sleep 3; adb shell input text "Server%slama"; sleep 1; tekan "Simpan"; sleep 5; tekan "Segarkan ide"; sleep 5; catat "server lama: ide menunggu, tidak hilang" $(ada "erver lama"); layar 1; catat "server lama: tugas tetap diperbarui" $(ada "Tugas server lama"); atur '{"tanpa_ide":false}'; layar 3; tekan "Segarkan ide"; sleep 6; catat "terkirim setelah server diperbarui" $(grep widget_ide $L | tail -1 | grep -qi "server lama" && echo ya || echo tidak)
adb shell cmd uimode night yes; sleep 2; layar 3; foto 35-ide-gelap; tekan "Tulis ide"; sleep 3; foto 36-tulis-gelap; tekan "Batal"; sleep 1; layar 1
atur '{"putus":true}'; tekan "Segarkan"; sleep 4; foto 14-diputus; catat "diputus dari website" $(ada "Hubungkan akun")
layar 3; foto 37-ide-terputus; catat "widget ide minta dihubungkan" $(ada "Hubungkan akun")
adb shell cmd uimode night no; adb shell am start -n $P/.Buka >/dev/null; sleep 25; foto 15-aplikasi; adb shell dumpsys activity activities | grep ResumedActivity >> $O/uji.txt
catat "pintasan ikon terdaftar" $([ "$(adb shell dumpsys shortcut $P | grep -oE 'id=(catat|tugas|ide)' | sort -u | wc -l)" = 3 ] && echo ya || echo tidak)
adb shell am start -a android.intent.action.VIEW -n $P/.Buka -d "https://kashari.web.id/produktivitas?apk=6" >/dev/null; sleep 6; catat "pintasan membuka aplikasi" $(adb shell dumpsys activity activities | grep ResumedActivity | grep -qiE "chrome|$P" && echo ya || echo tidak)
adb logcat -d -b main,system,crash | grep -E "E AndroidRuntime|ANR in id.kashari|UJI" | tail -80 > "$O/$V-log.txt"; catat "tidak ada yang berhenti mendadak" $(grep -qE "FATAL|ANR" "$O/$V-log.txt" && echo tidak || echo ya)
cp $L "$O/"; kill $SV; exit 0
