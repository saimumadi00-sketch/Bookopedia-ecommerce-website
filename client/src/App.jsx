// FILE: App.jsx — the root component: wires providers and maps every URL to a page.
// Design patterns:
//   - Provider pattern (React Context): <AuthProvider> and <StoreProvider> wrap the tree so any page can read login state and store data.
//   - Front Controller / Router: <Routes> is the one place that decides which page renders for a URL.
//   - Virtual Proxy (lazy loading): React.lazy() loads heavy pages only when first visited, keeping the first download small.
//   - Guard / Decorator: protect() wraps a page in <ProtectedRoute>, adding a login/role check without changing the page itself.
// Connected to: main.jsx (renders <App />), components/Layout.jsx (header/footer shell), lib/auth.jsx, showcase/store.jsx, every page.

// lazy() turns a dynamic import into a component that loads on demand (code splitting).
import { lazy } from 'react';
// react-router: BrowserRouter uses real URLs (/books, /cart); Route/Routes map paths to components; useParams reads :isbn from the URL.
import { BrowserRouter, Route, Routes, useParams } from 'react-router';
// Layout: header, navigation, footer, loading/error state; it renders the current page through <Outlet />.
import Layout from './components/Layout.jsx';
// AuthProvider: holds the Supabase session and the user's role (customer/admin) for the whole app.
import { AuthProvider } from './lib/auth.jsx';
// StoreProvider: loads the store snapshot (books, cart, orders…) from the database; useStore reads it.
import { StoreProvider, useStore } from './showcase/store.jsx';
// Small, frequently visited pages are imported eagerly (part of the first bundle).
import Home from './pages/Home.jsx';
// Sign-in page (email/password and Google).
import Login from './pages/Login.jsx';
// Account creation page.
import Register from './pages/Register.jsx';
// "Email me a reset link" page.
import ForgotPassword from './pages/ForgotPassword.jsx';
// Page the reset-email link opens, to choose a new password.
import ResetPassword from './pages/ResetPassword.jsx';
// 404 page for unknown URLs and unknown ISBNs.
import NotFound from './pages/NotFound.jsx';
// Route guard: redirects to /login when signed out, or to /dashboard when the role is wrong.
import ProtectedRoute from './components/ProtectedRoute.jsx';
// Notifications inbox page.
import Inbox from './pages/Inbox.jsx';

// Lazy (on-demand) pages: each becomes its own JavaScript chunk, downloaded the first time its route is opened.
// Catalogue, book detail and wishlist page.
const Browse = lazy(() => import('./showcase/Browse.jsx'));
// Admin dashboard (orders, inventory, customers, coupons, delivery, audit).
const Admin = lazy(() => import('./showcase/Admin.jsx'));
// Admin sales analytics and CSV export.
const Analytics = lazy(() => import('./showcase/Analytics.jsx'));
// Cart, checkout and "my orders" page.
const Checkout = lazy(() => import('./showcase/Checkout.jsx'));
// Account page: profile, password, order summary.
const UserDashboard = lazy(() => import('./pages/UserDashboard.jsx'));
// Printable invoice for one order.
const ReceiptPage = lazy(() => import('./pages/ReceiptPage.jsx'));

// Book: adapter route for /books/:isbn — turns the ISBN in the URL into the book's internal id.
function Book() {
  // Read the :isbn segment from the current URL.
  const {isbn} = useParams();
  // Get the loaded store data (db.books comes from the store_snapshot database function).
  const {db} = useStore();
  // Match ignoring hyphens, so /books/978-0-14 and /books/978014 find the same book.
  const book = db.books.find(b => b.isbn.replaceAll('-', '') === isbn.replaceAll('-', ''));
  // Found: show the book detail view of Browse; not found: show the 404 page.
  return book ? <Browse page="book" id={book.id} /> : <NotFound />;
}

// protect: helper that wraps a page in the route guard. role is 'customer', 'admin', or undefined (any signed-in user).
function protect(element, role) {
  // ProtectedRoute renders `element` only if the user is signed in and has `role`.
  return <ProtectedRoute requiredRole={role}>{element}</ProtectedRoute>;
}

// App: the root component rendered by main.jsx.
export default function App() {
  // Order matters: the router is outermost (pages need URLs), auth comes next (the store needs to know who is signed in), then the store.
  return <BrowserRouter><AuthProvider><StoreProvider>
    {/* Routes picks the first matching <Route> for the current URL. */}
    <Routes>
      {/* Layout route: every page below renders inside Layout's header/footer via <Outlet />. */}
      <Route element={<Layout />}>
        {/* "/" — the landing page. */}
        <Route index element={<Home />} />
        {/* "/books" — the full catalogue with search and filters (public). */}
        <Route path="books" element={<Browse page="home" />} />
        {/* "/books/9780…" — one book's detail page (public). */}
        <Route path="books/:isbn" element={<Book />} />
        {/* Public authentication pages. */}
        <Route path="login" element={<Login />} />
        <Route path="register" element={<Register />} />
        <Route path="forgot-password" element={<ForgotPassword />} />
        <Route path="reset-password" element={<ResetPassword />} />
        {/* Customer-only pages: cart and checkout share the same view. */}
        <Route path="cart" element={protect(<Checkout page="cart" />, 'customer')} />
        <Route path="checkout" element={protect(<Checkout page="cart" />, 'customer')} />
        {/* Customer-only: the list of the customer's orders with receipts and actions. */}
        <Route path="orders" element={protect(<Checkout page="orders" />, 'customer')} />
        {/* Customer-only: saved books. */}
        <Route path="wishlist" element={protect(<Browse page="wishlist" />, 'customer')} />
        {/* Any signed-in user (customer or admin). */}
        <Route path="notifications" element={protect(<Inbox />)} />
        <Route path="receipt/:purchaseCode" element={protect(<ReceiptPage />)} />
        <Route path="dashboard" element={protect(<UserDashboard />)} />
        {/* Admin-only pages. The database also re-checks the admin role on every admin action. */}
        <Route path="admin" element={protect(<Admin />, 'admin')} />
        <Route path="analytics" element={protect(<Analytics />, 'admin')} />
        {/* Anything else: 404. */}
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  </StoreProvider></AuthProvider></BrowserRouter>;
}
