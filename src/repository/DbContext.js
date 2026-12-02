const fs = require('fs');
const knex = require('knex');
const config = require('../services/config.json');

let knexInstance;

/**
 * Get knex object with sqlite client
 */
function getSqliteKnexObject() {
  if (knexInstance) return knexInstance;

  const filepath = config.sqlite_config.filepath.find(fs.existsSync);
  if (!filepath) return undefined;

  const dbConfig = {
    ...config.knexConfig,
    connection: {
      ...config.knexConfig.connection,
      filename: filepath,
    },
  };

  knexInstance = knex(dbConfig);
  return knexInstance;
}

const getKnexObject = () => {
  if (config.knexConfig.client !== 'sqlite3') return undefined;
  return getSqliteKnexObject();
};

module.exports = {
  getKnexObject,
};
