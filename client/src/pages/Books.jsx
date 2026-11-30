import { Link, useSearchParams } from 'react-router';
import BookItem from '../components/BookItem.jsx';
import { fetchGenres, searchBooks, useApi } from '../lib/api.js';
import { clothStyle, stallFor } from '../data/catalogue.js';

const PAGE_SIZE = 12;
const SORTS = [
  ['title', 'Title, A to Z'],
  ['price-asc', 'Price, low to high'],
  ['price-desc', 'Price, high to low'],
  ['newest', 'Newest edition'],
];

export default function Books() {
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const genre = params.get('genre') ?? '';
  const sort = SORTS.some(([key]) => key === params.get('sort')) ? params.get('sort') : 'title';
  const page = Math.max(1, Number.parseInt(params.get('page'), 10) || 1);

  const { data, error, loading } = useApi(JSON.stringify([q, genre, sort, page]), () =>
    searchBooks({ q, genre, sort, page, pageSize: PAGE_SIZE })
  );
  const cats = useApi('genres', fetchGenres);

  // Any change except paging starts again from page 1.
  const update = (changes) => {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    if (!('page' in changes)) next.delete('page');
    setParams(next);
  };
  const genreHref = (slug) => {
    const next = new URLSearchParams(q ? { q } : {});
    if (slug) next.set('genre', slug);
    return `/books${next.size ? `?${next}` : ''}`;
  };

  const genreName = cats.data?.find((c) => c.slug === genre)?.name;
  const heading = genreName ? `${genreName} books` : 'Browse books';
  const pages = data ? Math.max(1, Math.ceil(data.total / PAGE_SIZE)) : 1;
  const summary = !data
    ? 'Looking through the stalls…'
    : `${data.total} ${data.total === 1 ? 'book' : 'books'}${q ? ` for “${q}”` : ''}`;

  return (
    <>
      <title>{`${heading}${q ? ` matching ${q}` : ''} — Bookopedia`}</title>
      <section className="page-head cloth" aria-labelledby="page-title">
        <div className="container page-head__inner">
          <div>
            <h1 id="page-title" className="page-head__title">{heading}</h1>
            <p className="page-head__lede">Every title shows its ISBN, edition year and how many copies are in stock right now.</p>
          </div>
          <form
            className="page-search"
            role="search"
            onSubmit={(e) => {
              e.preventDefault();
              update({ q: new FormData(e.currentTarget).get('q').trim() });
            }}
          >
            <label htmlFor="books-q" className="search__label">Search by title, author or ISBN</label>
            <div className="search__row">
              <input key={q} id="books-q" name="q" type="search" defaultValue={q} className="search__input" placeholder="e.g. Sommerville" autoComplete="off" />
              <button className="btn btn--marigold" type="submit">Search</button>
            </div>
          </form>
        </div>
        <span className="cloth__hem" aria-hidden="true" />
      </section>

      <section className="lane lane--results" aria-labelledby="results-title">
        <div className="container">
          <nav aria-label="Genres" className="genre-tabs">
            <ul>
              <li><Link to={genreHref('')} aria-current={!genre ? 'page' : undefined} style={clothStyle('')}>All genres</Link></li>
              {cats.data?.map((c) => (
                <li key={c.slug}>
                  <Link to={genreHref(c.slug)} aria-current={genre === c.slug ? 'page' : undefined} style={clothStyle(c.slug)}>
                    <span lang="bn">{stallFor(c.slug).bn}</span>
                    <span>{c.name}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          <div className="counter" style={clothStyle(genre)} aria-busy={loading}>
            <div className="counter__head">
              <h2 id="results-title" className="counter__title" aria-live="polite">{summary}</h2>
              <label className="sort">
                <span>Sort by</span>
                <select className="sort__select" value={sort} onChange={(e) => update({ sort: e.target.value })}>
                  {SORTS.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                </select>
              </label>
            </div>

            {error && <p className="counter__empty" role="alert">{error.message}</p>}
            {data?.books.length === 0 && (
              <div className="counter__empty">
                <p>No books match{q ? ` “${q}”` : ''}{genreName ? ` in ${genreName}` : ''}. Try an author’s surname, a single word of the title, or the 13-digit ISBN on the back cover.</p>
                <Link className="link-paint" to="/books">Show every book</Link>
              </div>
            )}
            {data?.books.length > 0 && (
              <ul className="counter__list">
                {data.books.map((b) => (
                  <li className="item" key={b.isbn} style={clothStyle(b.genre)}>
                    <BookItem book={b} headingLevel={3} />
                  </li>
                ))}
              </ul>
            )}

            {pages > 1 && (
              <nav aria-label="Pages" className="pager">
                {page > 1 ? <Link className="btn btn--sm btn--marigold" to={`?${new URLSearchParams({ ...Object.fromEntries(params), page: page - 1 })}`}>Previous</Link> : <span />}
                <span className="num">Page {page} of {pages}</span>
                {page < pages ? <Link className="btn btn--sm btn--marigold" to={`?${new URLSearchParams({ ...Object.fromEntries(params), page: page + 1 })}`}>Next</Link> : <span />}
              </nav>
            )}
          </div>
        </div>
      </section>
    </>
  );
}
