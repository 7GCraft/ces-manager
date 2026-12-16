const fs = require('fs');
const path = require('path');
const knex = require('knex');
const config = require('../services/config.json');

let knexInstance;
let databasePath;

const getDatabasePath = () => {
  if (databasePath) return databasePath;
  const filepath = config.sqlite_config.filepath.find(fs.existsSync);
  return filepath && path.resolve(filepath);
};

/**
 * Get knex object with sqlite client
 */
function getSqliteKnexObject() {
  if (knexInstance) return knexInstance;

  const filepath = getDatabasePath();
  if (!filepath) return undefined;

  const dbConfig = {
    ...config.knexConfig,
    connection: {
      ...config.knexConfig.connection,
      filename: filepath,
    },
  };

  knexInstance = knex(dbConfig);
  databasePath = filepath;
  return knexInstance;
}

const getKnexObject = () => {
  if (config.knexConfig.client !== 'sqlite3') return undefined;
  return getSqliteKnexObject();
};

const initialiseSchema = async (database = getKnexObject()) => {
  const {
    TABLE_STATE,
    TABLE_REGION,
    COLUMN_DISABLE_SEASONAL_CORRUPTION_INCREASE: exemptionColumn,
  } = config.constants;

  await database.transaction(async (trx) => {
    const [hasStateExemption, hasRegionExemption] = await Promise.all([
      trx.schema.hasColumn(TABLE_STATE, exemptionColumn),
      trx.schema.hasColumn(TABLE_REGION, exemptionColumn),
    ]);
    const addExemption = (table) => table.boolean(exemptionColumn).notNullable().defaultTo(false);

    if (!hasStateExemption) await trx.schema.alterTable(TABLE_STATE, addExemption);
    if (!hasRegionExemption) await trx.schema.alterTable(TABLE_REGION, addExemption);
  });
};

module.exports = {
  getDatabasePath,
  getKnexObject,
  initialiseSchema,
};
