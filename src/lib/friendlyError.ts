import axios from 'axios';
import { toast } from 'sonner';

/*
 * Kullanıcıya teknik hata gösterilmez.
 *
 * İnternet kopması, sunucu hatası, hata kodu, adres, dosya dönüştürme kaydı gibi
 * şeyler kullanıcıya hiçbir şey anlatmaz, yalnız korkutur. Bunların yerine sade
 * bir cümle görünür; asıl ayrıntı tarayıcı konsolunda ve sunucu kaydında kalır.
 *
 * Sunucunun bilerek yazdığı Türkçe uyarılar ("Bu kurs ücretli..." gibi) olduğu
 * gibi geçer.
 */

export const GENERIC_ERROR = 'Bir sorun oluştu. Biraz sonra tekrar dene.';
export const OFFLINE_ERROR = 'Bağlantı kurulamadı. İnternetini kontrol edip tekrar dene.';

const NETWORK = /failed to fetch|networkerror|network error|load failed|err_network|err_internet|err_connection|econn|etimedout|enotfound|eai_again|timeout|timed out|zaman aşımı/i;
const TECHNICAL = new RegExp([
    'https?://', '\\bhttp\\b', '\\bstatus\\b', '\\berror\\b', 'err_', '\\ber_[a-z]', 'sigsegv', 'sigkill', 'ffmpeg', 'ffprobe',
    'unexpected token', '\\bjson\\b', 'undefined', '\\bnull\\b', 'cannot ', 'typeerror', 'syntaxerror', 'referenceerror',
    'request failed', 'upload failed', 'unauthorized', 'internal server', '\\bsql\\b', 'stack', 'exit code', 'errno',
    '\\bfailed\\b', '\\binvalid\\b', 'not found', 'denied', 'forbidden', 'exceeded', 'too large', 'paytr hatası', '\\n\\s+at\\s',
].join('|'), 'i');

/** Gösterilecek cümle: teknikse sade karşılığı, değilse kendisi. */
export function friendlyMessage(raw: unknown): string {
    const text = raw instanceof Error ? raw.message : typeof raw === 'string' ? raw : '';
    if (!text.trim()) return GENERIC_ERROR;
    if (NETWORK.test(text)) return OFFLINE_ERROR;
    if (TECHNICAL.test(text) || text.length > 240) return GENERIC_ERROR;
    return text;
}

const offline = () => typeof navigator !== 'undefined' && navigator.onLine === false;

/** Sitenin bütün isteklerine ve hata bildirimlerine bir kez takılır. */
export function installFriendlyErrors() {
    // fetch: bağlantı kopunca İngilizce "Failed to fetch" yerine Türkçe cümle
    const nativeFetch = window.fetch.bind(window);
    window.fetch = async (...args: Parameters<typeof fetch>) => {
        try {
            return await nativeFetch(...args);
        } catch (e: any) {
            if (e?.name === 'AbortError') throw e;
            console.error('İstek gönderilemedi:', e);
            throw new TypeError(OFFLINE_ERROR);
        }
    };

    // axios: bağlantı yoksa ya da sunucu hata verdiyse yanıttaki mesaj sadeleşir
    axios.interceptors.response.use(undefined, (error) => {
        if (axios.isCancel(error)) return Promise.reject(error);
        console.error('İstek başarısız:', error);
        const response = error.response;
        if (!response || offline()) {
            error.message = OFFLINE_ERROR;
        } else if (response.data && typeof response.data === 'object') {
            const msg = response.status >= 500 ? GENERIC_ERROR : friendlyMessage(response.data.message || response.data.error);
            response.data = { ...response.data, error: msg, message: msg };
            error.message = msg;
        } else {
            error.message = response.status >= 500 ? GENERIC_ERROR : friendlyMessage(error.message);
        }
        return Promise.reject(error);
    });

    // Hata bildirimleri: hangi sayfadan gelirse gelsin teknik metin görünmesin
    for (const kind of ['error', 'warning'] as const) {
        const original = toast[kind];
        (toast as any)[kind] = (message: any, options?: any) => original(
            typeof message === 'string' ? friendlyMessage(message) : message,
            options && typeof options.description === 'string'
                ? { ...options, description: friendlyMessage(options.description) }
                : options,
        );
    }
}
