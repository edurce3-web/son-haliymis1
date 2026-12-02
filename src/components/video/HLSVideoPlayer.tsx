import React, { useRef, useState, useEffect, useCallback } from 'react';
import Hls from 'hls.js';
import {
    Play,
    Pause,
    Volume2,
    VolumeX,
    Maximize,
    Minimize,
    Settings,
    SkipForward,
    SkipBack,
    PictureInPicture2,
    Loader2
} from 'lucide-react';

interface QualityLevel {
    index: number;
    height: number;
    width: number;
    bitrate: number;
    label: string;
}

interface HLSVideoPlayerProps {
    src: string;
    videoType?: 'hls' | 'mp4' | 'hls-proxy' | null;
    poster?: string;
    onEnded?: () => void;
    onTimeUpdate?: (currentTime: number, duration: number) => void;
    autoPlay?: boolean;
    title?: string;
    /** Bağlantının süresi dolduysa yeni adres istemek için */
    onRefresh?: () => Promise<unknown>;
}

/*
 * Veri tüketimi ayarları.
 *
 * Öğrenci videonun ortasında çıkabilir; bu yüzden video parça parça ve yalnız
 * izlendikçe iner. Oynat'a basılmadan hiç parça inmez. İlk yarım dakikada az,
 * izlemeye devam ederse biraz daha fazla ön yükleme yapılır.
 */
const BUFFER_START = 12;      // saniye
const BUFFER_STEADY = 24;
const STEADY_AFTER = 30;      // bu kadar izleyince BUFFER_STEADY'ye geçilir
/** Otomatik modda çıkılacak en yüksek kalite; üstünü öğrenci elle seçer. */
const AUTO_MAX_HEIGHT = 720;
const START_HEIGHT = 480;
const MAX_NETWORK_RETRY = 4;

/** Dik çekilmiş videoda kaliteyi kısa kenar belirler. */
const qualityOf = (level: { width: number; height: number }) =>
    Math.min(level.height, level.width || level.height);

/** Ekrandaki boyuta yeten en düşük kalite (en çok AUTO_MAX_HEIGHT). */
const autoCap = (levels: { width: number; height: number }[], box: { width: number; height: number }) => {
    const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
    const w = box.width * ratio;
    const h = box.height * ratio;
    let cap = 0;
    for (let i = 0; i < levels.length; i++) {
        if (i > 0 && qualityOf(levels[i]) > AUTO_MAX_HEIGHT) break;
        cap = i;
        if (levels[i].width >= w || levels[i].height >= h) break;
    }
    return cap;
};

const HLSVideoPlayer: React.FC<HLSVideoPlayerProps> = ({
    src,
    videoType = 'hls',
    poster,
    onEnded,
    onTimeUpdate,
    autoPlay = false,
    title,
    onRefresh
}) => {
    const videoRef = useRef<HTMLVideoElement>(null);
    const containerRef = useRef<HTMLDivElement>(null);
    const hlsRef = useRef<Hls | null>(null);
    const progressRef = useRef<HTMLDivElement>(null);
    const controlsTimeoutRef = useRef<any>(null);

    // Player state
    const [isPlaying, setIsPlaying] = useState(false);
    const [currentTime, setCurrentTime] = useState(0);
    const [duration, setDuration] = useState(0);
    const [buffered, setBuffered] = useState(0);
    const [volume, setVolume] = useState(1);
    const [isMuted, setIsMuted] = useState(false);
    const [isFullscreen, setIsFullscreen] = useState(false);
    const [showControls, setShowControls] = useState(true);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [reloadKey, setReloadKey] = useState(0);
    const resumeAtRef = useRef(0);
    const onRefreshRef = useRef(onRefresh);
    onRefreshRef.current = onRefresh;

    // Adresin sonundaki imza yenilenebilir; video aynıysa baştan yüklenmesin.
    const srcPath = src.split('?')[0];
    const srcRef = useRef(src);
    srcRef.current = src;

    const retry = async () => {
        await onRefreshRef.current?.().catch(() => { });
        // Yeni adresin bileşene ulaşması için bir an bekle
        window.setTimeout(() => {
            setError(null);
            setReloadKey(k => k + 1);
        }, 50);
    };

    // Quality & Settings
    const [qualityLevels, setQualityLevels] = useState<QualityLevel[]>([]);
    const [currentQuality, setCurrentQuality] = useState<number>(-1); // -1 = auto
    const [showSettings, setShowSettings] = useState(false);
    const [settingsTab, setSettingsTab] = useState<'main' | 'quality' | 'speed'>('main');
    const [playbackSpeed, setPlaybackSpeed] = useState(1);

    // HLS Setup
    useEffect(() => {
        const video = videoRef.current;
        const src = srcRef.current;
        if (!video || !src) return;

        let cleanup = () => { };
        let retryTimer = 0;
        let mediaRetries = 0;

        const destroyHls = () => {
            window.clearTimeout(retryTimer);
            cleanup();
            cleanup = () => { };
            if (hlsRef.current) {
                hlsRef.current.destroy();
                hlsRef.current = null;
            }
        };

        destroyHls();
        setError(null);
        setIsLoading(true);
        setQualityLevels([]);
        setCurrentQuality(-1);

        if (videoType === 'hls' || videoType === 'hls-proxy') {
            if (Hls.isSupported()) {
                const hls = new Hls({
                    enableWorker: true,
                    lowLatencyMode: false,
                    autoStartLoad: false,          // oynat'a basılmadan parça inmez
                    maxBufferLength: BUFFER_START,
                    maxMaxBufferLength: BUFFER_START,
                    maxBufferSize: 0,              // süre sınırı geçerli olsun
                    backBufferLength: 90,          // geri sarınca yeniden inmesin
                    testBandwidth: false,
                    startFragPrefetch: false,
                });

                let started = false;
                let networkRetries = 0;
                let watched = 0;
                let lastTime = -1;

                const applyCap = () => {
                    if (!hls.levels?.length) return;
                    const box = containerRef.current?.getBoundingClientRect();
                    if (box?.width) hls.autoLevelCapping = autoCap(hls.levels, box);
                };

                const applyBuffer = () => {
                    const rate = Math.max(1, video.playbackRate || 1);
                    const seconds = (watched > STEADY_AFTER ? BUFFER_STEADY : BUFFER_START) * rate;
                    hls.config.maxBufferLength = seconds;
                    hls.config.maxMaxBufferLength = seconds;
                };

                const start = () => {
                    if (started || !hls.levels?.length) return;
                    started = true;
                    applyCap();
                    hls.startLoad(resumeAtRef.current || -1);
                    if (resumeAtRef.current) {
                        video.currentTime = resumeAtRef.current;
                        resumeAtRef.current = 0;
                    }
                };

                const onPlay = () => start();
                const onTime = () => {
                    const step = video.currentTime - lastTime;
                    if (step > 0 && step < 2) watched += step;
                    lastTime = video.currentTime;
                    applyBuffer();
                };
                video.addEventListener('play', onPlay);
                video.addEventListener('timeupdate', onTime);
                video.addEventListener('ratechange', applyBuffer);
                const observer = new ResizeObserver(applyCap);
                if (containerRef.current) observer.observe(containerRef.current);
                cleanup = () => {
                    video.removeEventListener('play', onPlay);
                    video.removeEventListener('timeupdate', onTime);
                    video.removeEventListener('ratechange', applyBuffer);
                    observer.disconnect();
                };

                hls.loadSource(src);
                hls.attachMedia(video);

                hls.on(Hls.Events.MANIFEST_PARSED, (_event, data) => {
                    const levels: QualityLevel[] = data.levels.map((level, index) => ({
                        index,
                        height: level.height,
                        width: level.width,
                        bitrate: level.bitrate,
                        label: `${level.height}p`
                    }));

                    // Düşükten yükseğe sırala
                    levels.sort((a, b) => a.height - b.height);
                    setQualityLevels(levels);
                    setIsLoading(false);

                    // Orta kaliteyle başla; hız yetiyorsa kendisi yükseltir
                    applyCap();
                    let first = 0;
                    data.levels.forEach((l, i) => { if (qualityOf(l) <= START_HEIGHT) first = i; });
                    const cap = hls.autoLevelCapping;
                    hls.startLevel = cap >= 0 ? Math.min(first, cap) : first;

                    if (autoPlay || !video.paused) {
                        start();
                        video.play().catch(() => { });
                    }
                });

                hls.on(Hls.Events.FRAG_LOADED, () => { networkRetries = 0; });

                hls.on(Hls.Events.ERROR, (_event, data) => {
                    if (!data.fatal) return;
                    const expired = data.response?.code === 403;
                    if (data.type === Hls.ErrorTypes.NETWORK_ERROR && !expired && started && networkRetries < MAX_NETWORK_RETRY) {
                        networkRetries += 1;
                        // Sonsuz deneme hem veriyi hem sunucuyu yorar: aralık açılır, sonra bırakılır
                        retryTimer = window.setTimeout(() => hls.startLoad(), 1000 * 2 ** networkRetries);
                        return;
                    }
                    if (data.type === Hls.ErrorTypes.MEDIA_ERROR && mediaRetries < 2) {
                        mediaRetries += 1;
                        hls.recoverMediaError();
                        return;
                    }
                    resumeAtRef.current = video.currentTime || resumeAtRef.current;
                    setError(expired
                        ? 'Video bağlantısının süresi doldu.'
                        : 'Video yüklenirken bir hata oluştu.');
                    destroyHls();
                });

                hlsRef.current = hls;
            } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
                // iPhone kendi oynatıcısı: oynat'a basılana kadar inmez
                video.preload = 'none';
                video.src = src;
                if (autoPlay) video.play().catch(() => { });
                setIsLoading(false);
            } else {
                setError('Tarayıcınız HLS video formatını desteklemiyor.');
            }
        } else {
            // MP4: yalnız süre bilgisi önden iner, gerisi izlendikçe
            video.preload = 'metadata';
            video.src = src;
            setIsLoading(false);
            if (autoPlay) {
                video.play().catch(() => { });
            }
        }

        return () => {
            destroyHls();
        };
    }, [srcPath, videoType, autoPlay, reloadKey]);

    // Video event listeners
    useEffect(() => {
        const video = videoRef.current;
        if (!video) return;

        const handleTimeUpdate = () => {
            setCurrentTime(video.currentTime);
            for (let i = 0; i < video.buffered.length; i++) {
                if (video.buffered.start(i) <= video.currentTime + 0.5 && video.currentTime <= video.buffered.end(i)) {
                    setBuffered(video.buffered.end(i));
                }
            }
            onTimeUpdate?.(video.currentTime, video.duration);
        };

        const handleDurationChange = () => setDuration(video.duration);
        const handlePlay = () => setIsPlaying(true);
        const handlePause = () => setIsPlaying(false);
        const handleEnded = () => {
            setIsPlaying(false);
            onEnded?.();
        };
        const handleWaiting = () => setIsLoading(true);
        const handleCanPlay = () => setIsLoading(false);

        video.addEventListener('timeupdate', handleTimeUpdate);
        video.addEventListener('durationchange', handleDurationChange);
        video.addEventListener('play', handlePlay);
        video.addEventListener('pause', handlePause);
        video.addEventListener('ended', handleEnded);
        video.addEventListener('waiting', handleWaiting);
        video.addEventListener('canplay', handleCanPlay);

        return () => {
            video.removeEventListener('timeupdate', handleTimeUpdate);
            video.removeEventListener('durationchange', handleDurationChange);
            video.removeEventListener('play', handlePlay);
            video.removeEventListener('pause', handlePause);
            video.removeEventListener('ended', handleEnded);
            video.removeEventListener('waiting', handleWaiting);
            video.removeEventListener('canplay', handleCanPlay);
        };
    }, [onEnded, onTimeUpdate, reloadKey]);

    // Controls auto-hide
    const resetControlsTimeout = useCallback(() => {
        setShowControls(true);
        clearTimeout(controlsTimeoutRef.current);
        if (isPlaying) {
            controlsTimeoutRef.current = setTimeout(() => setShowControls(false), 3000);
        }
    }, [isPlaying]);

    useEffect(() => {
        if (!isPlaying) {
            setShowControls(true);
            clearTimeout(controlsTimeoutRef.current);
        } else {
            controlsTimeoutRef.current = setTimeout(() => setShowControls(false), 3000);
        }
        return () => clearTimeout(controlsTimeoutRef.current);
    }, [isPlaying]);

    // Keyboard shortcuts
    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            const video = videoRef.current;
            if (!video) return;

            // Sadece player container'ı focus'taysa
            const target = e.target as HTMLElement;
            if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA') return;

            switch (e.key) {
                case ' ':
                case 'k':
                    e.preventDefault();
                    togglePlay();
                    break;
                case 'ArrowLeft':
                    e.preventDefault();
                    video.currentTime = Math.max(0, video.currentTime - 10);
                    resetControlsTimeout();
                    break;
                case 'ArrowRight':
                    e.preventDefault();
                    if (Number.isFinite(video.duration)) video.currentTime = Math.min(video.duration, video.currentTime + 10);
                    resetControlsTimeout();
                    break;
                case 'ArrowUp':
                    e.preventDefault();
                    setVolume(v => { const nv = Math.min(1, v + 0.1); video.volume = nv; return nv; });
                    break;
                case 'ArrowDown':
                    e.preventDefault();
                    setVolume(v => { const nv = Math.max(0, v - 0.1); video.volume = nv; return nv; });
                    break;
                case 'f':
                    e.preventDefault();
                    toggleFullscreen();
                    break;
                case 'm':
                    e.preventDefault();
                    toggleMute();
                    break;
                case 'Escape':
                    setShowSettings(false);
                    break;
            }
        };

        document.addEventListener('keydown', handleKeyDown);
        return () => document.removeEventListener('keydown', handleKeyDown);
    }, [resetControlsTimeout]);

    // Fullscreen change listener
    useEffect(() => {
        const handleFsChange = () => {
            setIsFullscreen(!!document.fullscreenElement);
        };
        document.addEventListener('fullscreenchange', handleFsChange);
        return () => document.removeEventListener('fullscreenchange', handleFsChange);
    }, []);

    // Player controls
    const togglePlay = () => {
        const video = videoRef.current;
        if (!video) return;
        if (video.paused) {
            video.play().catch(() => { });
        } else {
            video.pause();
        }
    };

    const toggleMute = () => {
        const video = videoRef.current;
        if (!video) return;
        video.muted = !video.muted;
        setIsMuted(!isMuted);
    };

    const handleVolumeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const video = videoRef.current;
        if (!video) return;
        const newVolume = parseFloat(e.target.value);
        video.volume = newVolume;
        setVolume(newVolume);
        setIsMuted(newVolume === 0);
    };

    const toggleFullscreen = async () => {
        const container = containerRef.current;
        if (!container) return;
        try {
            if (!document.fullscreenElement) {
                await container.requestFullscreen();
            } else {
                await document.exitFullscreen();
            }
        } catch (err) {
            console.error('Fullscreen error:', err);
        }
    };

    const togglePiP = async () => {
        const video = videoRef.current;
        if (!video) return;
        try {
            if ((document as any).pictureInPictureElement) {
                await (document as any).exitPictureInPicture();
            } else if ((video as any).requestPictureInPicture) {
                await (video as any).requestPictureInPicture();
            }
        } catch (err) {
            console.error('PiP error:', err);
        }
    };

    const handleProgressClick = (e: React.MouseEvent<HTMLDivElement>) => {
        const video = videoRef.current;
        const bar = progressRef.current;
        if (!video || !bar) return;
        const rect = bar.getBoundingClientRect();
        if (!Number.isFinite(video.duration)) return; // henüz başlamadı
        const pos = (e.clientX - rect.left) / rect.width;
        video.currentTime = pos * video.duration;
    };

    const setQuality = (levelIndex: number) => {
        const hls = hlsRef.current;
        if (!hls) return;
        // nextLevel: izlenen parça atılmaz, sıradaki parçadan itibaren değişir
        hls.nextLevel = levelIndex;
        setCurrentQuality(levelIndex);
        setShowSettings(false);
        setSettingsTab('main');
    };

    const setSpeed = (speed: number) => {
        const video = videoRef.current;
        if (!video) return;
        video.playbackRate = speed;
        setPlaybackSpeed(speed);
        setShowSettings(false);
        setSettingsTab('main');
    };

    const skip = (seconds: number) => {
        const video = videoRef.current;
        if (!video) return;
        if (!Number.isFinite(video.duration)) return;
        video.currentTime = Math.max(0, Math.min(video.duration, video.currentTime + seconds));
        resetControlsTimeout();
    };

    // Formatters
    const formatTime = (seconds: number) => {
        if (isNaN(seconds) || !isFinite(seconds)) return '0:00';
        const h = Math.floor(seconds / 3600);
        const m = Math.floor((seconds % 3600) / 60);
        const s = Math.floor(seconds % 60);
        if (h > 0) return `${h}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
        return `${m}:${s.toString().padStart(2, '0')}`;
    };

    const getQualityLabel = () => {
        if (currentQuality === -1) {
            const hls = hlsRef.current;
            if (hls && hls.currentLevel >= 0 && hls.levels[hls.currentLevel]) {
                return `Otomatik (${hls.levels[hls.currentLevel].height}p)`;
            }
            return 'Otomatik';
        }
        const level = qualityLevels.find(q => q.index === currentQuality);
        return level ? level.label : 'Otomatik';
    };

    const speedOptions = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];

    const progressPercent = duration > 0 ? (currentTime / duration) * 100 : 0;
    const bufferedPercent = duration > 0 ? (buffered / duration) * 100 : 0;

    // Error state
    if (error) {
        return (
            <div className="w-full aspect-video bg-black flex items-center justify-center text-white">
                <div className="text-center space-y-4 p-8">
                    <div className="w-16 h-16 mx-auto rounded-full bg-red-500/20 flex items-center justify-center">
                        <Settings className="w-8 h-8 text-red-400" />
                    </div>
                    <p className="text-lg font-semibold">{error}</p>
                    <button
                        onClick={retry}
                        className="px-6 py-2 bg-white/10 hover:bg-white/20  transition-colors text-sm"
                    >
                        Tekrar Dene
                    </button>
                </div>
            </div>
        );
    }

    return (
        <div
            ref={containerRef}
            className="relative w-full aspect-video bg-black group select-none"
            onMouseMove={resetControlsTimeout}
            onMouseLeave={() => { if (isPlaying) setShowControls(false); }}
            onClick={(e) => {
                // Sadece video alanına tıklayınca play/pause
                const target = e.target as HTMLElement;
                if (target === videoRef.current || target.closest('.video-click-area')) {
                    togglePlay();
                    resetControlsTimeout();
                }
            }}
        >
            {/* Video Element */}
            <video
                ref={videoRef}
                className="w-full h-full video-click-area cursor-pointer"
                poster={poster}
                playsInline
                preload="none"
            />

            {/* Loading Spinner */}
            {isLoading && (
                <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-20">
                    <div className="w-16 h-16 rounded-full bg-black/40 backdrop-blur-sm flex items-center justify-center">
                        <Loader2 className="w-8 h-8 text-white animate-spin" />
                    </div>
                </div>
            )}

            {/* Play/Pause overlay (büyük ortadaki ikona tıklama) */}
            {!isPlaying && !isLoading && (
                <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-10">
                    <div className="w-20 h-20 rounded-full bg-black/50 backdrop-blur-sm flex items-center justify-center">
                        <Play className="w-10 h-10 text-white ml-1" fill="white" />
                    </div>
                </div>
            )}

            {/* Gradient overlay for controls */}
            <div
                className={`absolute bottom-0 left-0 right-0 transition-opacity duration-300 z-30 ${showControls ? 'opacity-100' : 'opacity-0 pointer-events-none'
                    }`}
                style={{
                    background: 'linear-gradient(transparent, rgba(0,0,0,0.4) 30%, rgba(0,0,0,0.85))'
                }}
            >
                {/* Progress Bar */}
                <div className="px-4 pt-8">
                    <div
                        ref={progressRef}
                        className="relative h-1 group/progress cursor-pointer hover:h-1.5 transition-all"
                        onClick={handleProgressClick}
                    >
                        {/* Background */}
                        <div className="absolute inset-0 bg-white/20 rounded-full" />
                        {/* Buffered */}
                        <div
                            className="absolute top-0 left-0 h-full bg-white/30 rounded-full"
                            style={{ width: `${bufferedPercent}%` }}
                        />
                        {/* Progress */}
                        <div
                            className="absolute top-0 left-0 h-full rounded-full"
                            style={{
                                width: `${progressPercent}%`,
                                background: 'linear-gradient(90deg, #a855f7, #ec4899)'
                            }}
                        />
                        {/* Seek Thumb */}
                        <div
                            className="absolute top-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full bg-white shadow-lg opacity-0 group-hover/progress:opacity-100 transition-opacity"
                            style={{ left: `calc(${progressPercent}% - 7px)` }}
                        />
                    </div>
                </div>

                {/* Controls Row */}
                <div className="flex items-center justify-between px-4 py-3">
                    {/* Left Controls */}
                    <div className="flex items-center gap-2">
                        {/* Play/Pause */}
                        <button
                            onClick={(e) => { e.stopPropagation(); togglePlay(); }}
                            className="w-10 h-10 flex items-center justify-center hover:bg-white/10  transition-colors"
                        >
                            {isPlaying ? (
                                <Pause className="w-5 h-5 text-white" fill="white" />
                            ) : (
                                <Play className="w-5 h-5 text-white ml-0.5" fill="white" />
                            )}
                        </button>

                        {/* Skip Back/Forward */}
                        <button
                            onClick={(e) => { e.stopPropagation(); skip(-10); }}
                            className="w-9 h-9 flex items-center justify-center hover:bg-white/10  transition-colors"
                            title="10 saniye geri"
                        >
                            <SkipBack className="w-4 h-4 text-white/80" />
                        </button>
                        <button
                            onClick={(e) => { e.stopPropagation(); skip(10); }}
                            className="w-9 h-9 flex items-center justify-center hover:bg-white/10  transition-colors"
                            title="10 saniye ileri"
                        >
                            <SkipForward className="w-4 h-4 text-white/80" />
                        </button>

                        {/* Volume */}
                        <div className="flex items-center gap-1 group/vol">
                            <button
                                onClick={(e) => { e.stopPropagation(); toggleMute(); }}
                                className="w-9 h-9 flex items-center justify-center hover:bg-white/10  transition-colors"
                            >
                                {isMuted || volume === 0 ? (
                                    <VolumeX className="w-5 h-5 text-white/80" />
                                ) : (
                                    <Volume2 className="w-5 h-5 text-white/80" />
                                )}
                            </button>
                            <div className="w-0 overflow-hidden group-hover/vol:w-20 transition-all duration-300">
                                <input
                                    type="range"
                                    min="0"
                                    max="1"
                                    step="0.05"
                                    value={isMuted ? 0 : volume}
                                    onChange={handleVolumeChange}
                                    onClick={(e) => e.stopPropagation()}
                                    className="w-full h-1 accent-white cursor-pointer"
                                    style={{
                                        background: `linear-gradient(to right, white ${(isMuted ? 0 : volume) * 100}%, rgba(255,255,255,0.2) ${(isMuted ? 0 : volume) * 100}%)`
                                    }}
                                />
                            </div>
                        </div>

                        {/* Time */}
                        <span className="text-white/80 text-xs font-mono ml-2 tabular-nums">
                            {formatTime(currentTime)} / {formatTime(duration)}
                        </span>
                    </div>

                    {/* Right Controls */}
                    <div className="flex items-center gap-1">
                        {/* Settings (Quality + Speed) */}
                        <div className="relative">
                            <button
                                onClick={(e) => {
                                    e.stopPropagation();
                                    setShowSettings(!showSettings);
                                    setSettingsTab('main');
                                }}
                                className="w-9 h-9 flex items-center justify-center hover:bg-white/10  transition-colors"
                            >
                                <Settings className={`w-5 h-5 text-white/80 transition-transform ${showSettings ? 'rotate-90' : ''}`} />
                            </button>

                            {/* Settings Menu */}
                            {showSettings && (
                                <div
                                    className="absolute bottom-12 right-0 bg-gray-900/95 backdrop-blur-xl  shadow-2xl overflow-hidden min-w-[220px] z-50"
                                    onClick={(e) => e.stopPropagation()}
                                >
                                    {settingsTab === 'main' && (
                                        <div className="py-1">
                                            <button
                                                onClick={() => setSettingsTab('quality')}
                                                className="w-full flex items-center justify-between px-4 py-3 hover:bg-white/10 transition-colors"
                                            >
                                                <span className="text-sm text-white font-medium">Kalite</span>
                                                <span className="text-xs text-white/60">{getQualityLabel()}</span>
                                            </button>
                                            <button
                                                onClick={() => setSettingsTab('speed')}
                                                className="w-full flex items-center justify-between px-4 py-3 hover:bg-white/10 transition-colors"
                                            >
                                                <span className="text-sm text-white font-medium">Oynatma Hızı</span>
                                                <span className="text-xs text-white/60">{playbackSpeed === 1 ? 'Normal' : `${playbackSpeed}x`}</span>
                                            </button>
                                        </div>
                                    )}

                                    {settingsTab === 'quality' && (
                                        <div className="py-1">
                                            <button
                                                onClick={() => setSettingsTab('main')}
                                                className="w-full flex items-center gap-2 px-4 py-2.5 hover:bg-white/10 transition-colors"
                                            >
                                                <span className="text-white/60 text-xs">←</span>
                                                <span className="text-sm text-white font-bold">Kalite</span>
                                            </button>

                                            {/* Auto */}
                                            <button
                                                onClick={() => setQuality(-1)}
                                                className={`w-full flex items-center justify-between px-4 py-2.5 hover:bg-white/10 transition-colors ${currentQuality === -1 ? 'bg-brand-500/20' : ''
                                                    }`}
                                            >
                                                <span className="text-sm text-white">Otomatik</span>
                                                {currentQuality === -1 && (
                                                    <span className="w-2 h-2 rounded-full bg-brand-400" />
                                                )}
                                            </button>

                                            {/* Quality Levels (yüksekten düşüğe) */}
                                            {[...qualityLevels].reverse().map((level) => (
                                                <button
                                                    key={level.index}
                                                    onClick={() => setQuality(level.index)}
                                                    className={`w-full flex items-center justify-between px-4 py-2.5 hover:bg-white/10 transition-colors ${currentQuality === level.index ? 'bg-brand-500/20' : ''
                                                        }`}
                                                >
                                                    <div className="flex items-center gap-2">
                                                        <span className="text-sm text-white">{level.label}</span>
                                                        {level.height >= 720 && (
                                                            <span className="text-[10px] px-1.5 py-0.5  bg-gradient-to-r from-brand-500 to-pink-500 text-white font-bold uppercase">
                                                                HD
                                                            </span>
                                                        )}
                                                    </div>
                                                    {currentQuality === level.index && (
                                                        <span className="w-2 h-2 rounded-full bg-brand-400" />
                                                    )}
                                                </button>
                                            ))}
                                        </div>
                                    )}

                                    {settingsTab === 'speed' && (
                                        <div className="py-1">
                                            <button
                                                onClick={() => setSettingsTab('main')}
                                                className="w-full flex items-center gap-2 px-4 py-2.5 hover:bg-white/10 transition-colors"
                                            >
                                                <span className="text-white/60 text-xs">←</span>
                                                <span className="text-sm text-white font-bold">Oynatma Hızı</span>
                                            </button>

                                            {speedOptions.map((speed) => (
                                                <button
                                                    key={speed}
                                                    onClick={() => setSpeed(speed)}
                                                    className={`w-full flex items-center justify-between px-4 py-2.5 hover:bg-white/10 transition-colors ${playbackSpeed === speed ? 'bg-brand-500/20' : ''
                                                        }`}
                                                >
                                                    <span className="text-sm text-white">{speed === 1 ? 'Normal' : `${speed}x`}</span>
                                                    {playbackSpeed === speed && (
                                                        <span className="w-2 h-2 rounded-full bg-brand-400" />
                                                    )}
                                                </button>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>

                        {/* PiP */}
                        <button
                            onClick={(e) => { e.stopPropagation(); togglePiP(); }}
                            className="w-9 h-9 flex items-center justify-center hover:bg-white/10  transition-colors"
                            title="Pencere içinde pencere"
                        >
                            <PictureInPicture2 className="w-4 h-4 text-white/80" />
                        </button>

                        {/* Fullscreen */}
                        <button
                            onClick={(e) => { e.stopPropagation(); toggleFullscreen(); }}
                            className="w-9 h-9 flex items-center justify-center hover:bg-white/10  transition-colors"
                            title={isFullscreen ? 'Tam ekrandan çık' : 'Tam ekran'}
                        >
                            {isFullscreen ? (
                                <Minimize className="w-5 h-5 text-white/80" />
                            ) : (
                                <Maximize className="w-5 h-5 text-white/80" />
                            )}
                        </button>
                    </div>
                </div>
            </div>

            {/* Current Quality Badge (sürekli gösterilen) */}
            {qualityLevels.length > 0 && showControls && (
                <div className="absolute top-4 right-4 z-30 pointer-events-none">
                    <div className="px-2.5 py-1  bg-black/50 backdrop-blur-sm">
                        <span className="text-[10px] text-white/70 font-bold uppercase tracking-wider">
                            {getQualityLabel()}
                        </span>
                    </div>
                </div>
            )}
        </div>
    );
};

export default HLSVideoPlayer;
