// PGlite serves ONE connection at a time; Prisma/pg would open a pool and hang.
const path = require('path');
const pgPath = require.resolve('pg', { paths: [process.cwd()] });
const pg = require(pgPath);
const OriginalPool = pg.Pool;

class SingleConnectionPool extends OriginalPool {
  constructor(config = {}) {
    super({ ...config, max: 1 });
  }
}

pg.Pool = SingleConnectionPool;
module.exports = {};
