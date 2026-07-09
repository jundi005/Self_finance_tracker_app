const fs = require('fs');
let code = fs.readFileSync('App.tsx', 'utf-8');

code = code.replace(
  /const checkApproval = async \(userId: string, email: string\) => \{[\s\S]*?\};\n/,
  `const checkApproval = async (userId: string, email: string) => {
        if (email === 'assuddy005@gmail.com') {
            setAccountStatus('premium');
            return;
        }
        try {
            const { data, error } = await supabase.from('profiles').select('status, trial_ends_at, premium_ends_at').eq('id', userId).single();
            if (error) {
                console.error("Error checking approval:", error);
                setAccountStatus('expired');
            } else {
                if (data?.status === 'premium') {
                    if (data?.premium_ends_at) {
                        const ends = new Date(data.premium_ends_at);
                        const now = new Date();
                        if (now > ends) {
                            setAccountStatus('expired');
                        } else {
                            setAccountStatus('premium');
                        }
                    } else {
                        setAccountStatus('premium');
                    }
                } else if (data?.status === 'trial') {
                    if (data?.trial_ends_at) {
                        const ends = new Date(data.trial_ends_at);
                        const now = new Date();
                        if (now > ends) {
                            setAccountStatus('expired');
                        } else {
                            setAccountStatus('trial');
                        }
                    } else {
                        setAccountStatus('expired');
                    }
                } else {
                    setAccountStatus('expired');
                }
            }
        } catch (e) {
            setAccountStatus('expired');
        }
    };\n`
);

fs.writeFileSync('App.tsx', code);
console.log("Updated App.tsx checkApproval logic");
