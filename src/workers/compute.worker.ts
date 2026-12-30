import * as Comlink from 'comlink';
import { analyzeUploadedFile } from '../core/ingestion';
import { forecastHoltGrid, forecastRegression } from '../core/numerical';

const workerApi = {
  analyzeUploadedFile,
  forecastHoltGrid,
  forecastRegression,
};

export type ComputeWorkerApi = typeof workerApi;

Comlink.expose(workerApi);
