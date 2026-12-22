import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";
import { initI18n } from "./i18n";
import { installFriendlyErrors } from "./lib/friendlyError";

// Kullanıcıya teknik hata (kod, adres, sunucu kaydı) gösterilmesin
installFriendlyErrors();

// Sürüm etiketi: değişince ana dosyanın adı da değişir; önbellekte bozuk
// kalmış eski bir kopya varsa yeni adla atlanır.
document.documentElement.dataset.build = "2026-12-23b";

// Seçili dil İngilizce ise sözlük hemen indirilmeye başlasın
initI18n();

createRoot(document.getElementById("root")!).render(<App />);
