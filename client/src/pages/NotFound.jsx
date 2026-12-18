// FILE: pages/NotFound.jsx — the 404 page, for unknown URLs and for /books/<isbn> when no book has that ISBN.
// Design pattern: reuse of the NoticeBoard container component (same look as the auth pages).
// Connected to: App.jsx (the "*" route and the Book() helper).

// In-app links.
import { Link } from 'react-router';
// The board frame.
import { NoticeBoard } from '../components/NoticeBoard.jsx';

// NotFound page component.
export default function NotFound() {
  // Page markup.
  return (
    // Fragment.
    <>
      {/* Tab title. */}
      <title>Page not found — Bookopedia</title>
      {/* Board with a themed message and two ways out. */}
      <NoticeBoard
        // Heading (book-fair wording).
        title="This page is not on any stall"
        // Explanation.
        lede="The address may be mistyped, or the page has moved."
        // Two links: the catalogue and the home page.
        footer={
          <>
            <Link className="btn btn--red" to="/books">Browse books</Link>
            <Link className="link-paint" to="/">Back to the front gate</Link>
          </>
        }
      />
    </>
  );
}
