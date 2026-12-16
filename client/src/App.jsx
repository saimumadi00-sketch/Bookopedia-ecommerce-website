import { lazy } from 'react';
import { BrowserRouter, Route, Routes, useParams } from 'react-router';
import Layout from './components/Layout.jsx';
import { AuthProvider } from './lib/auth.jsx';
import { StoreProvider, useStore } from './showcase/store.jsx';
import Home from './pages/Home.jsx';
import Login from './pages/Login.jsx';
import Register from './pages/Register.jsx';
import ForgotPassword from './pages/ForgotPassword.jsx';
import ResetPassword from './pages/ResetPassword.jsx';
import NotFound from './pages/NotFound.jsx';
import ProtectedRoute from './components/ProtectedRoute.jsx';
import Inbox from './pages/Inbox.jsx';

const Browse = lazy(() => import('./showcase/Browse.jsx'));
const Admin = lazy(() => import('./showcase/Admin.jsx'));
const Analytics = lazy(() => import('./showcase/Analytics.jsx'));
const Checkout = lazy(() => import('./showcase/Checkout.jsx'));
const UserDashboard = lazy(() => import('./pages/UserDashboard.jsx'));
const ReceiptPage = lazy(() => import('./pages/ReceiptPage.jsx'));

function Book() {
  const {isbn} = useParams();
  const {db} = useStore();
  const book = db.books.find(b => b.isbn.replaceAll('-', '') === isbn.replaceAll('-', ''));
  return book ? <Browse page="book" id={book.id} /> : <NotFound />;
}

function protect(element, role) {
  return <ProtectedRoute requiredRole={role}>{element}</ProtectedRoute>;
}

export default function App() {
  return <BrowserRouter><AuthProvider><StoreProvider>
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="books" element={<Browse page="home" />} />
        <Route path="books/:isbn" element={<Book />} />
        <Route path="login" element={<Login />} />
        <Route path="register" element={<Register />} />
        <Route path="forgot-password" element={<ForgotPassword />} />
        <Route path="reset-password" element={<ResetPassword />} />
        <Route path="cart" element={protect(<Checkout page="cart" />, 'customer')} />
        <Route path="checkout" element={protect(<Checkout page="cart" />, 'customer')} />
        <Route path="orders" element={protect(<Checkout page="orders" />, 'customer')} />
        <Route path="wishlist" element={protect(<Browse page="wishlist" />, 'customer')} />
        <Route path="notifications" element={protect(<Inbox />)} />
        <Route path="receipt/:purchaseCode" element={protect(<ReceiptPage />)} />
        <Route path="dashboard" element={protect(<UserDashboard />)} />
        <Route path="admin" element={protect(<Admin />, 'admin')} />
        <Route path="analytics" element={protect(<Analytics />, 'admin')} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  </StoreProvider></AuthProvider></BrowserRouter>;
}
