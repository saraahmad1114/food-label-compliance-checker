'use strict';
/** Vercel serverless entry: reuses the same zero-dependency handler as local dev. */
const { handler } = require('../src/server');
module.exports = handler;
