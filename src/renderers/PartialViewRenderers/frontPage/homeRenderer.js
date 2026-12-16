/* global $, ipcRenderer, window, document, Blob */

function getCurrentSeason() {
  ipcRenderer.once('General:getCurrentSeasonOK', (event, season) => {
    if (season === null) {
      $('#currentSeasonWrapper').hide();
      $('#nextSeasonMessage').append('<div class="alert alert-danger">Something went wrong when retrieving current season</div>');
    } else {
      $('#currentSeasonWrapper').show();
      $('#lblCurrentSeason').text(season.season);
      $('#lblCurrentYear').text(season.year);
    }
  });
  ipcRenderer.send('General:getCurrentSeason');
}

function bindNextSeason() {
  $('#btnNextSeason').on('click', () => {
    ipcRenderer.once('General:advancingSeasonOK', (event, result) => {
      $('#mdlAdvanceSeason').modal('hide');
      if (result !== false) {
        const [fileName, data] = result;
        const blob = new Blob([data], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
        const link = document.createElement('a');
        link.href = window.URL.createObjectURL(blob);
        link.download = fileName;
        link.click();
        link.remove();
        $('#nextSeasonMessage').append('<div class="alert alert-success alert-dismissible"><a href="#" class="close" data-dismiss="alert" aria-label="close">&times;</a>Successfully advanced to next season</div>');
      } else {
        $('#nextSeasonMessage').append('<div class="alert alert-danger alert-dismissible"><a href="#" class="close" data-dismiss="alert" aria-label="close">&times;</a>Something went wrong when advancing season</div>');
      }
      getCurrentSeason();
    });
    ipcRenderer.send('General:advancingSeason');
  });
}

function bindPlayerSnapshotExport() {
  const button = $('#btnExportPlayerSnapshot');
  const message = $('#playerSnapshotMessage');

  button.on('click', async () => {
    button.prop('disabled', true);
    message.empty();
    try {
      const result = await ipcRenderer.invoke('General:exportPlayerSnapshot');
      if (result.canceled) return;
      if (result.error) throw new Error(result.error);

      message.append($('<div>').addClass('alert alert-success').text(`Player snapshot saved to ${result.filePath}`));
      if (result.warnings.length) {
        const details = $('<details>').addClass('alert alert-warning');
        const count = result.warnings.length;
        details.append($('<summary>').text(`${count} export ${count === 1 ? 'warning' : 'warnings'}`));
        const list = $('<ul>').addClass('mb-0');
        result.warnings.forEach((warning) => list.append($('<li>').text(warning)));
        message.append(details.append(list));
      }
    } catch (error) {
      message.append($('<div>').addClass('alert alert-danger').text(`Could not export the player snapshot: ${error.message}`));
    } finally {
      button.prop('disabled', false);
    }
  });
}

$(() => {
  getCurrentSeason();
  bindNextSeason();
  bindPlayerSnapshotExport();
});
