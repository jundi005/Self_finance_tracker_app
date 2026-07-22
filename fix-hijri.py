import re

with open('lib/dateUtils.ts', 'r') as f:
    content = f.read()

# Replace the manual hijri implementation
old_impl_start = "const getJD = (date: Date): number => {"
old_impl_end = "export const getHijriDate = (date: Date) => {\n    return getManualHijriDate(date);\n};"

if old_impl_start in content and old_impl_end in content:
    start_idx = content.find(old_impl_start)
    end_idx = content.find(old_impl_end) + len(old_impl_end)
    
    new_impl = """const getManualHijriDate = (date: Date) => {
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
};"""
    
    content = content[:start_idx] + new_impl + content[end_idx:]
    with open('lib/dateUtils.ts', 'w') as f:
        f.write(content)
    print("Fixed getHijriDate!")
else:
    print("Could not find implementation block.")
