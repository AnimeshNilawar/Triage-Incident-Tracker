const { z } = require('zod');

const objectId = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Must be a valid id');

const idParams = z.object({ id: objectId });

module.exports = { objectId, idParams };
