with open('pages/FinanceTracker.tsx', 'r') as f:
    content = f.read()

content = content.replace(
"""                    const spentSoFar = records
                        .filter(r => r.type === 'expense' && r.category === category && isSameMonth(r.date, pref as "gregorian" | "hijri"))""",
"""                    const spentSoFar = records
                        .filter(r => r.type === 'expense' && r.category === category && isSameMonth(r.date, pref as "gregorian" | "hijri") && !r.notes?.includes('#unbudgeted'))"""
)

with open('pages/FinanceTracker.tsx', 'w') as f:
    f.write(content)
