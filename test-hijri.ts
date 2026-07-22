const DAYS_ID = ['Ahad', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

const getJD = (date: Date): number => {
    let y = date.getFullYear();
    let m = date.getMonth() + 1;
    let d = date.getDate();
    if (m <= 2) { y -= 1; m += 12; }
    let a = Math.floor(y / 100);
    let b = 2 - a + Math.floor(a / 4);
    return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + d + b - 1524.5;
};

const getManualHijriDate = (date: Date) => {
    const jd = getJD(date);
    const l = Math.floor(jd - 1948440 + 10632); 
    const n = Math.floor((l - 1) / 10631);
    const j = l - 10631 * n;
    
    let y = Math.floor((j - 1) / 354.36667);
    let r = j - Math.floor(y * 354.36667 + 0.5);
    let m = Math.floor((r - 1) / 29.5);
    let d = r - Math.floor(m * 29.5 + 0.5);
    
    let hYear = 30 * n + y + 1;
    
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

console.log(getManualHijriDate(new Date('2026-07-18')));
