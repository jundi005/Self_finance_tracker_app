with open('pages/DebtTracker.tsx', 'r') as f:
    content = f.read()

old_html = """                                </div>
                                <div className="flex justify-end pt-2">
                                    <button type="submit" className="bg-primary hover:bg-primary-dark text-white px-6 py-2.5 rounded-xl font-bold transition-all shadow-lg shadow-primary/20">
                                        Simpan
                                    </button>"""

new_html = """                                </div>
                                <div className="flex items-center gap-2 pt-2">
                                    <input 
                                        type="checkbox" 
                                        checked={addToFinance} 
                                        onChange={e => setAddToFinance(e.target.checked)} 
                                        className="rounded border-slate-700 bg-dark-accent text-primary focus:ring-primary"
                                        id="addToFinance"
                                    />
                                    <label htmlFor="addToFinance" className="text-sm text-medium-text cursor-pointer">
                                        Tambahkan transaksi ini di riwayat Finance?
                                    </label>
                                </div>
                                <div className="flex justify-end pt-2">
                                    <button type="submit" className="bg-primary hover:bg-primary-dark text-white px-6 py-2.5 rounded-xl font-bold transition-all shadow-lg shadow-primary/20">
                                        Simpan
                                    </button>"""

content = content.replace(old_html, new_html)

with open('pages/DebtTracker.tsx', 'w') as f:
    f.write(content)

print("done")
