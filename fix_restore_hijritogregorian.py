import re

with open('lib/dateUtils.ts', 'r') as f:
    content = f.read()

func = """export const hijriToGregorian = (d: number, mIdx: number, y: number): Date => {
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
"""

with open('lib/dateUtils.ts', 'w') as f:
    f.write(content + "\n" + func)

print("Restored hijriToGregorian")
