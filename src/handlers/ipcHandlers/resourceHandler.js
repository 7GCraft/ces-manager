/* eslint-disable */
const { ipcMain, webContents } = require('electron');

const getResourceService = () => require('../../services/resourceServices');

const handle = () => {
  ipcMain.on('Resource:getAllResourceTiers', getAllResourceTiers);
  ipcMain.on('Resource:getAllResourcesByStateId', getAllResourcesByStateId);
  ipcMain.on('Resource:updateResourceAll', updateResourceAll);
  ipcMain.on('Resource:addResource', addResource);
  ipcMain.on('Resource:deleteResourceById', deleteResourceById);
};
module.exports = {
  handle,
};

/**
 * Get Resource Tiers
 */
const getAllResourceTiers = (e) => {
  const response = getResourceService().getResourceTierAll();
  response.then((result) => {
    e.sender.send('Resource:getAllResourceTiersOk', result);
  });
};

/**
 * Get All resources inside a state by given state id
 */
const getAllResourcesByStateId = (e, arg) => {
  const response = getResourceService().getAllResourcesByStateId(arg);
  response.then((result) => {
    e.sender.send('Resource:getAllResourcesByStateIdOk', result);
  });
};

/**
 * Update many resources
 */
const updateResourceAll = (e, args) => {
  const response = getResourceService().updateResourceAll(args);
  response.then((result) => {
    const allWindows = webContents.getAllWebContents();
    allWindows.sort((a, b) => b - a);
    allWindows.forEach((win) => {
      win.send('Resource:updateResourceAllOK', result);
    });
  });
};

/**
 * Insert Resource
 */
const addResource = (e, args) => {
  const response = getResourceService().addResource(args.ResourceName, args.ResourceTierID);
  response.then((result) => {
    const allWindows = webContents.getAllWebContents();
    allWindows.sort((a, b) => b - a);
    allWindows.forEach((win) => {
      win.send('Resource:addResourceOK', result);
    });
  });
};

/**
 * Delete Resource
 */
const deleteResourceById = (e, args) => {
  okDeleteResource = true;
  args.forEach((arg) => {
    const response = getResourceService().deleteResourceById(arg);
    response.then((result) => {
      if (!result) {
        okDeleteResource = false;
      }
    });
  });

  const allWindows = webContents.getAllWebContents();
  allWindows.sort((a, b) => b - a);
  allWindows.forEach((win) => {
    win.send('Resource:deleteResourceByIdOk', okDeleteResource);
  });
};
