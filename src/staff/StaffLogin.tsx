import React, { useEffect, useRef, useState } from 'react';
// @ts-ignore — paketin tip tanımları yok, yalnızca toCanvas kullanılıyor
import QRCode from 'qrcode';
import { cn } from '@/lib/utils';
import { staffApi, staffToken, StaffApiError } from './staffApi';
import type { StaffUser } from './panel';
import { Button, Field, inputClass } from './ui';

/**
 * Panel girişi — iki adım.
 *
 * 1. E-posta + parola sunucuya gider ve orada doğrulanır. Sunucu, kodun mu
 *    yoksa ilk kurulumun mu gerektiğini söyler.
 * 2. Kurulum gerekiyorsa QR kodu, gerekmiyorsa doğrudan kod alanı çıkar.
 */
type Screen = 'credentials' | 'code' | 'setup';

const StaffLogin: React.FC<{ onAuthenticated: (staff: StaffUser) => void }> = ({ onAuthenticated }) => {
    const [screen, setScreen] = useState<Screen>('credentials');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [code, setCode] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [notice, setNotice] = useState<string | null>(null);
    const [setup, setSetup] = useState<{ secret: string; otpauthUrl: string } | null>(null);

    const qrRef = useRef<HTMLCanvasElement>(null);
    const codeRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        if (screen !== 'setup' || !setup || !qrRef.current) return;
        QRCode.toCanvas(qrRef.current, setup.otpauthUrl, { width: 200, margin: 1 })
            .catch(() => { /* çizilemezse elle girilecek anahtar zaten altta */ });
    }, [screen, setup]);

    useEffect(() => { if (screen !== 'credentials') codeRef.current?.focus(); }, [screen]);

    const readError = (err: unknown) => err instanceof StaffApiError ? err.message : 'Sunucuya ulaşılamadı';

    /** 1. adım — parolayı doğrulat, sonraki ekranı sunucu belirlesin. */
    const submitCredentials = async (e: React.FormEvent) => {
        e.preventDefault();
        setBusy(true); setError(null); setNotice(null);
        try {
            const data = await staffApi.beginLogin(email, password);
            if (data.needsTotpSetup) {
                setSetup({ secret: data.secret, otpauthUrl: data.otpauthUrl });
                setScreen('setup');
            } else {
                setScreen('code');
            }
            setCode('');
        } catch (err) { setError(readError(err)); } finally { setBusy(false); }
    };

    const back = () => { setScreen('credentials'); setCode(''); setSetup(null); setError(null); setNotice(null); };

    const submitCode = async (e: React.FormEvent) => {
        e.preventDefault();
        setBusy(true); setError(null);
        try {
            if (screen === 'setup') {
                await staffApi.confirmTotp(email, password, code);
                setSetup(null); setCode(''); setScreen('code');
                setNotice('Kurulum tamam. Şimdi uygulamadaki yeni kodu yaz.');
                return;
            }
            const data = await staffApi.login(email, password, code);
            staffToken.set(data.token);
            onAuthenticated(data.staff);
        } catch (err) { setError(readError(err)); setCode(''); } finally { setBusy(false); }
    };

    const title = screen === 'credentials' ? 'Moderasyon paneli' : screen === 'setup' ? 'Telefonunu bağla' : 'Doğrulama kodu';

    return (
        <div className="min-h-screen bg-[#B2F0C8] font-jakarta text-[#0A2A1A] flex items-center justify-center px-4 py-10">
            <div className="w-full max-w-[440px] bg-white px-7 sm:px-10 py-10">
                <img src="/logo-wordmark.png" alt="Edurce" className="h-8 w-auto" />
                <h1 className="mt-7 text-[32px] leading-[1.1] font-extrabold tracking-[-0.03em]">{title}</h1>

                {screen === 'credentials' && (
                    <form onSubmit={submitCredentials} className="mt-3 space-y-4">
                        <p className="text-[15px] text-[#4B5563]">Edurce hesabının e-postası ve parolasıyla gir.</p>
                        <Field label="E-posta"><input type="email" value={email} onChange={e => setEmail(e.target.value)} autoComplete="username" required autoFocus className={inputClass} /></Field>
                        <Field label="Parola"><input type="password" value={password} onChange={e => setPassword(e.target.value)} autoComplete="current-password" required className={inputClass} /></Field>
                        <Message error={error} notice={notice} />
                        <Button type="submit" variant="primary" disabled={busy} className="w-full h-12 text-[15.5px]">{busy ? 'Bakılıyor' : 'Devam et'}</Button>
                    </form>
                )}

                {screen === 'setup' && setup && (
                    <form onSubmit={submitCode} className="mt-3 space-y-5">
                        <ol className="space-y-1.5 text-[15px] text-[#374151] list-decimal pl-5">
                            <li>Telefonuna <b>Google Authenticator</b> uygulamasını indir.</li>
                            <li>Uygulamada artıya bas, "QR kodunu tara"yı seç.</li>
                            <li>Aşağıdaki kareyi okut.</li>
                        </ol>
                        <div className="bg-[#F1F3F5] p-5 text-center">
                            <canvas ref={qrRef} className="inline-block bg-white" />
                            <p className="mt-3 text-[14px] text-[#4B5563]">Kare okunmazsa uygulamada "Kurulum anahtarını gir" de. Hesap adı <b>Edurce</b>, tür <b>zamana dayalı</b>, anahtar:</p>
                            <code className="mt-2 block text-[14px] font-mono tracking-[0.08em] break-all select-all">{setup.secret}</code>
                        </div>
                        <CodeInput inputRef={codeRef} value={code} onChange={setCode} />
                        <Message error={error} notice={notice} />
                        <Button type="submit" variant="primary" disabled={busy || code.length !== 6} className="w-full h-12 text-[15.5px]">{busy ? 'Bakılıyor' : 'Kurulumu bitir'}</Button>
                        <Back onClick={back} />
                    </form>
                )}

                {screen === 'code' && (
                    <form onSubmit={submitCode} className="mt-3 space-y-5">
                        <p className="text-[15px] text-[#4B5563]">Google Authenticator uygulamasındaki 6 haneli kodu yaz.</p>
                        <CodeInput inputRef={codeRef} value={code} onChange={setCode} />
                        <Message error={error} notice={notice} />
                        <Button type="submit" variant="primary" disabled={busy || code.length !== 6} className="w-full h-12 text-[15.5px]">{busy ? 'Bakılıyor' : 'Giriş yap'}</Button>
                        <Back onClick={back} />
                    </form>
                )}

                <p className="mt-8 text-[13.5px] text-[#5B6570]">Bu sayfadaki bütün giriş denemeleri kaydedilir.</p>
            </div>
        </div>
    );
};

const Message: React.FC<{ error: string | null; notice: string | null }> = ({ error, notice }) => (
    <div aria-live="polite">
        {notice && <p className="bg-[#E1F8EA] px-4 py-3 text-[14.5px] font-semibold text-[#0E4A2A]">{notice}</p>}
        {error && <p className="bg-[#FFE9E4] px-4 py-3 text-[14.5px] font-semibold text-[#84190B]">{error}</p>}
    </div>
);

const CodeInput: React.FC<{ inputRef: React.RefObject<HTMLInputElement>; value: string; onChange: (v: string) => void }> = ({ inputRef, value, onChange }) => (
    <input
        ref={inputRef} inputMode="numeric" autoComplete="one-time-code" aria-label="6 haneli kod"
        value={value} onChange={e => onChange(e.target.value.replace(/\D/g, '').slice(0, 6))}
        placeholder="000000" maxLength={6} required
        className={cn(inputClass, 'h-16 text-center text-[28px] font-extrabold tracking-[0.4em] indent-[0.4em] tabular-nums')}
    />
);

const Back: React.FC<{ onClick: () => void }> = ({ onClick }) => (
    <button type="button" onClick={onClick} className="w-full text-[14.5px] font-bold text-[#4B5563] hover:text-[#0A2A1A] hover:underline underline-offset-4">Geri</button>
);

export default StaffLogin;
