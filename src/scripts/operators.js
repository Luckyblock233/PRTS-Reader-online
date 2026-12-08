import { initOperatorLibrary } from '../../reader/operator-library.js';
import { initFigureViewer } from '../../reader/figure-viewer.js';
import { readData } from '../../reader/static-data.js';
import { initRecordReader } from '../../reader/record-reader.js';
import { sitePath } from '../lib/routes.js';

const openImage = initFigureViewer();
let catalogRequest;
function getCatalog() {
  catalogRequest ??= readData('data/catalog.json').catch((error) => {
    catalogRequest = undefined;
    throw error;
  });
  return catalogRequest;
}
const recordReader = initRecordReader({ openImage, getCatalog });
window.addEventListener('popstate', recordReader.restoreHistory);

initOperatorLibrary(
  getCatalog,
  (id, index) => location.assign(sitePath(`reader/#${id}/${index}`)),
  { standalone: true, openImage, readRecord: recordReader.open },
);
