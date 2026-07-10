with open('pages/FinanceTracker.tsx', 'r') as f:
    content = f.read()

# First replace
content = content.replace(
"""                        const spent = records
                            .filter(r => r.type === 'expense' && r.category === c.name && isSameMonth(r.date, pref as "gregorian" | "hijri"))
                            .reduce((sum, r) => sum + r.amount, 0);""",
"""                        const spent = records
                            .filter(r => r.type === 'expense' && r.category === c.name && isSameMonth(r.date, pref as "gregorian" | "hijri") && !r.notes?.includes('#unbudgeted'))
                            .reduce((sum, r) => sum + r.amount, 0);"""
)

with open('pages/FinanceTracker.tsx', 'w') as f:
    f.write(content)
