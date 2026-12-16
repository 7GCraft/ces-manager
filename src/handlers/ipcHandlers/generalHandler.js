/* eslint-disable */
const { BrowserWindow, dialog, ipcMain } = require('electron');
const { getDatabasePath } = require('../../repository/DbContext');
const { exportPlayerSnapshot } = require('../../services/playerSnapshotServices');

const getGeneralService = () => require('../../services/generalServices');

const handle = () => {
  ipcMain.on('General:advancingSeason', advanceSeason);
  ipcMain.on('General:getCurrentSeason', getCurrentSeason);
  ipcMain.on('General:getFormula', getFormula);
  ipcMain.handle('General:exportPlayerSnapshot', savePlayerSnapshot);
};
module.exports = {
  handle,
};

const advanceSeason = (e) => {
  const response = getGeneralService().advanceSeason();
  response.then((result) => {
    e.sender.send('General:advancingSeasonOK', result);
  })
    .catch((error) => {
      console.error(error);
      e.sender.send('General:advancingSeasonOK', false);
    });
};

const getCurrentSeason = (e) => {
  const response = getGeneralService().getCurrentSeason();
  response.then((result) => {
    e.sender.send('General:getCurrentSeasonOK', result);
  })
    .catch((error) => {
      console.error(error);
      e.sender.send('General:getCurrentSeasonOK', null);
    });
};

const getFormula = (e, formulaName) => {
  const response = getGeneralService().getFormula(formulaName);
  response.then((result) => {
    e.sender.send('General:getFormulaOK', result);
  })
    .catch((error) => {
      console.error(error);
      e.sender.send('General:getFormulaError', null);
    });
};

const savePlayerSnapshot = async (event) => {
  try {
    const options = {
      title: 'Export Player Snapshot',
      defaultPath: 'snapshot.json',
      filters: [{ name: 'JSON snapshot', extensions: ['json'] }],
    };
    const window = BrowserWindow.fromWebContents(event.sender);
    const { canceled, filePath } = await (window
      ? dialog.showSaveDialog(window, options)
      : dialog.showSaveDialog(options));
    if (canceled || !filePath) return { canceled: true };

    const warnings = await exportPlayerSnapshot(getDatabasePath(), filePath);
    return { filePath, warnings };
  } catch (error) {
    return { error: error.message };
  }
};
