export class PdrbError extends Error {
  public readonly code: string;
  public readonly userMessage: string;

  constructor(code: string, userMessage: string, technicalMessage?: string) {
    super(technicalMessage ?? userMessage);
    this.name = this.constructor.name;
    this.code = code;
    this.userMessage = userMessage;
  }
}

export class InvalidFileSignatureError extends PdrbError {
  constructor(detail?: string) {
    super(
      'INVALID_FILE_SIGNATURE',
      'Isi file tidak sesuai format Excel (.xlsx) atau CSV UTF-8 yang valid.',
      detail
    );
  }
}

export class FileLimitExceededError extends PdrbError {
  constructor(detail?: string) {
    super(
      'FILE_LIMIT_EXCEEDED',
      'File melebihi batas aman browser (maks. 10 MB, 50.000 baris/sheet, 10 sheet, atau isi ZIP > 100 MB).',
      detail
    );
  }
}

export class BaseYearMismatchError extends PdrbError {
  public readonly baseYears: number[];

  constructor(baseYears: number[]) {
    super(
      'BASE_YEAR_MISMATCH',
      `Data mencampur beberapa tahun dasar ADHK (${baseYears.join(', ')}). Pisahkan atau gunakan Numerical Lab → Linking Tahun Dasar.`
    );
    this.baseYears = baseYears;
  }
}

export class InsufficientDataPointsError extends PdrbError {
  public readonly required: number;
  public readonly actual: number;

  constructor(required: number, actual: number, modelName?: string) {
    super(
      'INSUFFICIENT_DATA_POINTS',
      `Minimal butuh ${required} periode data${modelName ? ` untuk ${modelName}` : ''} (tersedia ${actual}).`
    );
    this.required = required;
    this.actual = actual;
  }
}

export class SingularMatrixError extends PdrbError {
  constructor(detail?: string) {
    super(
      'SINGULAR_MATRIX',
      'Data terlalu seragam (matriks normal singular) untuk model ini.',
      detail
    );
  }
}

export class DuplicateActivePeriodError extends PdrbError {
  public readonly keys: string[];

  constructor(keys: string[]) {
    super(
      'DUPLICATE_ACTIVE_PERIOD',
      `Ditemukan ${keys.length} kunci sektor-periode duplikat. Pilih resolusi di panel audit sebelum menyimpan.`
    );
    this.keys = keys;
  }
}

export class UnclassifiedRowError extends PdrbError {
  public readonly count: number;

  constructor(count: number) {
    super(
      'UNCLASSIFIED_ROW',
      `Terdapat ${count} baris yang belum terpetakan ke katalog KBLI. Petakan manual atau kecualikan di panel "Perlu Ditinjau".`
    );
    this.count = count;
  }
}

export class DerivationInputError extends PdrbError {
  constructor(reason: string) {
    super('DERIVATION_INPUT', reason);
  }
}

export class StorageQuotaExceededError extends PdrbError {
  constructor(detail?: string) {
    super(
      'STORAGE_QUOTA_EXCEEDED',
      'Penyimpanan lokal browser (IndexedDB) penuh atau dibatasi mode privat. Hapus versi lama atau gunakan mode sesi sementara.',
      detail
    );
  }
}

export class WorkerCrashError extends PdrbError {
  constructor(detail?: string) {
    super(
      'WORKER_CRASH',
      'Proses latar belakang (Web Worker) terhenti. Coba ulangi dengan file yang lebih kecil.',
      detail
    );
  }
}
