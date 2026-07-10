with open('pages/DebtTracker.tsx', 'r') as f:
    content = f.read()

old_func = """    const handleMarkPaid = async (id: string) => {
        const { error } = await supabase.from('debts').update({ status: 'paid', remaining_amount: 0 }).eq('id', id);
        if (!error) {
            setDebts(debts.map(d => d.id === id ? { ...d, status: 'paid', remaining_amount: 0 } : d));
        }
    };"""

content = content.replace(old_func, "")

with open('pages/DebtTracker.tsx', 'w') as f:
    f.write(content)
