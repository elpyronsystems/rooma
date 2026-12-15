import { lazy, Suspense } from "react";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { AuthProvider } from "./context/AuthContext";
import { LoginPage } from "./pages/LoginPage";
import { SignupPage } from "./pages/SignupPage";
import { OtpVerificationPage } from "./pages/OtpVerificationPage";
import { HomePage } from "./pages/HomePage";
import { HotelsPage } from "./pages/HotelsPage";
import { PropertiesPage } from "./pages/PropertiesPage";
import { HostelsListingPage } from "./pages/HostelsListingPage";
import { NearMePage } from "./pages/NearMePage";
import { LocationPrompt } from "./components/LocationPrompt";
import { TourismPage } from "./pages/TourismPage";
import { ExplorePage } from "./pages/ExplorePage";
import { InstitutionsPage } from "./pages/InstitutionsPage";
import { CSuitePage } from "./pages/CSuitePage";
import { AboutPage } from "./pages/AboutPage";
import { ListingDetailPage } from "./pages/ListingDetailPage";
import { SavedListingsPage } from "./pages/SavedListingsPage";
import { MyBookingsPage } from "./pages/MyBookingsPage";
import { OwnerBookingsPage } from "./pages/OwnerBookingsPage";
import { CreateListingPage } from "./pages/CreateListingPage";
import { MyListingsPage } from "./pages/MyListingsPage";
import { EditListingPage } from "./pages/EditListingPage";
import { PaymentsPage } from "./pages/PaymentsPage";
import { OwnerPaymentsPage } from "./pages/OwnerPaymentsPage";
import { OwnerPayoutSettingsPage } from "./pages/OwnerPayoutSettingsPage";
import { AdminPayoutSettingsPage } from "./pages/AdminPayoutSettingsPage";
import { ContactUsPage } from "./pages/ContactUsPage";
import { SupportPage } from "./pages/SupportPage";
import { PrivacyPolicyPage } from "./pages/PrivacyPolicyPage";
import { AdminUsersPage } from "./pages/AdminUsersPage";
import { AdminListingsPage } from "./pages/AdminListingsPage";
import { AdminSupportPage } from "./pages/AdminSupportPage";
import { AdminAccessPage } from "./pages/AdminAccessPage";
import { AdminInvitePage } from "./pages/AdminInvitePage";
import { AdminDocumentsPage } from "./pages/AdminDocumentsPage";
import { AdminTestimonialsPage } from "./pages/AdminTestimonialsPage";
import { AdminRoute } from "./components/AdminRoute";
import { AdminReportsPage } from "./pages/AdminReportsPage";
import { TermsPage } from "./pages/TermsPage";
import { CookieNotice } from "./components/CookieNotice";
import { TestimonialPopup } from "./components/TestimonialPopup";
import { AdminAnalyticsPage } from "./pages/AdminAnalyticsPage";
import { ForgotPasswordPage } from "./pages/ForgotPasswordPage";
import { ResetPasswordPage } from "./pages/ResetPasswordPage";
import { AccountSecurityPage } from "./pages/AccountSecurityPage";
import { OwnerCalendarPage } from "./pages/OwnerCalendarPage";
import { OwnerDashboardPage } from "./pages/OwnerDashboardPage";
import { ViewingsPage } from "./pages/ViewingsPage";
import { MessagesPage } from "./pages/MessagesPage";
import { BulkUploadPage } from "./pages/BulkUploadPage";
import { StudentVerificationPage } from "./pages/StudentVerificationPage";
import { SavedSearchesPage } from "./pages/SavedSearchesPage";
import { AdminRefundsPage } from "./pages/AdminRefundsPage";
const MapPage = lazy(() => import("./pages/MapPage"));

export function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/signup" element={<SignupPage />} />
          <Route path="/verify" element={<OtpVerificationPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          <Route path="/account/security" element={<AccountSecurityPage />} />
          <Route path="/hotels" element={<HotelsPage />} />
          <Route path="/properties" element={<PropertiesPage />} />
          <Route path="/hostels" element={<HostelsListingPage />} />
          <Route path="/explore" element={<ExplorePage />} />
          <Route path="/tourism" element={<TourismPage />} />
          <Route path="/near-me" element={<NearMePage />} />
          <Route path="/institutions" element={<InstitutionsPage />} />
          <Route path="/c-suite" element={<CSuitePage />} />
          <Route path="/about" element={<AboutPage />} />
          <Route path="/listings/:id" element={<ListingDetailPage />} />
          <Route path="/saved" element={<SavedListingsPage />} />
          <Route path="/bookings" element={<MyBookingsPage />} />
          <Route path="/owner/bookings" element={<OwnerBookingsPage />} />
          <Route path="/listings/new" element={<CreateListingPage />} />
          <Route path="/listings/mine" element={<MyListingsPage />} />
          <Route path="/listings/:id/edit" element={<EditListingPage />} />
          <Route path="/listings/:id/calendar" element={<OwnerCalendarPage />} />
          <Route path="/owner/dashboard" element={<OwnerDashboardPage />} />
          <Route path="/owner/bulk-upload" element={<BulkUploadPage />} />
          <Route path="/student-verification" element={<StudentVerificationPage />} />
          <Route path="/saved-searches" element={<SavedSearchesPage />} />
          <Route path="/viewings" element={<ViewingsPage />} />
          <Route path="/messages" element={<MessagesPage />} />
          <Route path="/map" element={<Suspense fallback={<p style={{ padding: "2rem" }}>Loading map…</p>}><MapPage /></Suspense>} />
          <Route path="/admin/refunds" element={<AdminRoute><AdminRefundsPage /></AdminRoute>} />
          <Route path="/payments" element={<PaymentsPage />} />
          <Route path="/owner/payments" element={<OwnerPaymentsPage />} />
          <Route path="/owner/payout-settings" element={<OwnerPayoutSettingsPage />} />
          <Route path="/admin/payout-settings" element={<AdminRoute><AdminPayoutSettingsPage /></AdminRoute>} />
          <Route path="/owner/contact" element={<ContactUsPage />} />
          <Route path="/support" element={<SupportPage />} />
          <Route path="/privacy" element={<PrivacyPolicyPage />} />
          <Route path="/terms" element={<TermsPage />} />
          <Route path="/admin/users" element={<AdminRoute><AdminUsersPage /></AdminRoute>} />
          <Route path="/admin/listings" element={<AdminRoute><AdminListingsPage /></AdminRoute>} />
          <Route path="/admin/support" element={<AdminRoute><AdminSupportPage /></AdminRoute>} />
          <Route path="/admin" element={<AdminRoute><AdminUsersPage /></AdminRoute>} />
          <Route path="/admin-access" element={<AdminAccessPage />} />
          <Route path="/admin-invite" element={<AdminInvitePage />} />
          <Route path="/admin/documents" element={<AdminRoute><AdminDocumentsPage /></AdminRoute>} />
          <Route path="/admin/analytics" element={<AdminRoute><AdminAnalyticsPage /></AdminRoute>} />
          <Route path="/admin/reports" element={<AdminRoute><AdminReportsPage /></AdminRoute>} />
          <Route path="/admin/testimonials" element={<AdminRoute><AdminTestimonialsPage /></AdminRoute>} />
        </Routes>
        <LocationPrompt />
        <TestimonialPopup />
        <CookieNotice />
      </AuthProvider>
    </BrowserRouter>
  );
}
