// FILE: server/src/controllers/catalogueController.js — HTTP handlers for the catalogue routes.
// Design pattern: Controller (MVC) calling a Repository directly (no extra service needed for read-only data).
// Connected to: routes/catalogueRoutes.js, repositories/bookRepository.js, utils/AppError.js.

// Returns only the request fields that passed validation.
const { matchedData } = require('express-validator');
// Book data access.
const books = require('../repositories/bookRepository');
// HTTP error helper.
const AppError = require('../utils/AppError');

// Handlers.
module.exports = {
  // GET /api/books?q=&genre=&sort=&page=&limit= → a page of books.
  async list(req, res) {
    // Validated query parameters (defaults: page 1, 24 per page).
    const { q, genre, sort, page = 1, limit = 24 } = matchedData(req, { locations: ['query'] });
    // Query the database (offset = rows to skip).
    const result = await books.list({ q, genre, sort, limit, offset: (page - 1) * limit });
    // { total, books, page, pageSize }.
    res.json({ ...result, page, pageSize: limit });
  },

  // GET /api/books/:isbn → one book (hyphens in the ISBN are ignored).
  async show(req, res) {
    // Look it up.
    const book = await books.findByIsbn(req.params.isbn.replace(/-/g, ''));
    // Not found → 404 (handled by errorHandler).
    if (!book) throw AppError.notFound('No book with this ISBN');
    // The book.
    res.json({ book });
  },

  // GET /api/categories → all genres with book counts.
  async categories(_req, res) {
    // List them.
    res.json({ categories: await books.listCategories() });
  },
};
