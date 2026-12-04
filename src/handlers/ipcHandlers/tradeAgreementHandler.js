/* eslint-disable */
const { ipcMain, webContents } = require('electron');

const getTradeAgreementService = () => require('../../services/tradeAgreementServices');

const handle = () => {
  ipcMain.on('Trade:getAllTradeAgreements', getAllTradeAgreements);
  ipcMain.on('Trade:getTradeAgreementsByStateId', getTradeAgreementsByStateId);
  ipcMain.on('Trade:addTradeAgreement', addTradeAgreement);
  ipcMain.on('Trade:updateTradeAgreement', updateTradeAgreement);
  ipcMain.on('Trade:deleteTradeAgreement', deleteTradeAgreement);
};
module.exports = {
  handle,
};

/**
 * Get All trade agreements
 */
const getAllTradeAgreements = (e) => {
  const response = getTradeAgreementService().getTradeAgreementAll();
  response.then((result) => {
    e.sender.send('Trade:getAllTradeAgreementsOK', result);
  }).catch((err) => {
    console.log(err);
  });
};

/**
 * Get All trade agreements by state id
 */
const getTradeAgreementsByStateId = (e, arg) => {
  const response = getTradeAgreementService().getTradeAgreementByStateId(arg);
  response.then((result) => {
    e.sender.send('Trade:getTradeAgreementsByStateIdOK', result);
  }).catch((err) => {
    console.log(err);
  });
};

/**
 * Insert a trade agreement
 */
const addTradeAgreement = (e, args) => {
  const response = getTradeAgreementService().addTradeAgreement(args);
  response.then((result) => {
    const allWindows = webContents.getAllWebContents();
    allWindows.sort((a, b) => b - a);
    allWindows.forEach((win) => {
      win.send('Trade:addTradeAgreementOK', result);
    });
  }).catch((err) => {
    console.log(err);
  });
};

/**
 * Update an existing trade agreement
 */
const updateTradeAgreement = (e, args) => {
  const response = getTradeAgreementService().updateTradeAgreement(args);
  response.then((result) => {
    const allWindows = webContents.getAllWebContents();
    allWindows.sort((a, b) => b - a);
    allWindows.forEach((win) => {
      win.send('Trade:updateTradeAgreementOK', result);
    });
  }).catch((err) => {
    console.log(err);
  });
};

/**
 * Deletes an existing trade agreement.
 * @param {*} e
 * @param {Number} arg must be an integer.
 */
const deleteTradeAgreement = (e, arg) => {
  const response = getTradeAgreementService().deleteTradeAgreementById(arg);
  response.then((result) => {
    const allWindows = webContents.getAllWebContents();
    allWindows.sort((a, b) => b - a);
    allWindows.forEach((win) => {
      win.send('Trade:deleteTradeAgreementOK', result);
    });
  })
    .catch((err) => console.error(err));
};
