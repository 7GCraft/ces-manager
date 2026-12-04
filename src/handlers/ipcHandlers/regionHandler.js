/* eslint-disable */
const { ipcMain, BrowserWindow, webContents } = require('electron');

const getStateService = () => require('../../services/stateServices');
const getRegionService = () => require('../../services/regionServices');

const handle = () => {
  ipcMain.on('Region:getAllRegionsByStateId', getAllRegionsByStateId);
  ipcMain.on('Region:openRegionPage', openRegionPage);
  ipcMain.on('Region:getRegionInfo', getRegionInfo);
  ipcMain.on('Region:getStatesForAdd', getStatesForAdd);
  ipcMain.on('Region:getBiomesForAdd', getBiomesForAdd);
  ipcMain.on('Region:getDevelopmentForAdd', getDevelopmentForAdd);
  ipcMain.on('Region:getCorruptionForAdd', getCorruptionForAdd);
  ipcMain.on('Region:addRegion', addRegion);
  ipcMain.on('Region:updateRegion', updateRegion);
  ipcMain.on('Region:deleteRegion', deleteRegion);
};
module.exports = {
  handle,
};

/**
 * Get Regions by State Id
 */
const getAllRegionsByStateId = (e) => {
  const response = getStateService().getStateList();
  response.then((result) => Promise.all(result.map((state) => getRegionService().getRegionListByStateId(state.stateID).then((regions) => {
    stateRegionObj = {};
    stateRegionObj.stateID = state.stateID;
    stateRegionObj.stateName = state.stateName;
    stateRegionObj.Regions = regions;

    return stateRegionObj;
  }))))
    .then((regionsByState) => {
      e.sender.send('Region:getAllRegionsByStateIdOK', regionsByState);
    });
};

/**
 * Open a new Region window by given Region Id
 */
const openRegionPage = (e, arg) => {
  regionWindow = new BrowserWindow({
    width: 1080,
    height: 720,
    webPreferences: {
      nodeIntegration: true,
      additionalArguments: [arg],
    },
    title: 'Region Info',
  });

  regionWindow.loadFile('src/views/regionInfo.html');

  regionWindow.on('close', () => {
    regionWindow = null;
  });
};

/**
 * Get Region data by Id
 */
const getRegionInfo = (e, arg) => {
  const response = getRegionService().getRegionById(arg);
  response.then((result) => {
    e.sender.send('Region:getRegionInfoOK', result);
  });
};

/**
 * Get all states
 */
const getStatesForAdd = (e) => {
  const response = getStateService().getStateList();
  response.then((result) => {
    e.sender.send('Region:getStatesForAddOK', result);
  });
};

/**
 * Get all biomes
 */
const getBiomesForAdd = (e) => {
  const response = getRegionService().getBiomeAll();
  response.then((result) => {
    e.sender.send('Region:getBiomesForAddOK', result);
  });
};

/**
 * Get all developments
 */
const getDevelopmentForAdd = (e) => {
  const response = getRegionService().getDevelopmentAll();
  response.then((result) => {
    e.sender.send('Region:getDevelopmentForAddOK', result);
  });
};

/**
 * Get all corruptions
 */
const getCorruptionForAdd = (e) => {
  const response = getRegionService().getCorruptionAll();
  response.then((result) => {
    e.sender.send('Region:getCorruptionForAddOK', result);
  });
};

/**
 * Insert Region
 */
const addRegion = (e, args) => {
  const response = getRegionService().addRegion(args);
  response.then((result) => {
    const allWindows = webContents.getAllWebContents();
    allWindows.sort((a, b) => b - a);
    allWindows.forEach((win) => {
      win.send('Region:addRegionOK', result);
    });
  });
};

/**
 * Update Region
 */
const updateRegion = (e, args) => {
  const response = getRegionService().updateRegion(args);
  response.then((result) => {
    const allWindows = webContents.getAllWebContents();
    allWindows.sort((a, b) => b - a);
    allWindows.forEach((win) => {
      win.send('Region:updateRegionOK', result);
    });
  });
};

/**
 * Delete Region
 */
const deleteRegion = (e, arg) => {
  const response = getRegionService().deleteRegionById(arg);
  response.then((result) => {
    const allWindows = webContents.getAllWebContents();
    allWindows.sort((a, b) => b - a);
    allWindows.forEach((win) => {
      win.send('Region:deleteRegionOK', result);
    });
  });
};
