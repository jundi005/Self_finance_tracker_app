with open('pages/FinanceTracker.tsx', 'r') as f:
    content = f.read()

replacement = """                    {categories.length === 0 && <p className="text-medium-text text-center text-sm">Belum ada kategori budget.</p>}
                    
                    {(() => {
                        const pref = localStorage.getItem('budget_calendar_type') as any || 'gregorian';
                        const unbudgetedSpent = records
                            .filter(r => r.type === 'expense' && r.notes?.includes('#unbudgeted') && isSameMonth(r.date, pref as "gregorian" | "hijri"))
                            .reduce((sum, r) => sum + r.amount, 0);
                            
                        if (unbudgetedSpent > 0) {
                            return (
                                <div className="mt-6 pt-4 border-t border-slate-700/50">
                                    <div className="flex justify-between text-sm mb-1">
                                        <span className="text-light-text font-medium flex items-center gap-2">
                                            <svg className="w-4 h-4 text-orange-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"></path></svg>
                                            Tak Terduga (Unbudgeted)
                                        </span>
                                        <span className="text-orange-400 font-bold">
                                            {formatCurrency(unbudgetedSpent)}
                                        </span>
                                    </div>
                                    <p className="text-xs text-medium-text mt-1">Pengeluaran di luar budget yang direncanakan</p>
                                </div>
                            );
                        }
                        return null;
                    })()}"""

content = content.replace(
    "{categories.length === 0 && <p className=\"text-medium-text text-center text-sm\">Belum ada kategori budget.</p>}",
    replacement
)

with open('pages/FinanceTracker.tsx', 'w') as f:
    f.write(content)
