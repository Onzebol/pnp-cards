import { exportImagesToZip, type ExportImagesInput } from './exportImagesZip';
import { serveTask } from './serveTask';

export type { ExportImageItem, ExportImagesInput } from './exportImagesZip';

serveTask<ExportImagesInput>(exportImagesToZip);
