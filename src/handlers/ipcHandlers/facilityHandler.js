/* eslint-disable */
const {
  BrowserWindow, dialog, ipcMain, webContents,
} = require('electron');

const getFacilityService = () => require('../../services/facilityServices');

const handle = () => {
  ipcMain.on('Facility:getFacilitiesByRegion', getFacilitiesByRegion);
  ipcMain.on('Facility:addFacility', addFacility);
  ipcMain.handle('Facility:buildFacility', buildFacility);
  ipcMain.on('Facility:updateFacility', updateFacility);
  ipcMain.on('Facility:deleteFacility', deleteFacility);
  ipcMain.on('Facility:getFacilitiesByState', getFacilitiesByState);
};
module.exports = {
  handle,
};

/**
 * Get facilities by Region Id
 */
const getFacilitiesByRegion = (e, arg) => {
  const response = getFacilityService().getFacilitiesByRegionId(arg);
  response.then((result) => {
    e.sender.send('Facility:getFacilitiesByRegionOK', result);
  });
};

const getFacilitiesByState = (e, arg) => {
  const response = getFacilityService().getFacilitiesByStateId(arg);
  response.then((result) => {
    e.sender.send('Facility:getFacilitiesByStateOK', result);
  });
};

/**
 * Insert Facility
 */
const addFacility = (e, args) => {
  const response = getFacilityService().addFacility(args);
  response.then((result) => {
    const allWindows = webContents.getAllWebContents();
    allWindows.sort((a, b) => b - a);
    allWindows.forEach((win) => {
      win.send('Facility:addFacilityOK', result);
    });
  });
};

const buildFacility = async (e, facility) => {
  const service = getFacilityService();
  let result = await service.buildFacility(facility);
  if (result.status === 'overCapacity') {
    const parent = BrowserWindow.fromWebContents(e.sender);
    const { response } = await dialog.showMessageBox(parent, {
      type: 'warning',
      title: 'Population warning',
      message: `This facility needs ${result.requiredPopulation} Pop, but only ${result.availablePopulation} Pop is available in this region.`,
      buttons: ['Go Back', 'Build Anyway'],
      defaultId: 0,
      cancelId: 0,
    });
    if (response !== 1) return 'cancelled';
    result = await service.buildFacility(facility, true);
  }
  if (result.status === 'built') {
    webContents.getAllWebContents().forEach((win) => {
      win.send('Facility:addFacilityOK', true);
    });
  }
  return result.status;
};

/**
 * Update Facility
 */
const updateFacility = (e, args) => {
  const response = getFacilityService().updateFacility(args);
  response.then((result) => {
    const allWindows = webContents.getAllWebContents();
    allWindows.sort((a, b) => b - a);
    allWindows.forEach((win) => {
      win.send('Facility:updateFacilityOK', result);
    });
  });
};

/**
 * Delete Facility
 */
const deleteFacility = (e, args) => {
  if (args.deleteOnly) {
    const response = getFacilityService().deleteFacilityById(args.facilityId);
    response.then((result) => {
      const allWindows = webContents.getAllWebContents();
      allWindows.sort((a, b) => b - a);
      allWindows.forEach((win) => {
        win.send('Facility:deleteFacilityOK', result);
      });
    });
  } else {
    const response = getFacilityService().destroyFacilityById(args.facilityId);
    response.then((result) => {
      const allWindows = webContents.getAllWebContents();
      allWindows.sort((a, b) => b - a);
      allWindows.forEach((win) => {
        win.send('Facility:deleteFacilityOK', result);
      });
    });
  }
};
