export type AppStatus = 'idle' | 'uploaded' | 'processing' | 'complete' | 'cancelled' | 'error';

export interface UploadResult {
  sessionId: string;
  rowCount: number;
}

export interface Progress {
  processed: number;
  total: number;
  errors: number;
}

export interface ResultRow {
  imageId: string;
  imageUrl: string;
  groundTruthLabel: string;
  attributes: string;
}
