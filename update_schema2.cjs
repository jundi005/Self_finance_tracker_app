const fs = require('fs');
let code = fs.readFileSync('pages/CreateUser.tsx', 'utf-8');

// Update handleToggleApproval
code = code.replace(
  /const handleToggleApproval = async \(id: string, currentStatus: boolean\) => \{[\s\S]*?\};\n/,
  `const handleActivatePremium = async (id: string, currentStatus: string) => {
      try {
          const newStatus = currentStatus === 'premium' ? 'trial' : 'premium';
          const updateData: any = { status: newStatus };
          
          if (newStatus === 'premium') {
              // Set premium end date to 30 days from now
              const d = new Date();
              d.setDate(d.getDate() + 30);
              updateData.premium_ends_at = d.toISOString();
          } else {
              updateData.premium_ends_at = null;
          }
          
          const { error } = await supabase.from('profiles').update(updateData).eq('id', id);
          if (error) throw error;
          
          setProfiles(profiles.map(p => {
              if (p.id === id) {
                  return { ...p, status: newStatus, premium_ends_at: updateData.premium_ends_at };
              }
              return p;
          }));
      } catch (e: any) {
          alert('Gagal mengubah status: ' + e.message);
      }
  };\n`
);

// Update table button
code = code.replace(
  /onClick=\{\(\) => handleToggleApproval\(profile\.id, profile\.is_approved\)\}/,
  `onClick={() => handleActivatePremium(profile.id, profile.status)}`
);

code = code.replace(
  /profile\.is_approved \? 'bg-red-500\/20 text-red-400 hover:bg-red-500\/30' : 'bg-emerald-500\/20 text-emerald-400 hover:bg-emerald-500\/30'/g,
  `profile.status === 'premium' ? 'bg-red-500/20 text-red-400 hover:bg-red-500/30' : 'bg-emerald-500/20 text-emerald-400 hover:bg-emerald-500/30'`
);

code = code.replace(
  /profile\.is_approved \? 'Cabut Akses' : 'Aktivasi Premium'/g,
  `profile.status === 'premium' ? 'Cabut Premium' : 'Aktivasi Premium'`
);

fs.writeFileSync('pages/CreateUser.tsx', code);
console.log("Updated handleActivatePremium in CreateUser.tsx");
