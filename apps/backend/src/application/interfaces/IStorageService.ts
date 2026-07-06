export interface IStorageService {
  uploadFile(key: string, buffer: Buffer, contentType: string): Promise<string>;
  deleteFile(key: string): Promise<void>;
  getSignedUrl(key: string, expiresIn?: number): Promise<string>;
}
