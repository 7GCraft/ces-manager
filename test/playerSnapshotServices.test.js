/* eslint-env jest */

const fs = require('fs').promises;
const os = require('os');
const path = require('path');
const sqlite3 = require('sqlite3');
const { exportPlayerSnapshot } = require('../src/services/playerSnapshotServices');

const runSql = (databasePath, sql) => new Promise((resolve, reject) => {
  const database = new sqlite3.Database(databasePath);
  database.exec(sql, (error) => {
    database.close((closeError) => {
      if (error || closeError) reject(error || closeError);
      else resolve();
    });
  });
});

const fixture = `
  CREATE TABLE MsSeason (seasonId INTEGER, season TEXT, year INTEGER);
  INSERT INTO MsSeason VALUES (2, 'Autumn', 426), (1, 'Summer', 426);
  CREATE TABLE MsState (stateId INTEGER, name TEXT, treasuryAmt REAL, expenses REAL,
    adminRegionModifier REAL, desc TEXT);
  INSERT INTO MsState VALUES (1, 'North', 10.005, 100, 0.25, 'private'),
    (2, 'South', 500, 0, 0, 'private'), (3, 'Empty', 20, 0, 0, 'private');
  CREATE TABLE MsRegion (regionId INTEGER, stateId INTEGER, name TEXT, population REAL,
    developmentId INTEGER, taxRate REAL, corruptionId INTEGER);
  INSERT INTO MsRegion VALUES (10, 1, 'Northland', 40, 3, 0.1, 1), (20, 2, 'Southland', 30, 1, 0.1, 2);
  CREATE TABLE MsFacility (facilityId INTEGER, regionId INTEGER, name TEXT, isFunctional INTEGER);
  INSERT INTO MsFacility VALUES (100, 10, 'Farm', 1), (101, 10, 'Mill', 0);
  CREATE TABLE MsComponent (componentId INTEGER, regionId INTEGER, facilityId INTEGER,
    componentTypeId INTEGER, value TEXT, activationTime INTEGER);
  INSERT INTO MsComponent VALUES (1, 10, 100, 1, 'i;18', 0), (2, 10, 101, 1, 'i;99', 0),
    (3, 10, 100, 1, 'i;20', 1), (4, 10, NULL, 1, 'i;40', 0), (5, 10, 999, 1, 'i;3', 0),
    (6, 10, 100, 5, 'i;100', 3), (7, 10, 101, 5, 'i;250', 0), (8, 10, 100, 3, 'r;1', 0);
  CREATE TABLE MsCorruption (corruptionId INTEGER, rate REAL);
  INSERT INTO MsCorruption VALUES (1, 0.1), (2, 0);
  CREATE TABLE MsResource (resourceId INTEGER, resourceTierId INTEGER);
  INSERT INTO MsResource VALUES (1, 1);
  CREATE TABLE MsResourceTier (resourceTierId INTEGER, tradePower REAL);
  INSERT INTO MsResourceTier VALUES (1, 0.5);
  CREATE TABLE HeaderTradeAgreement (tradeAgreementId INTEGER);
  INSERT INTO HeaderTradeAgreement VALUES (1);
  CREATE TABLE DetailTradeAgreement (tradeAgreementId INTEGER, stateId INTEGER, resourceComponentId INTEGER);
  INSERT INTO DetailTradeAgreement VALUES (1, 1, 8), (1, 2, NULL);
`;

describe('exportPlayerSnapshot', () => {
  let directory;
  let database;
  let output;

  beforeEach(async () => {
    directory = await fs.mkdtemp(path.join(os.tmpdir(), 'ces-snapshot-test-'));
    database = path.join(directory, 'ces.db');
    output = path.join(directory, 'snapshot.json');
    await runSql(database, fixture);
  });

  afterEach(async () => {
    jest.restoreAllMocks();
    await fs.rm(directory, { recursive: true, force: true });
  });

  it('exports the latest season, player-safe fields, and CLI calculations without changing the database', async () => {
    const before = await fs.readFile(database);
    await fs.writeFile(output, 'previous snapshot');
    await expect(exportPlayerSnapshot(database, output)).resolves.toEqual([
      'Population component 4 has no facility; excluded from used population.',
      'Population component 5 references missing facility 999; excluded from used population.',
    ]);
    const document = await fs.readFile(output, 'utf8');
    expect(document).toContain('"treasury":10.01');
    expect(document).not.toContain('private');
    expect(JSON.parse(document)).toEqual({
      schemaVersion: 1,
      generatedAt: expect.stringMatching(/Z$/),
      season: { name: 'Autumn', year: 426 },
      states: [{
        id: 1,
        name: 'North',
        treasury: 10.01,
        expenses: 100,
        administrativeCosts: 580.28,
        expectedIncomeNextSeason: -80.28,
        regions: [{
          id: 10,
          name: 'Northland',
          level: 3,
          totalPopulation: 40,
          usedPopulation: 18,
          facilities: [
            { id: 100, name: 'Farm', active: true },
            { id: 101, name: 'Mill', active: false },
          ],
        }],
      }, {
        id: 2,
        name: 'South',
        treasury: 500,
        expenses: 0,
        administrativeCosts: 464,
        expectedIncomeNextSeason: -164,
        regions: [{
          id: 20, name: 'Southland', level: 1, totalPopulation: 30, usedPopulation: 0, facilities: [],
        }],
      }, {
        id: 3,
        name: 'Empty',
        treasury: 20,
        expenses: 0,
        administrativeCosts: 400,
        expectedIncomeNextSeason: -400,
        regions: [],
      }],
    });
    await expect(fs.readFile(database)).resolves.toEqual(before);
  });

  it('rejects malformed population values and leaves the previous snapshot intact', async () => {
    await runSql(database, "UPDATE MsComponent SET value = 'i;18bad' WHERE componentId = 1");
    await fs.writeFile(output, 'previous snapshot');

    await expect(exportPlayerSnapshot(database, output)).rejects.toThrow(/component 1.*non-numeric/);
    await expect(fs.readFile(output, 'utf8')).resolves.toBe('previous snapshot');
  });

  it('preserves the previous snapshot and cleans up when the final rename fails', async () => {
    await fs.writeFile(output, 'previous snapshot');
    jest.spyOn(fs, 'rename').mockRejectedValueOnce(new Error('Destination is locked'));

    await expect(exportPlayerSnapshot(database, output)).rejects.toThrow('Destination is locked');
    await expect(fs.readFile(output, 'utf8')).resolves.toBe('previous snapshot');
    expect((await fs.readdir(directory)).sort()).toEqual(['ces.db', 'snapshot.json']);
  });

  it('rejects the database, its sidecars, and a hard link to it as destinations', async () => {
    const alias = path.join(directory, 'alias.json');
    await fs.link(database, alias);
    const before = await fs.readFile(database);

    await expect(exportPlayerSnapshot(database, database)).rejects.toThrow(/overwrite the CES database/);
    await expect(exportPlayerSnapshot(database, `${database}-wal`)).rejects.toThrow(/overwrite the CES database/);
    await expect(exportPlayerSnapshot(database, alias)).rejects.toThrow(/overwrite the CES database/);
    await expect(fs.readFile(database)).resolves.toEqual(before);
  });
});
