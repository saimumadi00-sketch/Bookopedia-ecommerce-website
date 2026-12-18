// FILE: main.jsx — the entry point of the whole React website.
// Role: index.html line 22 loads this file (<script type="module" src="/src/main.jsx">); it mounts <App /> into <div id="root">.
// Design pattern: Composition Root — the single place where the app is assembled and started.
// Connected to: index.html (provides #root), styles.css (global styles), App.jsx (all routes and providers).

// StrictMode is a React development helper: it double-runs effects in dev to expose side-effect bugs (no effect in production).
import { StrictMode } from 'react';
// createRoot is React 18+/19's API for attaching React to a real DOM element.
import { createRoot } from 'react-dom/client';
// Global stylesheet: colours, typography, layout tokens and shared classes used by every page.
import './styles.css';
// App holds the router, the auth provider, the store provider and every route.
import App from './App.jsx';

// Find <div id="root"> in index.html, create a React root there, and render the whole app inside StrictMode.
createRoot(document.getElementById('root')).render(<StrictMode><App /></StrictMode>);
