import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";
import { initI18n } from "./i18n";
import { installFriendlyErrors } from "./lib/friendlyError";

// Kullanıcıya teknik hata (kod, adres, sunucu kaydı) gösterilmesin
installFriendlyErrors();

// Seçili dil İngilizce ise sözlük hemen indirilmeye başlasın
initI18n();

createRoot(document.getElementById("root")!).render(<App />);
