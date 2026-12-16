const fs = require('fs').promises;
const path = require('path');
const { promisify } = require('util');
const sqlite3 = require('sqlite3');
const Decimal = require('decimal.js');
const { constants } = require('./config.json');

// Calculate with the same precision as the CLI and round only when writing JSON.
const Money = Decimal.clone({ precision: 28, rounding: Decimal.ROUND_HALF_EVEN });
const ZERO = new Money(0);

const snapshotTables = {
  seasons: [constants.TABLE_SEASON, 'seasonId', 'season', 'year'],
  states: [constants.TABLE_STATE, 'stateId', 'name', 'treasuryAmt', 'expenses', 'adminRegionModifier'],
  regions: [constants.TABLE_REGION, 'regionId', 'stateId', 'name', 'population',
    'developmentId', 'taxRate', 'corruptionId'],
  facilities: [constants.TABLE_FACILITY, 'facilityId', 'regionId', 'name', 'isFunctional'],
  components: [constants.TABLE_COMPONENT, 'componentId', 'regionId', 'facilityId',
    'componentTypeId', 'value', 'activationTime'],
  corruption: [constants.TABLE_CORRUPTION, 'corruptionId', 'rate'],
  resources: [constants.TABLE_RESOURCE, 'resourceId', 'resourceTierId'],
  resourceTiers: [constants.TABLE_RESOURCE_TIER, 'resourceTierId', 'tradePower'],
  agreements: [constants.TABLE_TRADE_AGREEMENT_HEADER, 'tradeAgreementId'],
  tradeDetails: [constants.TABLE_TRADE_AGREEMENT_DETAIL, 'tradeAgreementId', 'stateId',
    'resourceComponentId'],
};

const openReadOnly = (filename) => new Promise((resolve, reject) => {
  const database = new sqlite3.Database(filename, sqlite3.OPEN_READONLY, (error) => {
    if (error) reject(error);
    else resolve(database);
  });
});

const readSnapshotRows = async (filename) => {
  const database = await openReadOnly(filename);
  const all = promisify(database.all.bind(database));
  const close = promisify(database.close.bind(database));
  const readTable = async ([key, [table, ...columns]]) => {
    const info = await all(`PRAGMA table_info("${table}")`);
    const available = new Set(info.map(({ name }) => name));
    const missing = columns.filter((column) => !available.has(column));
    if (missing.length) throw new Error(`Required columns missing from ${table}: ${missing.join(', ')}`);
    const order = key === 'seasons' ? 'DESC LIMIT 1' : 'ASC';
    const select = `SELECT ${columns.join(', ')} FROM "${table}"`;
    const rows = await all(`${select} ORDER BY ${columns[0]} ${order}`);
    return [key, rows];
  };

  try {
    // Keep every read on one connection and one SQLite snapshot.
    await all('BEGIN');
    const available = new Set((await all("SELECT name FROM sqlite_master WHERE type = 'table'"))
      .map(({ name }) => name));
    const missing = Object.values(snapshotTables).find(([table]) => !available.has(table));
    if (missing) throw new Error(`Required table is missing: ${missing[0]}`);
    const tables = await Promise.allSettled(Object.entries(snapshotTables).map(readTable));
    const failure = tables.find(({ status }) => status === 'rejected');
    if (failure) throw failure.reason;
    await all('COMMIT');
    return Object.fromEntries(tables.map(({ value }) => value));
  } finally {
    await close();
  }
};

const decimal = (value, field) => {
  const text = String(value).trim();
  if (!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(text)) {
    throw new Error(`${field} is not numeric`);
  }
  const number = new Money(text);
  if (!number.isFinite()) throw new Error(`${field} is not finite`);
  return number;
};

const integer = (value, field) => {
  const text = String(value).trim();
  const number = Number(text);
  if (!/^[+-]?\d+$/.test(text) || !Number.isSafeInteger(number)) {
    throw new Error(`${field} is not a supported integer`);
  }
  return number;
};

const requiredText = (value, field) => {
  if (typeof value !== 'string') throw new Error(`${field} is not text`);
  return value;
};

const componentValue = ({ componentId, value }, type) => {
  const context = `${type} component ${componentId}`;
  if (typeof value !== 'string') throw new Error(`${context} must contain semicolon-delimited text`);
  const [, amount] = value.split(';');
  if (!amount || !amount.trim()) throw new Error(`${context} has a malformed value`);
  const text = amount.trim();
  if (!/^[+-]?\d+$/.test(text)) throw new Error(`${context} has a non-numeric value`);
  return text;
};

const groupBy = (rows, field) => {
  const groups = new Map();
  rows.forEach((row) => {
    const key = row[field];
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(row);
  });
  return groups;
};

const indexBy = (rows, field) => new Map(rows.map((row) => [row[field], row]));

const sumComponents = (components, facilities, warnings) => {
  const facilitiesById = indexBy(facilities, 'id');
  let usedPopulation = 0;
  let facilityIncome = ZERO;

  components.forEach((component) => {
    const {
      componentId, facilityId, componentTypeId, activationTime,
    } = component;
    if (componentTypeId === 1 && activationTime === 0) {
      const context = `Population component ${componentId}`;
      const facility = facilityId === null ? null : facilitiesById.get(integer(facilityId, `${context} facilityId`));
      if (!facility) {
        const issue = facilityId === null ? 'has no facility' : `references missing facility ${facilityId}`;
        warnings.push(`${context} ${issue}; excluded from used population.`);
        return;
      }
      const requirement = integer(componentValue(component, 'Population'), context);
      if (facility.active) usedPopulation += requirement;
    } else if (componentTypeId === 5 && facilityId !== null) {
      const facility = facilitiesById.get(integer(facilityId, `Money component ${componentId} facilityId`));
      if (facility && facility.active) facilityIncome = facilityIncome.plus(componentValue(component, 'Money'));
    }
  });

  return { usedPopulation, facilityIncome };
};

const summariseRegions = (rows, knownStates, warnings) => {
  const facilitiesByRegion = groupBy(rows.facilities, 'regionId');
  const componentsByRegion = groupBy(rows.components, 'regionId');
  const corruptionById = indexBy(rows.corruption, 'corruptionId');

  return rows.regions.filter(({ stateId }) => knownStates.has(stateId)).map((region) => {
    const { regionId, stateId, corruptionId } = region;
    const context = `Region ${regionId}`;
    const facilities = (facilitiesByRegion.get(regionId) || []).map((facility) => ({
      id: integer(facility.facilityId, `Facility ${facility.facilityId} ID`),
      name: requiredText(facility.name, `Facility ${facility.facilityId} name`),
      active: facility.isFunctional === 1,
    }));
    const components = componentsByRegion.get(regionId) || [];
    const { usedPopulation, facilityIncome } = sumComponents(components, facilities, warnings);
    const population = decimal(region.population, `${context} population`);
    const corruption = corruptionById.get(corruptionId);
    if (!corruption) throw new Error(`${context} references missing corruption ${corruptionId}`);
    const taxRate = decimal(region.taxRate, `${context} taxRate`);
    const corruptionRate = decimal(corruption.rate, `${context} corruption rate`);
    const preCorruption = facilityIncome.plus(population.times(100).times(taxRate));
    const income = preCorruption.minus(preCorruption.times(corruptionRate));

    return {
      stateId,
      activeCount: facilities.filter(({ active }) => active).length,
      income,
      exported: {
        id: integer(regionId, `${context} ID`),
        name: requiredText(region.name, `${context} name`),
        level: integer(region.developmentId, `${context} developmentId`),
        usedPopulation: integer(usedPopulation, `${context} used population`),
        totalPopulation: population.isInteger()
          ? integer(population.toFixed(0), `${context} population`)
          : population,
        facilities,
      },
    };
  });
};

const calculateTradeIncome = (rows, preTradeIncome) => {
  const components = indexBy(rows.components, 'componentId');
  const facilities = indexBy(rows.facilities, 'facilityId');
  const resources = indexBy(rows.resources, 'resourceId');
  const tiers = indexBy(rows.resourceTiers, 'resourceTierId');
  const details = groupBy(rows.tradeDetails, 'tradeAgreementId');
  const tradeIncome = new Map();

  const tradePower = (componentId, agreementId) => {
    if (componentId === null) return ZERO;
    const component = components.get(componentId);
    if (!component) throw new Error(`Trade agreement ${agreementId} references missing component ${componentId}`);
    if (component.componentTypeId !== 3) throw new Error(`Trade component ${componentId} is not a resource component`);
    const facility = facilities.get(component.facilityId);
    if (!facility || facility.isFunctional !== 1) return ZERO;

    const resourceId = integer(componentValue(component, 'Resource'), `Resource component ${componentId}`);
    const resource = resources.get(resourceId);
    const tier = resource && tiers.get(resource.resourceTierId);
    if (!tier) throw new Error(`Resource component ${componentId} references missing resource or tier for ${resourceId}`);
    return decimal(tier.tradePower, `Resource ${resourceId} trade power`);
  };

  rows.agreements.forEach(({ tradeAgreementId }) => {
    const participants = new Map();
    (details.get(tradeAgreementId) || []).forEach(({ stateId, resourceComponentId }) => {
      if (!preTradeIncome.has(stateId)) {
        throw new Error(`Trade agreement ${tradeAgreementId} references missing state ${stateId}`);
      }
      const power = tradePower(resourceComponentId, tradeAgreementId);
      participants.set(stateId, (participants.get(stateId) || ZERO).plus(power));
    });
    participants.forEach((power, stateId) => {
      let baseValue = ZERO;
      preTradeIncome.forEach((income, otherId) => {
        if (otherId !== stateId && participants.has(otherId)) baseValue = baseValue.plus(income);
      });
      tradeIncome.set(stateId, (tradeIncome.get(stateId) || ZERO).plus(power.times(baseValue)));
    });
  });

  return tradeIncome;
};

const buildSnapshot = (rows, warnings) => {
  const [season] = rows.seasons;
  if (!season) throw new Error('MsSeason has no rows');
  const knownStates = new Set(rows.states.map(({ stateId }) => stateId));
  const regions = groupBy(summariseRegions(rows, knownStates, warnings), 'stateId');
  const preTradeIncome = new Map();
  const states = rows.states.map((state) => {
    const context = `State ${state.stateId}`;
    const id = integer(state.stateId, `${context} ID`);
    const stateRegions = regions.get(id) || [];
    const activeCount = stateRegions.reduce((total, region) => total + region.activeCount, 0);
    const facilityCosts = new Money('0.28').times(activeCount).times(activeCount);
    const regionCosts = new Money('1.16').pow(stateRegions.length).times(400)
      .times(decimal(state.adminRegionModifier, `${context} adminRegionModifier`).plus(1));

    preTradeIncome.set(id, stateRegions.reduce((total, region) => total.plus(region.income), ZERO));
    return {
      id,
      name: requiredText(state.name, `${context} name`),
      treasury: decimal(state.treasuryAmt, `${context} treasuryAmt`),
      expenses: decimal(state.expenses, `${context} expenses`),
      administrativeCosts: facilityCosts.plus(regionCosts),
      regions: stateRegions.map((region) => region.exported),
    };
  });
  const trade = calculateTradeIncome(rows, preTradeIncome);
  return {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    season: {
      name: requiredText(season.season, 'Season name'),
      year: integer(season.year, 'Season year'),
    },
    states: states.map((state) => ({
      ...state,
      expectedIncomeNextSeason: preTradeIncome.get(state.id).plus(trade.get(state.id) || ZERO)
        .minus(state.expenses).minus(state.administrativeCosts),
    })),
  };
};

const serialise = (value) => {
  if (value instanceof Money) {
    if (!Number.isFinite(value.toNumber())) throw new Error('Snapshot contains an out-of-range number');
    return value.toFixed(2, Money.ROUND_HALF_UP);
  }
  if (Array.isArray(value)) return `[${value.map(serialise).join(',')}]`;
  if (value !== null && typeof value === 'object') {
    return `{${Object.entries(value).map(([key, entry]) => `${JSON.stringify(key)}:${serialise(entry)}`).join(',')}}`;
  }
  return JSON.stringify(value);
};

const resolveDestination = async (databasePath, outputPath) => {
  const database = await fs.realpath(databasePath);
  const parent = await fs.realpath(path.dirname(outputPath));
  const destination = path.join(parent, path.basename(outputPath));
  const normalise = (filename) => (process.platform === 'win32' ? filename.toLowerCase() : filename);
  const databaseFiles = ['', '-wal', '-shm', '-journal'].map((suffix) => normalise(database + suffix));
  const existingPath = await fs.realpath(destination).catch((error) => {
    if (error.code !== 'ENOENT') throw error;
    return destination;
  });
  if ([destination, existingPath].some((filename) => databaseFiles.includes(normalise(filename)))) {
    throw new Error('Choose a snapshot filename that does not overwrite the CES database or its journal files');
  }
  const existingFile = await fs.stat(destination, { bigint: true }).catch((error) => {
    if (error.code !== 'ENOENT') throw error;
    return null;
  });
  if (existingFile) {
    const sourceFile = await fs.stat(database, { bigint: true });
    if (existingFile.dev === sourceFile.dev && existingFile.ino === sourceFile.ino) {
      throw new Error('Choose a snapshot filename that does not overwrite the CES database');
    }
  }
  return destination;
};

const writeAtomically = async (document, destination) => {
  const directory = await fs.mkdtemp(path.join(path.dirname(destination), '.ces-snapshot-'));
  const temporary = path.join(directory, 'snapshot.json');
  try {
    const file = await fs.open(temporary, 'wx', 0o600);
    try {
      await file.writeFile(document, 'utf8');
      await file.sync();
    } finally {
      await file.close();
    }
    await fs.rename(temporary, destination);
  } finally {
    await fs.unlink(temporary).catch(() => {});
    await fs.rmdir(directory).catch(() => {});
  }
};

const exportPlayerSnapshot = async (databasePath, outputPath) => {
  if (!databasePath) throw new Error('The CES database could not be found');
  const destination = await resolveDestination(databasePath, outputPath);
  const warnings = [];
  const document = `${serialise(buildSnapshot(await readSnapshotRows(databasePath), warnings))}\n`;
  JSON.parse(document);
  await writeAtomically(document, destination);
  return warnings;
};

module.exports = { exportPlayerSnapshot };
