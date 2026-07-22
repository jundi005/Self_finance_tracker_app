import { isSameMonth, getHijriDate } from './lib/dateUtils';
const now = new Date();
console.log("Now Hijri:", getHijriDate(now));

const testDate = "2026-07-16"; // 1 Safar 1448
console.log("Test Date Hijri:", getHijriDate(new Date(2026, 6, 16)));
console.log("isSameMonth(testDate):", isSameMonth(testDate, 'hijri'));
