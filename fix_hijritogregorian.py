import re

with open('lib/dateUtils.ts', 'r') as f:
    content = f.read()

old_func = """export const hijriToGregorian = (d: number, mIdx: number, y: number): Date => {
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
};"""

new_func = """export const hijriToGregorian = (d: number, mIdx: number, y: number): Date => {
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
};"""

if old_func in content:
    content = content.replace(old_func, new_func)
    with open('lib/dateUtils.ts', 'w') as f:
        f.write(content)
    print("Replaced hijriToGregorian")
else:
    print("Could not find old function")
