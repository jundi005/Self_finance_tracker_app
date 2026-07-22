import re

with open('pages/Dashboard.tsx', 'r') as f:
    content = f.read()

old_code = """        if (isSameMonth(recordToInsert.date, calendarType)) {
            setStats(prev => {
                const newSpending = financeDialogType === 'expense' && !financeNotes.includes('#unbudgeted') ? prev.budgetVsSpendingData.reduce((s,c)=>s+c.spending,0) + Number(financeAmount) : prev.budgetVsSpendingData.reduce((s,c)=>s+c.spending,0);
                const newBudgetRemaining = prev.budgetVsSpendingData.reduce((s,c)=>s+c.budget,0) - newSpending;
                return { ...prev, budgetRemaining: newBudgetRemaining };
            });
        }"""

new_code = """        if (isSameMonth(recordToInsert.date, calendarType)) {
            setStats(prev => {
                let updatedData = [...prev.budgetVsSpendingData];
                if (financeDialogType === 'expense' && !financeNotes.includes('#unbudgeted')) {
                    const idx = updatedData.findIndex(c => c.name === financeCategory);
                    if (idx >= 0) {
                        updatedData[idx] = { ...updatedData[idx], spending: updatedData[idx].spending + Number(financeAmount) };
                    }
                }
                const newSpending = updatedData.reduce((s,c)=>s+c.spending,0);
                const newBudgetRemaining = updatedData.reduce((s,c)=>s+c.budget,0) - newSpending;
                return { ...prev, budgetRemaining: newBudgetRemaining, budgetVsSpendingData: updatedData };
            });
        }"""

if old_code in content:
    content = content.replace(old_code, new_code)
    with open('pages/Dashboard.tsx', 'w') as f:
        f.write(content)
    print("Fixed budgetVsSpendingData updating in Dashboard")
else:
    print("Could not find old_code")
