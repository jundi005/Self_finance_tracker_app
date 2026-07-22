const getJD = (date: Date): number => {
    let y = date.getFullYear();
    let m = date.getMonth() + 1;
    let d = date.getDate();
    if (m <= 2) { y -= 1; m += 12; }
    let a = Math.floor(y / 100);
    let b = 2 - a + Math.floor(a / 4);
    return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + d + b - 1524.5;
};

const date = new Date(2026, 6, 15); // July 15, 2026
const jd = getJD(date);
console.log("JD:", jd);
const l = Math.floor(jd - 1948440 + 10632); 
console.log("l:", l);
