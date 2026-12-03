import { API_BASE_URL } from '@/lib/api';

/*
 * Videoyu küçük parçalarla yükler. İnternet koparsa bekleyip kaldığı yerden
 * devam eder; sayfa yenilenip aynı dosya seçilirse de baştan başlamaz.
 */

const MAX_TRIES = 10;
const CONNECTION_LOST = 'İnternet bağlantısı koptu. Aynı dosyayı tekrar seçersen kaldığı yerden devam eder.';

type Reply = { status: number; data: any };

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

/** İnternet yoksa gelmesini bekler (en çok 2 dakika). */
const waitOnline = () => navigator.onLine ? Promise.resolve() : new Promise<void>(resolve => {
  const done = () => { window.removeEventListener('online', done); resolve(); };
  window.addEventListener('online', done);
  setTimeout(done, 120000);
});

const send = (
  method: string, url: string, body: Blob | string | null,
  onSent?: (bytes: number) => void,
): Promise<Reply> => new Promise((resolve, reject) => {
  const xhr = new XMLHttpRequest();
  xhr.open(method, url);
  xhr.timeout = 10 * 60 * 1000;
  xhr.setRequestHeader('Authorization', `Bearer ${localStorage.getItem('token') || ''}`);
  xhr.setRequestHeader('Content-Type', typeof body === 'string' ? 'application/json' : 'application/octet-stream');
  if (onSent) xhr.upload.onprogress = e => onSent(e.loaded);
  xhr.onload = () => {
    let data: any = null;
    try { data = JSON.parse(xhr.responseText); } catch { /* sunucu JSON dönmedi */ }
    resolve({ status: xhr.status, data });
  };
  xhr.onerror = () => reject(new Error('network'));
  xhr.ontimeout = () => reject(new Error('network'));
  xhr.send(body);
});

/** Bağlantı hatasında ve geçici sunucu hatasında artan aralıklarla tekrar dener. */
async function sendWithRetry(...args: Parameters<typeof send>): Promise<Reply> {
  for (let i = 1; ; i++) {
    try {
      const reply = await send(...args);
      const temporary = [502, 503, 504].includes(reply.status);
      const busy = reply.status === 409 && reply.data?.code === 'BUSY';
      if (!temporary && !busy) return reply;
      if (i >= MAX_TRIES) throw new Error(reply.data?.error || 'Sunucu yanıt vermedi');
    } catch (e: any) {
      if (e.message !== 'network') throw e;
      if (i >= MAX_TRIES) throw new Error(CONNECTION_LOST);
    }
    await sleep(Math.min(1000 * 2 ** (i - 1), 15000));
    await waitOnline();
  }
}

const failure = ({ status, data }: Reply) => new Error(
  status === 401 ? 'Oturumun kapanmış. Giriş yapıp aynı dosyayı tekrar seç.'
    : data?.error || 'Yükleme tamamlanamadı');

/**
 * Sonucu döner. Sunucu parçalı yüklemeyi henüz bilmiyorsa null döner; çağıran
 * eski yöntemi kullanır.
 */
export async function uploadVideoInParts(opts: {
  file: File; lessonId: string; courseSlug: string; onProgress: (ratio: number) => void;
}): Promise<any | null> {
  const { file, lessonId, courseSlug, onProgress } = opts;
  const base = `${API_BASE_URL}/upload/video`;

  for (let restarts = 0; ; restarts++) {
    const start = await sendWithRetry('POST', `${base}/start`, JSON.stringify({
      lessonId, courseSlug, fileName: file.name, size: file.size, lastModified: file.lastModified,
    }));
    if (start.status === 404 && !start.data?.code) return null;
    if (start.status !== 200) throw failure(start);

    const { uploadId, partSize } = start.data;
    let at: number = start.data.received;
    let lost = false;
    let stalls = 0;

    while (!lost) {
      onProgress(at / file.size);

      if (at >= file.size) {
        const end = await sendWithRetry('POST', `${base}/${uploadId}/finish`, '{}');
        if (end.status === 200) return end.data;
        if (end.data?.code === 'UPLOAD_NOT_FOUND') { lost = true; continue; }
        if (end.data?.code !== 'OFFSET' || ++stalls > MAX_TRIES) throw failure(end);
        at = end.data.received;
        continue;
      }

      let reply: Reply | null = null;
      try {
        const from = at;
        reply = await send('PUT', `${base}/${uploadId}/part?offset=${from}`, file.slice(from, from + partSize),
          sent => onProgress(Math.min(1, (from + sent) / file.size)));
      } catch { /* bağlantı koptu: aşağıda nereye kadar gittiği sorulur */ }

      if (reply?.status === 200) {
        at = reply.data.received;
        stalls = 0;
        continue;
      }
      if (reply?.data?.code === 'UPLOAD_NOT_FOUND') { lost = true; continue; }
      if (reply && reply.status >= 400 && reply.status < 500 && reply.status !== 409) throw failure(reply);

      if (++stalls > MAX_TRIES) throw reply ? failure(reply) : new Error(CONNECTION_LOST);
      await sleep(Math.min(1000 * 2 ** (stalls - 1), 15000));
      await waitOnline();

      // Kopan parçanın ne kadarının ulaştığını sor, oradan devam et
      const where = await sendWithRetry('POST', `${base}/start`, JSON.stringify({
        lessonId, courseSlug, fileName: file.name, size: file.size, lastModified: file.lastModified,
      }));
      if (where.status !== 200) throw failure(where);
      at = where.data.received;
    }

    if (restarts >= 2) throw new Error('Yükleme tamamlanamadı, tekrar dene.');
  }
}
