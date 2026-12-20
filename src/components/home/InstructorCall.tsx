import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';

/**
 * Ana sayfanın eğitmen çağrısı.
 *
 * Fotoğraf bölümün parçası: geniş ekranda sol yarıyı üstten alta ve sol
 * kenara kadar kaplar, sağ kenarı lila zemine erir; telefonda üstte kenardan
 * kenara bant olur. Çarkın başındaki usta "bildiğin her şey bir kurs olabilir"
 * demek için seçildi (StockSnap, CC0).
 *
 * Geniş ekranda fotoğrafın sol altına, kişinin bacaklarının üstüne
 * "eğitmen olmanın maliyeti" fişi biner (telefonda yazının altında durur): kurs açmak, video yüklemek, yayınlamak ve aylık ücret
 * sıfır, en altta "satıştan payın: yüksek komisyon". Oran yazılmıyor.
 */
const LINES = [
    { k: 'Kurs açma', v: '0 ₺' },
    { k: 'Video yükleme', v: '0 ₺' },
    { k: 'Yayınlama', v: '0 ₺' },
    { k: 'Aylık ücret', v: '0 ₺' },
];

const BG = '#DCD3FF';

export const InstructorCall: React.FC = () => (
    <section className="relative overflow-hidden text-[#111827]" style={{ backgroundColor: BG }}>
        <div aria-hidden className="relative h-[260px] sm:h-[380px] lg:absolute lg:inset-y-0 lg:left-0 lg:right-1/2 lg:h-auto">
            <img
                src="/hero/ogret.webp"
                alt=""
                width={960}
                height={540}
                loading="lazy"
                decoding="async"
                draggable={false}
                className="absolute inset-0 w-full h-full object-cover select-none"
                style={{ objectPosition: '24% 40%' }}
            />
            <div className="absolute inset-0 lg:hidden" style={{ background: `linear-gradient(0deg, ${BG} 0%, transparent 40%)` }} />
            <div className="absolute inset-0 hidden lg:block" style={{ background: `linear-gradient(270deg, ${BG} 0%, transparent 24%)` }} />
        </div>

        <div className="container relative px-4 flex flex-col lg:min-h-[660px] lg:grid lg:grid-cols-2 lg:gap-16">
            {/* Fiş: telefonda yazının altında, geniş ekranda fotoğrafın sol altına biner */}
            <div className="order-2 lg:order-none pb-16 lg:pb-14 lg:self-end flex justify-start">
                <Receipt />
            </div>

            <div className="order-1 lg:order-none pt-4 sm:pt-8 pb-12 lg:py-24 lg:self-center">
                <h2 className="font-jakarta font-extrabold tracking-[-0.035em] leading-[1.1] text-[38px] sm:text-[50px] xl:text-[56px] text-balance">
                    Bildiğini öğret,{' '}
                    <span className="relative inline-block whitespace-nowrap">
                        <span aria-hidden className="absolute left-[-0.04em] right-[-0.06em] bottom-[0.06em] h-[0.34em] bg-white" />
                        <span className="relative">yüksek komisyonla</span>
                    </span>{' '}
                    kazan.
                </h2>

                <p className="mt-6 text-[17px] sm:text-[18px] leading-relaxed text-[#111827]/75 max-w-[34rem]">
                    Kursunu bir kez hazırla, her satışta kazan. Edurce yalnızca satış olduğunda pay alır;
                    satışın büyük kısmı her zaman senin.
                </p>

                <ul className="mt-8 grid sm:grid-cols-2 gap-x-8 gap-y-3 max-w-[36rem] text-[15px] font-semibold">
                    {[
                        'Ödemen her ay seçtiğin gün hesabında',
                        'Satışlar, kesintiler, net kazanç tek ekranda',
                        'Öğrenci soruları ve mesajları tek yerde',
                        'Kendi kuponunla kendi kampanyanı yap',
                    ].map(t => (
                        <li key={t} className="flex items-start gap-3">
                            <span aria-hidden className="mt-[9px] w-2 h-2 rounded-full bg-[#1B7A43] shrink-0" />
                            {t}
                        </li>
                    ))}
                </ul>

                <div className="mt-10 flex flex-wrap items-center gap-x-6 gap-y-4">
                    <Link
                        to="/become-instructor"
                        className="group inline-flex items-center gap-2.5 h-14 px-7 bg-[#1B7A43] text-white text-[16px] font-extrabold shadow-[0_18px_36px_-16px_rgba(17,24,39,0.55)] hover:bg-[#16613A] active:scale-[0.98] transition-[background-color,transform] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#1B7A43]"
                    >
                        Eğitmen ol
                        <ArrowRight className="w-5 h-5 transition-transform group-hover:translate-x-0.5" />
                    </Link>
                    <Link
                        to="/pricing"
                        className="text-[15px] font-bold underline underline-offset-[6px] decoration-2 decoration-[#111827]/30 hover:decoration-[#111827] transition-colors"
                    >
                        Nasıl kazanırım?
                    </Link>
                </div>
            </div>
        </div>
    </section>
);

/** Alt kenarı tırtıklı, kopartılmış fiş. */
const Receipt: React.FC = () => (
    <figure
        className="relative w-full max-w-[320px] sm:max-w-[340px] -rotate-[2.5deg] hover:rotate-0 transition-transform duration-500 motion-reduce:transition-none"
        style={{ transitionTimingFunction: 'cubic-bezier(0.23,1,0.32,1)' }}
    >
        <div
            className="bg-white px-6 pt-6 pb-9 shadow-[0_40px_70px_-30px_rgba(17,24,39,0.55)]"
            style={{
                maskImage: 'linear-gradient(#000 0 0) top/100% calc(100% - 12px) no-repeat, radial-gradient(circle at 10px 0, transparent 9px, #000 9.5px) bottom/20px 12px repeat-x',
                WebkitMaskImage: 'linear-gradient(#000 0 0) top/100% calc(100% - 12px) no-repeat, radial-gradient(circle at 10px 0, transparent 9px, #000 9.5px) bottom/20px 12px repeat-x',
            }}
        >
            <div className="flex items-center justify-between">
                <img src="/logo-ink.png" alt="Edurce" width={320} height={86} loading="lazy" className="h-5 w-auto" />
                <span className="text-[12px] font-bold text-[#4B5563]">Eğitmen</span>
            </div>
            <p className="mt-5 text-[17px] font-extrabold tracking-tight">Eğitmen olmanın maliyeti</p>

            <dl className="mt-3">
                {LINES.map(l => (
                    <div key={l.k} className="flex items-baseline gap-2 py-2 text-[14.5px]">
                        <dt className="text-[#374151]">{l.k}</dt>
                        <span aria-hidden className="flex-1" />
                        <dd className="font-extrabold tabular-nums">{l.v}</dd>
                    </div>
                ))}
            </dl>

            <div className="mt-3 px-4 py-4 bg-[#F5F6F8]">
                <p className="text-[12.5px] font-bold text-[#4B5563]">Satıştan payın</p>
                <p className="mt-2 inline-flex items-center bg-[#1B7A43] px-3.5 py-2 text-[19px] font-extrabold tracking-tight text-white">
                    Yüksek komisyon
                </p>
            </div>
        </div>
    </figure>
);

export default InstructorCall;
