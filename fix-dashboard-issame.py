import re

with open('pages/Dashboard.tsx', 'r') as f:
    content = f.read()

old_func = """    const isSameMonth = (dateString: string, calendarType: 'gregorian' | 'islamic-umalqura') => {
        const date = new Date(dateString);
        const now = new Date();
        if (calendarType === 'islamic-umalqura') {
            const dateHijri = getHijriDate(date);
            const nowHijri = getHijriDate(now);
            return dateHijri.monthIdx === nowHijri.monthIdx && dateHijri.year === nowHijri.year;
        }
        return date.getMonth() === now.getMonth() && date.getFullYear() === now.getFullYear();
    };"""

new_func = """    const isSameMonth = (dateString: string, calendarType: 'gregorian' | 'islamic-umalqura') => {
        let date = new Date(dateString);
        if (typeof dateString === 'string' && dateString.length === 10 && dateString.indexOf('-') === 4) {
            const parts = dateString.split('-');
            date = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
        }
        const now = new Date();
        if (calendarType === 'islamic-umalqura') {
            const dateHijri = getHijriDate(date);
            const nowHijri = getHijriDate(now);
            return dateHijri.monthIdx === nowHijri.monthIdx && dateHijri.year === nowHijri.year;
        }
        return date.getMonth() === now.getMonth() && date.getFullYear() === now.getFullYear();
    };"""

if old_func in content:
    content = content.replace(old_func, new_func)
    with open('pages/Dashboard.tsx', 'w') as f:
        f.write(content)
    print("Fixed Dashboard isSameMonth")
else:
    print("Could not find old function in Dashboard")
