/* eslint-disable */
const { ipcMain, webContents, BrowserWindow } = require('electron');

const getFacilityService = () => require('../../services/facilityServices');
const getComponentService = () => require('../../services/componentServices');

const handle = () => {
  ipcMain.on('Component:getComponentList', getComponentList);
  ipcMain.on('Component:getComponentByFacilityId', getComponentByFacilityId);

  ipcMain.on('Component:getUsedResourceComponentListByState', getUsedResourceComponentListByState);
  ipcMain.on('Component:getMultipleUsedResourceComponentListByState', getMultipleUsedResourceComponentListByState);

  ipcMain.on('Component:getAllComponentTypes', getAllComponentTypes);
  ipcMain.on('Component:addComponent', addComponent);
  ipcMain.on('Component:updateComponent', updateComponent);
  ipcMain.on('Component:deleteComponent', deleteComponent);
  ipcMain.on('Component:openBulkInsertPage', openBulkInsertPage);
  ipcMain.on('Component:addMultipleComponents', addMultipleComponents);
};
module.exports = {
  handle,
};

/**
 * Get components by Region Id
 */
const getComponentList = (e, arg) => {
  const response = getComponentService().getComponentByRegionId(arg);
  response.then((result) => getComponentService().sortChildComponents(result))
    .then((result2) => {
      e.sender.send('Component:getComponentListOK', result2);
    });
};

/**
 * Get Components by Facility Id
 */
const getComponentByFacilityId = (e, arg) => {
  const response = getFacilityService().getFacilitiesByRegionId(arg);
  response.then((result) => {
    if (result != null) {
      return Promise.all((result.map((facility) => getComponentService().getComponentByFacilityId(facility.facilityId)
        .then((components) => getComponentService().sortChildComponents(components)
          .then((sortedComponents) => sortedComponents)))));
    }
    return false;
  }).then((results) => {
    e.sender.send('Component:getComponentByFacilityIdOK', results);
  });
};

/**
 * Get used resource components by State Id
 */
const getUsedResourceComponentListByState = (e, arg) => {
  const response = getComponentService().getComponentResourceFunctionalByStateId(arg);
  response.then((result) => {
    e.sender.send('Component:getUsedResourceComponentListByStateOK', result);
  });
};

/**
 * Get multiple used resource components by State Id
 */
const getMultipleUsedResourceComponentListByState = (e, args) => {
  const response = () => Promise.all(args.map((stateId) => getComponentService().getComponentResourceFunctionalByStateId(stateId)));
  response().then((result) => {
    e.sender.send('Component:getMultipleUsedResourceComponentListByStateOK', result);
  });
};

/**
 * Get component types
 */
const getAllComponentTypes = (e) => {
  const response = getComponentService().getComponentTypeAll();
  response.then((result) => {
    e.sender.send('Component:getAllComponentTypesOK', result);
  });
};

/**
 * Insert Component
 */
const addComponent = (e, args) => {
  const response = getComponentService().addComponent(args);
  response.then((result) => {
    const allWindows = webContents.getAllWebContents();
    allWindows.sort((a, b) => b - a);
    allWindows.forEach((win) => {
      win.send('Component:addComponentOK', result);
    });
  });
};

/**
 * Update Component
 */
const updateComponent = (e, args) => {
  const response = getComponentService().updateComponent(args);
  response.then((result) => {
    const allWindows = webContents.getAllWebContents();
    allWindows.sort((a, b) => b - a);
    allWindows.forEach((win) => {
      win.send('Component:updateComponentOK', result);
    });
  });
};

/**
 * Delete Component
 */
const deleteComponent = (e, arg) => {
  const response = getComponentService().deleteComponentById(arg);
  response.then((result) => {
    const allWindows = webContents.getAllWebContents();
    allWindows.sort((a, b) => b - a);
    allWindows.forEach((win) => {
      win.send('Component:deleteComponentOK', result);
    });
  });
};

/**
 * Open Bulk Insert Components Page with Region ID
 */
const openBulkInsertPage = (e, arg) => {
  let bulkInsertComponentsWindow = new BrowserWindow({
    width: 1080,
    height: 720,
    webPreferences: {
      nodeIntegration: true,
      additionalArguments: [arg],
    },
    title: 'Bulk Insert Components',
  });

  bulkInsertComponentsWindow.loadFile('src/views/region/component/bulkInsert.html');

  bulkInsertComponentsWindow.on('close', () => {
    bulkInsertComponentsWindow = null;
  });
};

/**
 * Add multiple components, primarily from bulk insert page
 */
const addMultipleComponents = (e, args) => {
  const response = getComponentService().addMultipleComponents(args);
  response.then((result) => {
    const allWindows = webContents.getAllWebContents();
    allWindows.sort((a, b) => b - a);
    allWindows.forEach((win) => {
      win.send('Component:addMultipleComponentsOK', result);
    });
  });
};
