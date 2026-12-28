/* eslint-env jest */
jest.mock('electron', () => ({
  app: {
    isPackaged: true,
    getPath: jest.fn(() => '/portable/CES.exe'),
    getAppPath: jest.fn(() => '/resources/app.asar'),
  },
}));
jest.mock('fs');
jest.mock('knex');

const fs = require('fs');
const { app } = require('electron');
const { getDatabasePath } = require('../src/repository/DbContext');

describe('packaged database location', () => {
  const originalResourcesPath = process.resourcesPath;

  beforeEach(() => {
    jest.clearAllMocks();
    process.resourcesPath = '/resources';
    app.isPackaged = true;
    fs.constants = { COPYFILE_EXCL: 1 };
  });

  afterAll(() => {
    process.resourcesPath = originalResourcesPath;
  });

  test('uses an existing portable database without copying', () => {
    fs.existsSync.mockImplementation((file) => file === '/portable/db/ces.db');

    expect(getDatabasePath()).toBe('/portable/db/ces.db');
    expect(app.getPath).toHaveBeenCalledWith('exe');
    expect(fs.copyFileSync).not.toHaveBeenCalled();
  });

  test('copies a legacy database in preference to the bundled database', () => {
    fs.existsSync.mockImplementation((file) => file === '/resources/app/db/ces.db');

    expect(getDatabasePath()).toBe('/portable/db/ces.db');
    expect(fs.mkdirSync).toHaveBeenCalledWith('/portable/db', { recursive: true });
    expect(fs.copyFileSync).toHaveBeenCalledWith(
      '/resources/app/db/ces.db',
      '/portable/db/ces.db',
      fs.constants.COPYFILE_EXCL,
    );
  });

  test('copies the bundled database on a fresh installation', () => {
    fs.existsSync.mockImplementation((file) => file === '/resources/app.asar/db/ces.db');

    expect(getDatabasePath()).toBe('/portable/db/ces.db');
    expect(fs.copyFileSync).toHaveBeenCalledWith(
      '/resources/app.asar/db/ces.db',
      '/portable/db/ces.db',
      fs.constants.COPYFILE_EXCL,
    );
  });

  test('does not overwrite a database created concurrently', () => {
    fs.existsSync.mockImplementation((file) => file === '/resources/app.asar/db/ces.db');
    fs.copyFileSync.mockImplementationOnce(() => {
      const error = new Error('already exists');
      error.code = 'EEXIST';
      throw error;
    });

    expect(getDatabasePath()).toBe('/portable/db/ces.db');
  });

  test('reports other copy errors', () => {
    fs.existsSync.mockImplementation((file) => file === '/resources/app.asar/db/ces.db');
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
