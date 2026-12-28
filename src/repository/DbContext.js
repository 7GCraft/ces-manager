const fs = require('fs');
const path = require('path');
const knex = require('knex');
const { app } = require('electron'); // eslint-disable-line import/no-extraneous-dependencies
const config = require('../services/config.json');

let knexInstance;
let databasePath;

const getDatabasePath = () => {
  if (databasePath) return databasePath;
  if (app && app.isPackaged) {
    const destination = path.join(path.dirname(app.getPath('exe')), 'db', 'ces.db');
    if (fs.existsSync(destination)) return destination;

    const legacy = path.join(process.resourcesPath, 'app', 'db', 'ces.db');
    const bundled = path.join(app.getAppPath(), 'db', 'ces.db');
    const source = fs.existsSync(legacy) ? legacy : bundled;
    if (!fs.existsSync(source)) return undefined;

    fs.mkdirSync(path.dirname(destination), { recursive: true });
    try {
      fs.copyFileSync(source, destination, fs.constants.COPYFILE_EXCL);
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
    }
    return destination;
  }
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

module.exports = {
  getDatabasePath,
  getKnexObject,
};
