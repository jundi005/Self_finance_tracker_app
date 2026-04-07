export const bufferToBase64url = (buffer: ArrayBuffer): string => {
    const bytes = new Uint8Array(buffer);
    let str = '';
    for (const char of bytes) {
        str += String.fromCharCode(char);
    }
    return btoa(str).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
};

export const base64urlToBuffer = (base64url: string): ArrayBuffer => {
    const padding = '='.repeat((4 - base64url.length % 4) % 4);
    const base64 = (base64url + padding).replace(/\-/g, '+').replace(/_/g, '/');
    const rawData = atob(base64);
    const buffer = new Uint8Array(rawData.length);
    for (let i = 0; i < rawData.length; ++i) {
        buffer[i] = rawData.charCodeAt(i);
    }
    return buffer.buffer;
};

export const isBiometricsAvailable = async () => {
    if (!window.PublicKeyCredential) return false;
    try {
        return await window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
    } catch (e) {
        return false;
    }
};

export const registerBiometrics = async (username: string) => {
    const challenge = new Uint8Array(32);
    window.crypto.getRandomValues(challenge);
    
    const userId = new Uint8Array(16);
    window.crypto.getRandomValues(userId);

    const publicKey: PublicKeyCredentialCreationOptions = {
        challenge,
        rp: {
            name: "Self Finance Tracker",
        },
        user: {
            id: userId,
            name: username,
            displayName: username,
        },
        pubKeyCredParams: [
            { type: "public-key", alg: -7 }, // ES256
            { type: "public-key", alg: -257 } // RS256
        ],
        authenticatorSelection: {
            authenticatorAttachment: "platform",
            userVerification: "required",
        },
        timeout: 60000,
    };

    const credential = await navigator.credentials.create({ publicKey }) as PublicKeyCredential;
    if (credential) {
        return bufferToBase64url(credential.rawId);
    }
    throw new Error("Gagal mendaftarkan biometrik");
};

export const verifyBiometrics = async (credentialIdBase64: string) => {
    const challenge = new Uint8Array(32);
    window.crypto.getRandomValues(challenge);

    const credentialId = base64urlToBuffer(credentialIdBase64);

    const publicKey: PublicKeyCredentialRequestOptions = {
        challenge,
        allowCredentials: [{
            id: credentialId,
            type: "public-key",
        }],
        userVerification: "required",
        timeout: 60000,
    };

    const assertion = await navigator.credentials.get({ publicKey }) as PublicKeyCredential;
    return !!assertion;
};
