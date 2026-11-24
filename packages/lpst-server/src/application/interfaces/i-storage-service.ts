import type { Readable } from 'node:stream';

export interface StoredFile {
  body?: Readable;
  contentLength?: number;
  contentRange?: string;
  etag?: string;
  lastModified?: Date;
}

export interface IStorageService {
  uploadFile: (key: string, buffer: Buffer, contentType: string) => Promise<string>;
  deleteFile: (key: string) => Promise<void>;
  getSignedUrl: (key: string, expiresIn?: number) => Promise<string>;
  getFile: (
    key: string,
    options: {
      head: boolean;
      range?: string;
      signal?: AbortSignal;
    }
  ) => Promise<StoredFile>;
}
