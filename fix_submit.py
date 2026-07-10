with open('pages/FinanceTracker.tsx', 'r') as f:
    content = f.read()

content = content.replace(
"""                const catData = categories.find(c => c.name === category);
                if (catData && catData.budget > 0) {""",
"""                const catData = categories.find(c => c.name === category);
                if (catData && catData.budget > 0 && !isUnbudgeted) {"""
)

with open('pages/FinanceTracker.tsx', 'w') as f:
    f.write(content)
