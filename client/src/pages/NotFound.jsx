import { Link } from 'react-router';
import { NoticeBoard } from '../components/NoticeBoard.jsx';

export default function NotFound() {
  return (
    <>
      <title>Page not found — Bookopedia</title>
      <NoticeBoard
        title="This page is not on any stall"
        lede="The address may be mistyped, or the page has moved."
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
