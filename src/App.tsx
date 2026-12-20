import { Suspense } from "react";
import { lazyWithRetry } from "@/lib/lazyWithRetry";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, useLocation } from "react-router-dom";
import { Header } from "@/components/layout/Header";
import AppErrorBoundary from "@/components/AppErrorBoundary";
import Footer from "@/components/layout/Footer";
import { AuthProvider } from "@/contexts/AuthContext";
import { NotificationProvider } from "@/contexts/NotificationContext";
import ProtectedRoute from "@/components/auth/ProtectedRoute";
import Home from "./pages/Home";
import ScrollToTop from './components/layout/ScrollToTop';

/*
 * Sayfalar ayrı parçalar hâlinde, yalnız açıldıklarında iniyor.
 *
 * Eskiden bütün site (eğitmen paneli, kurs oluşturucu, video oynatıcı,
 * ödeme...) tek dosyadaydı: ana sayfaya giren biri ~2,7 MB kod indiriyordu.
 * Ana sayfa doğrudan pakette; gerisi tıklanınca. En sık gidilen sayfalar
 * (kurs listesi, kurs sayfası, giriş) tarayıcı boşa çıkınca arka planda
 * önceden indiriliyor, tıklayınca bekleme olmasın.
 */
const pages = {
  learning: () => import("./pages/Learning"),
  coursePlayer: () => import("./pages/CoursePlayer"),
  courseDetail: () => import("./pages/CourseDetailPage").then(m => ({ default: m.CourseDetailPage })),
  cart: () => import("./pages/Cart"),
  checkout: () => import("./pages/Checkout"),
  login: () => import("./pages/Login"),
  authCallback: () => import("./pages/AuthCallback"),
  userProfile: () => import("./pages/UserProfile"),
  register: () => import("./pages/Register"),
  instructorApplication: () => import("./pages/InstructorApplication"),
  pricing: () => import("./pages/Pricing"),
  about: () => import("./pages/About"),
  contact: () => import("./pages/Contact"),
  privacy: () => import("./pages/Privacy"),
  help: () => import("./pages/Help"),
  terms: () => import("./pages/Terms"),
  instructorDashboard: () => import('./components/instructor/ProfessionalInstructorDashboard'),
  notFound: () => import("./pages/NotFound"),
  allCourses: () => import("./pages/AllCourses"),
  instructorProfile: () => import("./pages/InstructorProfile"),
  categoryCourses: () => import("./pages/CategoryCoursesPage"),
  favorites: () => import("./pages/Favorites"),
  search: () => import("./pages/SearchResults"),
  gamification: () => import("./pages/Gamification"),
  certificates: () => import("./pages/Certificates"),
  myBooks: () => import("./pages/MyBooks"),
  createCourse: () => import('./pages/instructor/CreateCourseInitial'),
  createBook: () => import('./components/instructor/dashboard/CreateBook'),
  editBook: () => import('./components/instructor/dashboard/EditBook').then(m => ({ default: m.EditBook })),
  courseCreator: () => import('./components/course/AdvancedCourseCreator'),
  coursePreview: () => import('./components/course/CoursePreviewTester'),
  becomeInstructor: () => import('./pages/BecomeInstructor'),
  notifications: () => import('./pages/NotificationsPage'),
  messages: () => import('./pages/MessagesPage'),
  settings: () => import('./pages/settings/SettingsLayout'),
  profileSettings: () => import('./pages/settings/ProfileSettings'),
  securitySettings: () => import('./pages/settings/SecuritySettings'),
  notificationSettings: () => import('./pages/settings/NotificationSettings'),
  paymentSettings: () => import('./pages/settings/PaymentSettings'),
  historySettings: () => import('./pages/settings/PurchaseHistorySettings'),
  closeSettings: () => import('./pages/settings/CloseAccountSettings'),
  forgotPassword: () => import('./pages/ForgotPassword'),
};

const Learning = lazyWithRetry(pages.learning);
const CoursePlayer = lazyWithRetry(pages.coursePlayer);
const CourseDetailPage = lazyWithRetry(pages.courseDetail);
const Cart = lazyWithRetry(pages.cart);
const Checkout = lazyWithRetry(pages.checkout);
const Login = lazyWithRetry(pages.login);
const AuthCallback = lazyWithRetry(pages.authCallback);
const UserProfile = lazyWithRetry(pages.userProfile);
const Register = lazyWithRetry(pages.register);
const InstructorApplication = lazyWithRetry(pages.instructorApplication);
const Pricing = lazyWithRetry(pages.pricing);
const About = lazyWithRetry(pages.about);
const Contact = lazyWithRetry(pages.contact);
const Privacy = lazyWithRetry(pages.privacy);
const Help = lazyWithRetry(pages.help);
const Terms = lazyWithRetry(pages.terms);
const ProfessionalInstructorDashboard = lazyWithRetry(pages.instructorDashboard);
const NotFound = lazyWithRetry(pages.notFound);
const AllCourses = lazyWithRetry(pages.allCourses);
const InstructorProfile = lazyWithRetry(pages.instructorProfile);
const CategoryCoursesPage = lazyWithRetry(pages.categoryCourses);
const Favorites = lazyWithRetry(pages.favorites);
const SearchResults = lazyWithRetry(pages.search);
const GamificationPage = lazyWithRetry(pages.gamification);
const Certificates = lazyWithRetry(pages.certificates);
const MyBooks = lazyWithRetry(pages.myBooks);
const CreateCourseInitial = lazyWithRetry(pages.createCourse);
const CreateBook = lazyWithRetry(pages.createBook);
const EditBook = lazyWithRetry(pages.editBook);
const AdvancedCourseCreator = lazyWithRetry(pages.courseCreator);
const CoursePreviewTester = lazyWithRetry(pages.coursePreview);
const BecomeInstructor = lazyWithRetry(pages.becomeInstructor);
const NotificationsPage = lazyWithRetry(pages.notifications);
const MessagesPage = lazyWithRetry(pages.messages);
const SettingsLayout = lazyWithRetry(pages.settings);
const ProfileSettings = lazyWithRetry(pages.profileSettings);
const SecuritySettings = lazyWithRetry(pages.securitySettings);
const NotificationSettings = lazyWithRetry(pages.notificationSettings);
const PaymentSettings = lazyWithRetry(pages.paymentSettings);
const PurchaseHistorySettings = lazyWithRetry(pages.historySettings);
const CloseAccountSettings = lazyWithRetry(pages.closeSettings);
const ForgotPassword = lazyWithRetry(pages.forgotPassword);

/** Tarayıcı boşa çıkınca en sık açılan sayfaları önceden indir. Veri tasarrufu açıksa hiç dokunma. */
function prefetchCommonPages() {
  if (typeof window === 'undefined') return;
  const conn = (navigator as any).connection;
  if (conn?.saveData || /(^|-)2g$/.test(conn?.effectiveType || '')) return;
  const run = () => {
    [pages.courseDetail, pages.allCourses, pages.categoryCourses, pages.login, pages.register, pages.search]
      .forEach(load => load().catch(() => { /* tıklanınca yeniden denenir */ }));
  };
  const idle = (window as any).requestIdleCallback as undefined | ((cb: () => void, o?: { timeout: number }) => void);
  // İlk görüntü ve ana sayfa verisi otursun diye biraz bekle
  window.setTimeout(() => (idle ? idle(run, { timeout: 4000 }) : run()), 2500);
}
prefetchCommonPages();

/** Sayfa parçası inerken: üst menü ve alt bilgi yerinde kalır, arada sakin bir boşluk. */
const PageFallback = () => <div aria-busy="true" className="min-h-[70vh] bg-white" />;

const LayoutWrapper = ({ children }: { children: React.ReactNode }) => {
  const location = useLocation();
  const path = location.pathname;
  // Kimlik sayfalarında üst menü gizli ama footer duruyor: kullanıcı kayıt
  // olurken de şartlara, gizliliğe ve iletişime ulaşabilmeli.
  const isAuthPage =
    path.startsWith('/login') ||
    path.startsWith('/register') ||
    path.startsWith('/forgot-password');

  const hideLayout =
    !!path.match(/^\/learning\/.+/) ||  // Course player (not /learning dashboard)
    path.startsWith('/instructor') ||
    path.startsWith('/admin') ||
    // Moderasyon paneli platformun kabuğunu hiç kullanmıyor
    (staffPanelEnabled && path.startsWith('/' + STAFF_PATH)) ||
    isAuthPage;

  return (
    <div className="min-h-screen bg-background">
      <ScrollToTop />
      {!hideLayout && <Header />}
      {children}
      {(!hideLayout || isAuthPage) && <Footer />}
    </div>
  );
};

/**
 * Moderasyon paneli.
 *
 * Ayrı bir parça olarak yükleniyor: paneli kullanmayan ziyaretçilerin ana
 * paketine moderasyon kodunun girmesi gereksiz. Panel yolu derleme sırasında
 * VITE_ADMIN_PATH ile geliyor; tanımlı değilse rota hiç oluşturulmuyor.
 */
const StaffPortal = lazyWithRetry(() => import('./staff/StaffPortal'));
const STAFF_PATH = String((import.meta as any).env?.VITE_ADMIN_PATH || '').replace(/^\/+|\/+$/g, '');
const staffPanelEnabled = STAFF_PATH.length >= 16;

/*
 * Sunucu yükü: kullanıcı başka sekmeden dönünce sayfadaki bütün veriler
 * yeniden istenmesin; hata olursa üç kez değil bir kez daha denensin.
 * Sayfaya dönünce yenileme açık kalıyor, eğitmenin yeni kursu listede
 * hemen görünsün. Seyrek değişen veriler (ana sayfa, katalog) kendi
 * sorgularında daha uzun taze tutuluyor.
 */
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});

const App = () => (
  // Hata sınırı en dışta: içeride yakalanmayan bir render hatası olursa
  // kullanıcı beyaz ekran yerine okunur bir mesaj görür.
  <AppErrorBoundary>
    <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <AuthProvider>
          <NotificationProvider>
            <LayoutWrapper>
              <Suspense fallback={<PageFallback />}>
              <Routes>
                <Route path="/" element={<Home />} />

                {/* Moderasyon paneli — gizli yol ön ekinin altında */}
                {staffPanelEnabled && (
                  <Route
                    path={`/${STAFF_PATH}/*`}
                    element={
                      <Suspense fallback={<div className="min-h-screen bg-[#F1F3F5]" />}>
                        <StaffPortal />
                      </Suspense>
                    }
                  />
                )}

                {/* Instructor Course Creation & Editing Routes */}
                <Route path="/instructor/courses/create" element={
                  <ProtectedRoute requiresAuth={true} requiresInstructor={true}>
                    <CreateCourseInitial />
                  </ProtectedRoute>
                } />
                <Route path="/instructor/books/create" element={
                  <ProtectedRoute requiresAuth={true} requiresInstructor={true}>
                    <CreateBook />
                  </ProtectedRoute>
                } />
                <Route path="/instructor/courses/edit/:id" element={
                  <ProtectedRoute requiresAuth={true} requiresInstructor={true}>
                    <AdvancedCourseCreator />
                  </ProtectedRoute>
                } />
                <Route path="/course-preview/:id" element={
                  <ProtectedRoute requiresAuth={true} requiresInstructor={true}>
                    <CoursePreviewTester />
                  </ProtectedRoute>
                } />
                <Route path="/instructor/books/edit/:id" element={
                  <ProtectedRoute requiresAuth={true} requiresInstructor={true}>
                    <EditBook />
                  </ProtectedRoute>
                } />

                {/* Public Course Routes */}
                <Route path="/courses" element={<AllCourses />} />
                <Route path="/auth/callback" element={<AuthCallback />} />
                <Route path="/user/:slug" element={<UserProfile />} />
                <Route path="/search" element={<SearchResults />} />
                <Route path="/courses/:categorySlug" element={<CategoryCoursesPage />} />
                <Route path="/courses/:categorySlug/:subcategorySlug" element={<CategoryCoursesPage />} />
                <Route path="/instructors/:id" element={<InstructorProfile />} />
                <Route path="/favorites" element={
                  <ProtectedRoute requiresAuth={true}>
                    <Favorites />
                  </ProtectedRoute>
                } />

                {/* Learning & Analytics (Consolidated) */}
                {/* Learning */}
                <Route path="/learning" element={<ProtectedRoute requiresAuth={true}><Learning /></ProtectedRoute>} />
                <Route path="/home/learning" element={<ProtectedRoute requiresAuth={true}><Learning /></ProtectedRoute>} />
                <Route path="/learning/:id" element={<ProtectedRoute requiresAuth={true}><CoursePlayer /></ProtectedRoute>} />
                <Route path="/analytics" element={<ProtectedRoute requiresAuth={true}><Learning /></ProtectedRoute>} />
                {/* Gamification */}
                <Route path="/home/gamification" element={<ProtectedRoute requiresAuth={true}><GamificationPage /></ProtectedRoute>} />
                {/* Certificates & Books */}
                <Route path="/home/certificates" element={<ProtectedRoute requiresAuth={true}><Certificates /></ProtectedRoute>} />
                <Route path="/home/books" element={<ProtectedRoute requiresAuth={true}><MyBooks /></ProtectedRoute>} />

                <Route path="/cart" element={
                  <ProtectedRoute requiresAuth={true}>
                    <Cart />
                  </ProtectedRoute>
                } />
                <Route path="/checkout" element={
                  <ProtectedRoute requiresAuth={true}>
                    <Checkout />
                  </ProtectedRoute>
                } />

                <Route path="/login" element={<Login />} />
                <Route path="/register" element={<Register />} />
                <Route path="/forgot-password" element={<ForgotPassword />} />
                <Route path="/instructor-application" element={
                  <ProtectedRoute requiresAuth={true}>
                    <InstructorApplication />
                  </ProtectedRoute>
                } />
                <Route path="/pricing" element={<Pricing />} />
                <Route path="/about" element={<About />} />
                <Route path="/contact" element={<Contact />} />
                <Route path="/privacy" element={<Privacy />} />
                <Route path="/help" element={<Help />} />
                <Route path="/terms" element={<Terms />} />
                <Route path="/notifications" element={
                  <ProtectedRoute requiresAuth={true}>
                    <NotificationsPage />
                  </ProtectedRoute>
                } />
                <Route path="/messages" element={
                  <ProtectedRoute requiresAuth={true}>
                    <MessagesPage />
                  </ProtectedRoute>
                } />
                <Route path="/home/settings" element={
                  <ProtectedRoute requiresAuth={true}>
                    <SettingsLayout />
                  </ProtectedRoute>
                }>
                  <Route path="profile" element={<ProfileSettings />} />
                  <Route path="security" element={<SecuritySettings />} />
                  <Route path="notifications" element={<NotificationSettings />} />
                  <Route path="payment" element={<PaymentSettings />} />
                  <Route path="history" element={<PurchaseHistorySettings />} />
                  <Route path="close" element={<CloseAccountSettings />} />
                </Route>
                <Route path="/gamification" element={<ProtectedRoute requiresAuth={true}><GamificationPage /></ProtectedRoute>} />
                <Route path="/instructor/*" element={
                  <ProtectedRoute requiresAuth={true} requiresInstructor={true}>
                    <ProfessionalInstructorDashboard />
                  </ProtectedRoute>
                } />

                <Route path="/become-instructor" element={<BecomeInstructor />} />

                <Route path="/course/:slug" element={<CourseDetailPage />} />
                <Route path="*" element={<NotFound />} />
              </Routes>
              </Suspense>
            </LayoutWrapper>
          </NotificationProvider>
        </AuthProvider>
      </BrowserRouter>
    </TooltipProvider>
    </QueryClientProvider>
  </AppErrorBoundary>
);

export default App;
