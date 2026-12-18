const config = require('./config.json');
const constants = config.constants;
const componentServices = require(config.paths.componentServices);
const dbContext = require('../repository/DbContext');
const knex = dbContext.getKnexObject();

const Facility = require(config.paths.facilityModel);
const RootComponentCollection = require(config.paths.rootComponentCollection);

/**
 * Gets all facilities of a given region.
 * @param {Number} id must be an integer.
 * @returns {Array} array of facility objects if successful, null otherwise.
 */
const getFacilitiesByRegionId = async (id, connection = knex) => {
    let rawFacilities = await connection
        .select('*')
        .from(constants.TABLE_FACILITY)
        .where(constants.COLUMN_REGION_ID, id)
        .catch(e => {
            console.error(e);
        });

    if (rawFacilities.length === 0) return null;

    let components = await componentServices.getComponentByRegionId(id, connection);
    let rootComponentCollection = new RootComponentCollection(components);

    let facilities = [];

    for (let rawFacility of rawFacilities) {
        let facility = new Facility(
            rawFacility.facilityId,
            rawFacility.regionId,
            rawFacility.name,
            rawFacility.isFunctional
        );

        let facilityComponents = [];

        // for (let component of sortedComponents) {
        for (let componentId in rootComponentCollection.componentDict) {
            // if (component.facilityId === facility.facilityId) {
            //     facilityComponents.push(component);
            // }
            let rootComponent = rootComponentCollection.findRoot(componentId);
            if (rootComponent.facilityId === facility.facilityId) {
                facilityComponents.push(rootComponentCollection.componentDict[componentId]);
            }
        }

        facility.summarise(facilityComponents);

        facilities.push(facility);
    }

    return facilities;
}

const getFacilitiesByStateId = async (id) => {
  let facilityList = await knex(constants.TABLE_FACILITY)
    .select(
      constants.TABLE_REGION + "." + constants.COLUMN_NAME + " AS regionName",
      constants.TABLE_FACILITY +"." + constants.COLUMN_NAME + " AS facilityName",
      constants.COLUMN_IS_FUNCTIONAL
    )
    .leftJoin(
      constants.TABLE_REGION,
      constants.TABLE_FACILITY + "." + constants.COLUMN_REGION_ID,
      constants.TABLE_REGION + "." + constants.COLUMN_REGION_ID
    )
    .where(constants.COLUMN_STATE_ID, id)
    .catch((e) => {
      console.error(e);
      resValue = -1;
    });

  resValue = facilityList;

  return resValue;
};

/**
 * Gets the number of functional facilities that the state of the given ID has.
 * @param {Number} id must be an integer. 
 * @returns a positive integer if successful, -1 otherwise.
 */
const getFacilityCountByStateId = async (id) => {
    let resValue = 0;

    let facilityCount = await knex(constants.TABLE_FACILITY)
        .count(constants.COLUMN_FACILITY_ID + ' AS count')
        .leftJoin(
            constants.TABLE_REGION,
            constants.TABLE_FACILITY + '.' + constants.COLUMN_REGION_ID,
            constants.TABLE_REGION + '.' + constants.COLUMN_REGION_ID
        )
        .where(constants.COLUMN_STATE_ID, id)
        .andWhere(constants.COLUMN_IS_FUNCTIONAL, 1)
        .catch(e => {
            console.error(e);
            resValue = -1;
        });

    resValue = facilityCount[0].count;

    return resValue;
}

const insertFacility = (facility, connection = knex) => (
    connection(constants.TABLE_FACILITY).insert({
        regionId: facility.regionId,
        name: facility.facilityName,
        isFunctional: facility.isFunctional ? 1 : 0,
    })
);

const addFacility = async (facility) => {
    try {
        await insertFacility(facility);
        return true;
    } catch (error) {
        console.error(error);
        return false;
    }
};

const buildFacility = async (facility, allowOverCapacity = false) => {
    const {
        regionId, facilityName, food, money, pop, buildingName, popName = 'Pop',
    } = facility;
    if (!Number.isSafeInteger(regionId) || typeof facilityName !== 'string'
        || !facilityName.trim() || ![food, money, pop].every(Number.isSafeInteger)) {
        throw new Error('Invalid facility details');
    }

    return knex.transaction(async (trx) => {
        const region = await trx(constants.TABLE_REGION)
            .where(constants.COLUMN_REGION_ID, regionId)
            .first(constants.COLUMN_POPULATION);
        if (!region) throw new Error('Region not found');

        if (pop > 0 && !allowOverCapacity) {
            const facilities = await getFacilitiesByRegionId(regionId, trx);
            const usedPopulation = (facilities || [])
                .filter((existingFacility) => existingFacility.isFunctional)
                .reduce((total, existingFacility) => total + existingFacility.usedPopulation, 0);
            const availablePopulation = Math.max(0, region.population - usedPopulation);
            if (pop > availablePopulation) {
                return { status: 'overCapacity', requiredPopulation: pop, availablePopulation };
            }
        }

        const [facilityId] = await insertFacility(facility, trx);
        const components = [
            { componentTypeId: 1, componentName: popName, value: pop },
            { componentTypeId: 2, componentName: buildingName, value: null },
            { componentTypeId: 4, componentName: 'Food', value: food },
            { componentTypeId: 5, componentName: 'Money', value: money },
        ].filter(({ componentName, value }) => componentName && value !== 0)
            .map(({ componentTypeId, componentName, value }) => ({
                componentName,
                componentType: { componentTypeId },
                regionId,
                facilityId,
                value,
                activationTime: 0,
                isChild: false,
            }));

        if (components.length) await componentServices.insertComponents(components, trx);
        return { status: 'built' };
    });
};

/**
 * Updates the information of a facility.
 * @param {Facility} facility must be a facility object.
 * @returns {Boolean} true if successful, false otherwise.
 */
const updateFacility = async (facility) => {
    let resValue = true;

    let newIsFunctional = 0;

    if (facility.isFunctional) newIsFunctional = 1;

    await knex(constants.TABLE_FACILITY)
        .where({ facilityId: facility.facilityId })
        .update({
            regionId: facility.regionId,
            name: facility.facilityName,
            isFunctional: newIsFunctional
        })
        .catch(e => {
            console.error(e);
            resStatus = false;
        });

    return resValue;
}

/**
 * Deletes the facility of a given ID without deleting its components.
 * @param {Number} id must be an integer.
 * @returns {Boolean} true if successful, false otherwise.
 */
const deleteFacilityById = async (id) => {
    let resStatus = true;

    await knex(constants.TABLE_FACILITY)
        .where({ facilityId: id })
        .del()
        .catch(e => {
            console.error(e);
            resStatus = false;
        });

    await knex(constants.TABLE_COMPONENT)
        .where({ facilityId: id })
        .update({ facilityId: null })
        .catch(e => {
            console.error(e);
            resStatus = false;
        });

    return resStatus;
}

/**
 * Deletes the facility of a given ID and its components.
 * @param {Number} id must be an integer.
 * @returns {Boolean} true if successful, false otherwise.
 */
const destroyFacilityById = async (id) => {
    let resStatus = true;

    await knex(constants.TABLE_FACILITY)
        .where({ facilityId: id })
        .del()
        .catch(e => {
            console.error(e);
            resStatus = false;
        });

    if (resStatus) {
        await knex(constants.TABLE_COMPONENT)
            .where({ facilityId: id })
            .del()
            .catch(e => {
                console.error(e);
                resStatus = false;
            })
    }

    return resStatus;
}

/**
 * Assigns components to a facility.
 * @param {Number} facilityId must be an integer.
 * @param {Array} componentIds must be an array of integers.
 * @returns {Boolean} true if successful, false otherwise.
 */
const assignFacilityComponents = async (facilityId, componentIds) => {
    let resStatus = true;

    let promises = [];

    for (let componentId of componentIds) {
        let promise = knex(constants.TABLE_COMPONENT)
            .where({ componentId: componentId })
            .update({
                facilityId: facilityId
            })
            .catch(e => {
                console.error(e);
                resStatus = false;
            });

        promises.push(promise);
    }

    await Promise.all(promises);

    return resStatus;
}

exports.getFacilitiesByRegionId = getFacilitiesByRegionId;
exports.getFacilityCountByStateId = getFacilityCountByStateId;
exports.addFacility = addFacility;
exports.buildFacility = buildFacility;
exports.updateFacility = updateFacility;
exports.deleteFacilityById = deleteFacilityById;
exports.destroyFacilityById = destroyFacilityById;
exports.assignFacilityComponents = assignFacilityComponents;
exports.getFacilitiesByStateId = getFacilitiesByStateId;

