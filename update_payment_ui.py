with open('pages/DebtTracker.tsx', 'r') as f:
    content = f.read()

old_html = """                                                    <form onSubmit={handlePartialPayment} className="flex flex-col sm:flex-row gap-3 items-end bg-slate-800/30 p-4 rounded-xl border border-slate-700/30">
                                                        <div className="flex-1 w-full">
                                                            <label className="block text-sm font-medium text-slate-300 mb-1.5">Jumlah Pembayaran (Rp)</label>
                                                            <input 
                                                                type="number" 
                                                                required
                                                                value={paymentAmount}
                                                                onChange={(e) => setPaymentAmount(Number(e.target.value))}
                                                                className="w-full p-2.5 rounded-xl bg-dark-accent text-light-text border border-slate-700 focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none transition-all"
                                                                placeholder="0"
                                                                max={debt.remaining_amount}
                                                            />
                                                        </div>
                                                        <div className="flex gap-2 w-full sm:w-auto">
                                                            <button 
                                                                type="button"
                                                                onClick={() => {
                                                                    setShowPaymentForm(false);
                                                                }}
                                                                className="flex-1 sm:flex-none px-5 py-2.5 bg-slate-700 text-light-text hover:bg-slate-600 rounded-xl font-medium transition-all"
                                                            >
                                                                Batal
                                                            </button>
                                                            <button 
                                                                type="submit"
                                                                className="flex-1 sm:flex-none px-5 py-2.5 bg-primary hover:bg-primary-dark text-white rounded-xl font-medium transition-all shadow-lg shadow-primary/20"
                                                            >
                                                                Simpan
                                                            </button>
                                                        </div>
                                                    </form>"""

new_html = """                                                    <form onSubmit={handlePartialPayment} className="flex flex-col gap-3 bg-slate-800/30 p-4 rounded-xl border border-slate-700/30">
                                                        <div className="flex-1 w-full">
                                                            <label className="block text-sm font-medium text-slate-300 mb-1.5">Jumlah Pembayaran (Rp)</label>
                                                            <input 
                                                                type="number" 
                                                                required
                                                                value={paymentAmount}
                                                                onChange={(e) => setPaymentAmount(Number(e.target.value))}
                                                                className="w-full p-2.5 rounded-xl bg-dark-accent text-light-text border border-slate-700 focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none transition-all"
                                                                placeholder="0"
                                                                max={debt.remaining_amount}
                                                            />
                                                        </div>
                                                        <div className="flex items-center gap-2">
                                                            <input 
                                                                type="checkbox" 
                                                                checked={paymentAddToFinance} 
                                                                onChange={e => setPaymentAddToFinance(e.target.checked)} 
                                                                className="rounded border-slate-700 bg-dark-accent text-primary focus:ring-primary"
                                                                id={`paymentAddToFinance-${debt.id}`}
                                                            />
                                                            <label htmlFor={`paymentAddToFinance-${debt.id}`} className="text-sm text-medium-text cursor-pointer">
                                                                Tambahkan transaksi ini di riwayat Finance?
                                                            </label>
                                                        </div>
                                                        {paymentAddToFinance && (
                                                            <div className="flex-1 w-full">
                                                                <label className="block text-sm font-medium text-slate-300 mb-1.5">Pilih Rekening</label>
                                                                <select
                                                                    value={paymentWalletAccountId}
                                                                    onChange={e => setPaymentWalletAccountId(e.target.value)}
                                                                    className="w-full p-2.5 rounded-xl bg-dark-accent text-light-text border border-slate-700 focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none transition-all"
                                                                    required
                                                                >
                                                                    <option value="" disabled>Pilih Rekening</option>
                                                                    {accounts.map(acc => <option key={acc.id} value={acc.id}>{acc.name} (Rp {acc.balance.toLocaleString('id-ID')})</option>)}
                                                                </select>
                                                            </div>
                                                        )}
                                                        <div className="flex gap-2 w-full sm:justify-end mt-2">
                                                            <button 
                                                                type="button"
                                                                onClick={() => {
                                                                    setShowPaymentForm(false);
                                                                }}
                                                                className="flex-1 sm:flex-none px-5 py-2.5 bg-slate-700 text-light-text hover:bg-slate-600 rounded-xl font-medium transition-all"
                                                            >
                                                                Batal
                                                            </button>
                                                            <button 
                                                                type="submit"
                                                                className="flex-1 sm:flex-none px-5 py-2.5 bg-primary hover:bg-primary-dark text-white rounded-xl font-medium transition-all shadow-lg shadow-primary/20"
                                                            >
                                                                Simpan
                                                            </button>
                                                        </div>
                                                    </form>"""

content = content.replace(old_html, new_html)

with open('pages/DebtTracker.tsx', 'w') as f:
    f.write(content)

print("done")
