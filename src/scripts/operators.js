import { initOperatorLibrary } from '../../reader/operator-library.js';
import { initFigureViewer } from '../../reader/figure-viewer.js';
import { readData } from '../../reader/static-data.js';
import { initRecordReader } from '../../reader/record-reader.js';
import { sitePath } from '../lib/routes.js';

const openImage = initFigureViewer();
const recordReader = initRecordReader();
window.addEventListener('popstate', recordReader.restoreHistory);

initOperatorLibrary(
  () => readData('data/catalog.json'),
  (id, index) => location.assign(sitePath(`reader/#${id}/${index}`)),
  { standalone: true, openImage, readRecord: recordReader.open },
);
