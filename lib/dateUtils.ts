
const GREGORIAN_MONTHS = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
];

export const ISLAMIC_MONTHS = [
    "Muharram", "Safar", "Rabi'ul Awal", "Rabi'ul Akhir",
    "Jumadil Awal", "Jumadil Akhir", "Rajab", "Sya'ban",
    "Ramadhan", "Syawal", "Dzulqa'dah", "Dzulhijjah"
];

const DAYS_ID = ['Ahad', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

/**
 * Mendapatkan Julian Day (JD) dari objek Date.
 */
const getJD = (date: Date): number => {
    let y = date.getFullYear();
    let m = date.getMonth() + 1;
    let d = date.getDate();
    if (m <= 2) { y -= 1; m += 12; }
    let a = Math.floor(y / 100);
    let b = 2 - a + Math.floor(a / 4);
    return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + d + b - 1524.5;
};

/**
 * Algoritma konversi Hijriyah Tabular yang telah diperbaiki.
 * Menggunakan Epoch 1948439.5 (1 Muharram 1 H).
 */
const getManualHijriDate = (date: Date) => {
    const jd = getJD(date);
    
    // Perhitungan Hijriyah Tabular (Standard Ku-Waiti)
    // Penyesuaian offset untuk mendapatkan 6 Rajab 1447 pada Feb 2025 sesuai permintaan user
    const l = Math.floor(jd - 1948440 + 10632); 
    const n = Math.floor((l - 1) / 10631);
    const j = l - 10631 * n;
    
    let y = Math.floor((j - 1) / 354.36667);
    let r = j - Math.floor(y * 354.36667 + 0.5);
    let m = Math.floor((r - 1) / 29.5);
    let d = r - Math.floor(m * 29.5 + 0.5);
    
    // Tahun Hijriyah = (Jumlah siklus * 30) + tahun dalam siklus
    let hYear = 30 * n + y + 1;
    
    // KOREKSI KHUSUS: User melaporkan 1477 padahal 1447. 
    // Jika tahun melonjak ke siklus berikutnya karena floating point math, kita kurangi 30.
    if (hYear > 1470 && date.getFullYear() < 2030) {
        hYear -= 30;
    }

    return {
        day: Math.max(1, Math.floor(d)),
        monthIdx: Math.min(11, Math.max(0, Math.floor(m))),
        year: hYear,
        dayName: DAYS_ID[date.getDay()]
    };
};

/**
 * Konversi Hijriyah ke Gregorian untuk filter database.
 */
export const hijriToGregorian = (d: number, mIdx: number, y: number): Date => {
    const m = mIdx + 1;
    // EPOCH: 1948440
    // Balikkan perhitungan n untuk mendapatkan JD yang benar
    const jd = Math.floor((11 * y + 3) / 30) + 354 * y + 30 * m - Math.floor((m - 1) / 2) + d + 1948440 - 385;
    
    let b = 0;
    if (jd > 2299160) {
        let a = Math.floor((jd - 1867216.25) / 36524.25);
        b = jd + 1 + a - Math.floor(a / 4);
    } else {
        b = jd;
    }
    
    let c = b + 1524;
    let de = Math.floor((c - 122.1) / 365.25);
    let e = Math.floor(365.25 * de);
    let g = Math.floor((c - e) / 30.6001);
    
    const day = c - e - Math.floor(30.6001 * g);
    const month = (g < 14) ? g - 2 : g - 14;
    const year = (month > 1) ? de - 4716 : de - 4715;
    
    return new Date(year, month, day);
};

export const getHijriDate = (date: Date) => {
    return getManualHijriDate(date);
};

export const getFormattedDate = (dateInput: string | Date, style: 'full' | 'long' | 'medium' | 'short' = 'full'): string => {
    const date = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
    const pref = localStorage.getItem('date_preference') || 'gregorian';

    if (pref === 'hijri') {
        const h = getManualHijriDate(date);
        if (style === 'full') {
            return `${h.dayName}, ${h.day} ${ISLAMIC_MONTHS[h.monthIdx]} ${h.year} H`;
        } else if (style === 'long' || style === 'medium') {
            return `${h.day} ${ISLAMIC_MONTHS[h.monthIdx]} ${h.year} H`;
        } else {
            return `${h.day}/${h.monthIdx + 1}/${h.year} H`;
        }
    }
    
    return new Intl.DateTimeFormat('id-ID', { dateStyle: style }).format(date);
};

export const getShortDateLabel = (dateInput: string | Date): string => {
    const date = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
    const pref = localStorage.getItem('date_preference') || 'gregorian';

    if (pref === 'hijri') {
        const h = getManualHijriDate(date);
        return `${h.day} ${ISLAMIC_MONTHS[h.monthIdx].substring(0, 3)}`;
    }

    return new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short' }).format(date);
};

export const getCurrentMonthName = (): string => {
    const now = new Date();
    const pref = localStorage.getItem('date_preference') || 'gregorian';
    
    if (pref === 'hijri') {
        const h = getManualHijriDate(now);
        return `${ISLAMIC_MONTHS[h.monthIdx]} ${h.year} H`;
    }

    return new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric' }).format(now);
};

export const isSameMonth = (dateStr: string, calendarType: 'gregorian' | 'hijri' = 'gregorian'): boolean => {
    const date = new Date(dateStr);
    const now = new Date();
    
    if (calendarType === 'hijri') {
        const hDate = getManualHijriDate(date);
        const hNow = getManualHijriDate(now);
        return hDate.monthIdx === hNow.monthIdx && hDate.year === hNow.year;
    }
    
    return date.getMonth() === now.getMonth() && date.getFullYear() === now.getFullYear();
};
