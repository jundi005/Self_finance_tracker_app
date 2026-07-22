import { isSameMonth, getHijriDate } from './lib/dateUtils';
console.log("Hijri now:", getHijriDate(new Date()));
console.log("Gregorian now:", new Date());
console.log("isSameMonth today gregorian:", isSameMonth(new Date().toLocaleDateString('en-CA'), 'gregorian'));
console.log("isSameMonth today hijri:", isSameMonth(new Date().toLocaleDateString('en-CA'), 'hijri'));
