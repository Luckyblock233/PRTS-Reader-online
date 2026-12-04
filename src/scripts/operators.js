import { initOperatorLibrary } from '../../reader/operator-library.js';
import { initFigureViewer } from '../../reader/figure-viewer.js';
import { readData } from '../../reader/static-data.js';
import { sitePath } from '../lib/routes.js';

initOperatorLibrary(
  () => readData('data/catalog.json'),
  (id, index) => location.assign(sitePath(`reader/#${id}/${index}`)),
  { standalone: true, openImage: initFigureViewer() },
);
