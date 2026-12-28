/* eslint-env jest */
jest.mock('electron', () => ({
  app: {
    isPackaged: true,
    getPath: jest.fn(),
    getAppPath: jest.fn(),
  },
}));
jest.mock('fs');
jest.mock('knex');

const fs = require('fs');
const path = require('path');
const { app } = require('electron');
const { getDatabasePath } = require('../src/repository/DbContext');

describe('packaged database location', () => {
  const originalResourcesPath = process.resourcesPath;
  const portableDir = path.join('/portable');
  const resourcesDir = path.join('/resources');
  const databaseDir = path.join(portableDir, 'db');
  const database = path.join(databaseDir, 'ces.db');
  const legacy = path.join(resourcesDir, 'app', 'db', 'ces.db');
  const appPath = path.join(resourcesDir, 'app.asar');
  const bundled = path.join(appPath, 'db', 'ces.db');

  beforeEach(() => {
    jest.clearAllMocks();
    process.resourcesPath = resourcesDir;
    app.isPackaged = true;
    app.getPath.mockReturnValue(path.join(portableDir, 'CES.exe'));
    app.getAppPath.mockReturnValue(appPath);
    fs.constants = { COPYFILE_EXCL: 1 };
  });

  afterAll(() => {
    process.resourcesPath = originalResourcesPath;
  });

  test('uses an existing portable database without copying', () => {
    fs.existsSync.mockImplementation((file) => file === database);

    expect(getDatabasePath()).toBe(database);
    expect(app.getPath).toHaveBeenCalledWith('exe');
    expect(fs.copyFileSync).not.toHaveBeenCalled();
  });

  test('copies a legacy database in preference to the bundled database', () => {
    fs.existsSync.mockImplementation((file) => file === legacy);

    expect(getDatabasePath()).toBe(database);
    expect(fs.mkdirSync).toHaveBeenCalledWith(databaseDir, { recursive: true });
    expect(fs.copyFileSync).toHaveBeenCalledWith(legacy, database, fs.constants.COPYFILE_EXCL);
  });

  test('copies the bundled database on a fresh installation', () => {
    fs.existsSync.mockImplementation((file) => file === bundled);

    expect(getDatabasePath()).toBe(database);
    expect(fs.copyFileSync).toHaveBeenCalledWith(bundled, database, fs.constants.COPYFILE_EXCL);
  });

  test('does not overwrite a database created concurrently', () => {
    fs.existsSync.mockImplementation((file) => file === bundled);
    fs.copyFileSync.mockImplementationOnce(() => {
      const error = new Error('already exists');
      error.code = 'EEXIST';
      throw error;
    });

    expect(getDatabasePath()).toBe(database);
  });

  test('reports other copy errors', () => {
    fs.existsSync.mockImplementation((file) => file === bundled);
    fs.copyFileSync.mockImplementationOnce(() => {
      throw new Error('copy failed');
    });

    expect(() => getDatabasePath()).toThrow('copy failed');
  });

  test('returns undefined when there is no source database', () => {
    fs.existsSync.mockReturnValue(false);

    expect(getDatabasePath()).toBeUndefined();
    expect(fs.copyFileSync).not.toHaveBeenCalled();
  });
});
