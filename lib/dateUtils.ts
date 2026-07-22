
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
const getManualHijriDate = (date: Date) => {
    const parts = new Intl.DateTimeFormat('en-US-u-ca-islamic-umalqura', {
        day: 'numeric', month: 'numeric', year: 'numeric'
    }).formatToParts(date);
    
    let day = 1, month = 1, year = 1448;
    for (const p of parts) {
        if (p.type === 'day') day = parseInt(p.value, 10);
        if (p.type === 'month') month = parseInt(p.value, 10);
        if (p.type === 'year') year = parseInt(p.value, 10);
    }
    
    return {
        day,
        monthIdx: month - 1,
        year,
        dayName: DAYS_ID[date.getDay()]
    };
};

export const getHijriDate = (date: Date) => {
    return getManualHijriDate(date);
};

export const getFormattedDate = (dateInput: string | Date, style: 'full' | 'long' | 'medium' | 'short' = 'full'): string => {
    let date = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
    if (typeof dateInput === 'string' && dateInput.length === 10 && dateInput.indexOf('-') === 4) {
        const parts = dateInput.split('-');
        date = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    }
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
    let date = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
    if (typeof dateInput === 'string' && dateInput.length === 10 && dateInput.indexOf('-') === 4) {
        const parts = dateInput.split('-');
        date = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    }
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
    let date = new Date(dateStr);
    if (typeof dateStr === 'string' && dateStr.length === 10 && dateStr.indexOf('-') === 4) {
        const parts = dateStr.split('-');
        date = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    }
    const now = new Date();
    
    if (calendarType === 'hijri') {
        const hDate = getManualHijriDate(date);
        const hNow = getManualHijriDate(now);
        return hDate.monthIdx === hNow.monthIdx && hDate.year === hNow.year;
    }
    
    return date.getMonth() === now.getMonth() && date.getFullYear() === now.getFullYear();
};

export const hijriToGregorian = (d: number, mIdx: number, y: number): Date => {
    // Rough estimate using tabular
    const m = mIdx + 1;
    const jd = Math.floor((11 * y + 3) / 30) + 354 * y + 30 * m - Math.floor((m - 1) / 2) + d + 1948440 - 385 - 28; // subtracted 28 days for rough umalqura align
    
    let b = jd;
    if (jd > 2299160) {
        let a = Math.floor((jd - 1867216.25) / 36524.25);
        b = jd + 1 + a - Math.floor(a / 4);
    }
    
    let c = b + 1524;
    let de = Math.floor((c - 122.1) / 365.25);
    let e = Math.floor(365.25 * de);
    let g = Math.floor((c - e) / 30.6001);
    
    let day = c - e - Math.floor(30.6001 * g);
    let month = (g < 14) ? g - 2 : g - 14;
    let year = (month > 1) ? de - 4716 : de - 4715;
    
    let guess = new Date(year, month, day);
    
    // Binary search to find exact match or closest
    for (let i = 0; i < 60; i++) {
        let h = getHijriDate(guess);
        if (h.year === y && h.monthIdx === mIdx && h.day === d) {
            return guess;
        }
        
        let diff = (y - h.year) * 354 + (mIdx - h.monthIdx) * 29.5 + (d - h.day);
        if (Math.abs(diff) < 1 && (h.year !== y || h.monthIdx !== mIdx || h.day !== d)) {
            diff = diff > 0 ? 1 : -1; // force move
        }
        if (diff === 0) break;
        guess = new Date(guess.getTime() + Math.round(diff) * 86400000);
    }
    return guess;
};
