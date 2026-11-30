const { matchedData } = require('express-validator');
const books = require('../repositories/bookRepository');
const AppError = require('../utils/AppError');

module.exports = {
  async list(req, res) {
    const { q, genre, sort, page = 1, limit = 24 } = matchedData(req, { locations: ['query'] });
    const result = await books.list({ q, genre, sort, limit, offset: (page - 1) * limit });
    res.json({ ...result, page, pageSize: limit });
  },

  async show(req, res) {
    const book = await books.findByIsbn(req.params.isbn.replace(/-/g, ''));
    if (!book) throw AppError.notFound('No book with this ISBN');
    res.json({ book });
  },

  async categories(_req, res) {
    res.json({ categories: await books.listCategories() });
  },
};
