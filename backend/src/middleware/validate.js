const { validationResult } = require('express-validator');
const { AppError } = require('../utils/errors');

function handleValidation(req, _res, next) {
  const result = validationResult(req);
  if (result.isEmpty()) return next();

  const details = result.array({ onlyFirstError: true }).map((item) => ({
    field: item.path || item.param,
    message: item.msg,
  }));

  return next(
    new AppError(400, details[0].message, 'VALIDATION_ERROR', details)
  );
}

module.exports = { handleValidation };
