import re

with open('pages/Dashboard.tsx', 'r') as f:
    content = f.read()

old_1 = "const spending = thisMonthFinanceRecords.filter(r => r.type === 'expense').reduce((sum, r) => sum + r.amount, 0);"
new_1 = "const spending = thisMonthFinanceRecords.filter(r => r.type === 'expense' && !r.notes?.includes('#unbudgeted')).reduce((sum, r) => sum + r.amount, 0);"

old_2 = "const spent = thisMonthFinanceRecords.filter(r => r.type === 'expense' && r.category === cat.name).reduce((s, r) => s + r.amount, 0);"
new_2 = "const spent = thisMonthFinanceRecords.filter(r => r.type === 'expense' && r.category === cat.name && !r.notes?.includes('#unbudgeted')).reduce((s, r) => s + r.amount, 0);"

old_3 = "spending: thisMonthFinanceRecords.filter(r => r.type === 'expense' && r.category === cat.name).reduce((s, r) => s + r.amount, 0),"
new_3 = "spending: thisMonthFinanceRecords.filter(r => r.type === 'expense' && r.category === cat.name && !r.notes?.includes('#unbudgeted')).reduce((s, r) => s + r.amount, 0),"

if old_1 in content: content = content.replace(old_1, new_1)
if old_2 in content: content = content.replace(old_2, new_2)
if old_3 in content: content = content.replace(old_3, new_3)

with open('pages/Dashboard.tsx', 'w') as f:
    f.write(content)
print("Dashboard budget calculation fixed")
