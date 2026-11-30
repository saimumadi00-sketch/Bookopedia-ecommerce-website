import { useEffect, useState } from 'react';
import { supabase } from './supabase.js';

export class ApiError extends Error {
  constructor(status, message, fields = {}) {
    super(message);
    this.status = status;
    this.fields = fields;
  }
}

/** Turns a Supabase/PostgREST error into something a visitor can read. */
export function toApiError(error) {
  if (error instanceof ApiError) return error;
  if (/fetch|network/i.test(error?.message ?? '')) {
    return new ApiError(0, 'Cannot reach the store. Check your connection and try again.');
  }
  if (error?.code === '22023') return new ApiError(400, error.message);
  return new ApiError(error?.status ?? 500, error?.message || 'Something went wrong. Please try again.');
}

async function run(query) {
  const { data, error } = await query;
  if (error) throw toApiError(error);
  return data;
}

export const searchBooks = ({ q, genre, sort = 'title', page = 1, pageSize = 24 }) =>
  run(supabase.rpc('search_books', { q: q || null, genre: genre || null, sort, page_size: pageSize, page_number: page }));

export async function fetchBook(isbn) {
  const book = await run(supabase.from('book_list').select('*').eq('isbn', isbn.replace(/-/g, '')).maybeSingle());
  if (!book) throw new ApiError(404, 'No book with this ISBN');
  return book;
}

export const fetchGenres = () => run(supabase.from('genre_list').select('*').order('id'));

/** Runs `load` whenever `key` changes; keeps the last good data while the next load is in flight. */
export function useApi(key, load) {
  const [state, setState] = useState({ data: null, error: null, loading: true });
  useEffect(() => {
    let current = true;
    setState((s) => ({ ...s, loading: true, error: null }));
    load().then(
      (data) => current && setState({ data, error: null, loading: false }),
      (error) => current && setState({ data: null, error: toApiError(error), loading: false })
    );
    return () => { current = false; };
    // `load` is a fresh closure each render; `key` says when its inputs changed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return state;
}
