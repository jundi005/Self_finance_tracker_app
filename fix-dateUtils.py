import re

with open('lib/dateUtils.ts', 'r') as f:
    content = f.read()

old_isSameMonth = """export const isSameMonth = (dateStr: string, calendarType: 'gregorian' | 'hijri' = 'gregorian'): boolean => {
    const date = new Date(dateStr);
    const now = new Date();
    
    if (calendarType === 'hijri') {
        const hDate = getManualHijriDate(date);
        const hNow = getManualHijriDate(now);
        return hDate.monthIdx === hNow.monthIdx && hDate.year === hNow.year;
    }
    
    return date.getMonth() === now.getMonth() && date.getFullYear() === now.getFullYear();
};"""

new_isSameMonth = """export const isSameMonth = (dateStr: string, calendarType: 'gregorian' | 'hijri' = 'gregorian'): boolean => {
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
};"""

if old_isSameMonth in content:
    content = content.replace(old_isSameMonth, new_isSameMonth)
    with open('lib/dateUtils.ts', 'w') as f:
        f.write(content)
    print("Fixed isSameMonth")
else:
    print("Could not find old isSameMonth")
