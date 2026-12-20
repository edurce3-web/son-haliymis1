import React, { useEffect, useRef, useState } from 'react';

/**
 * Ekrana yaklaşınca çizilen bölüm.
 *
 * Sayfanın altındaki bölümler (ve içlerindeki görseller, kendiliğinden kayan
 * vitrinler) ilk açılışta hiç çizilmiyor; kullanıcı kaydırıp bölüme
 * ~700 piksel yaklaşınca yerine geçiyor. Yer tutucu yaklaşık yükseklikte,
 * sayfa kaydırma çubuğu zıplamasın.
 *
 * Bir kez göründükten sonra kalıcı: yukarı kaydırınca sökülmüyor.
 * Tarayıcı IntersectionObserver bilmiyorsa hemen çizer.
 */
export const Deferred: React.FC<{
    /** Yer tutucunun yüksekliği (piksel) */
    height: number;
    children: React.ReactNode;
    className?: string;
}> = ({ height, children, className }) => {
    const ref = useRef<HTMLDivElement>(null);
    const [show, setShow] = useState(() => typeof window === 'undefined' || !('IntersectionObserver' in window));

    useEffect(() => {
        if (show) return;
        const el = ref.current;
        if (!el) return;
        const io = new IntersectionObserver(entries => {
            if (entries.some(e => e.isIntersecting)) {
                setShow(true);
                io.disconnect();
            }
        }, { rootMargin: '700px 0px' });
        io.observe(el);
        return () => io.disconnect();
    }, [show]);

    if (show) return <>{children}</>;
    return <div ref={ref} aria-hidden className={className} style={{ minHeight: height }} />;
};

export default Deferred;
