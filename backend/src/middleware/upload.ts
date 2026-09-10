import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import multer from 'multer';
import { env } from '../config/env';
import { ApiError } from '../utils/ApiError';

/**
 * Extensions are checked alongside the MIME type. Browsers can be inconsistent
 * about MIME types for `.doc`/`.zip`, and checking both stops a `.exe` that
 * claims to be `image/png`.
 */
export const ALLOWED_EXTENSIONS = [
  '.pdf',
  '.doc',
  '.docx',
  '.txt',
  '.png',
  '.jpg',
  '.jpeg',
  '.zip',
] as const;

export const ALLOWED_MIME_TYPES = [
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/plain',
  'image/png',
  'image/jpeg',
  'application/zip',
  'application/x-zip-compressed',
  'multipart/x-zip',
  'application/octet-stream',
] as const;

export function ensureUploadDir(): string {
  if (!fs.existsSync(env.uploadDir)) {
    fs.mkdirSync(env.uploadDir, { recursive: true });
  }
  return env.uploadDir;
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, ensureUploadDir());
  },
  filename: (_req, file, cb) => {
    // Stored names are random so uploads cannot collide or be guessed, and the
    // original name never touches the filesystem path.
    const extension = path.extname(file.originalname).toLowerCase();
    const storedName = `${Date.now()}-${crypto.randomBytes(12).toString('hex')}${extension}`;
    cb(null, storedName);
  },
});

function fileFilter(
  _req: Express.Request,
  file: Express.Multer.File,
  cb: multer.FileFilterCallback,
): void {
  const extension = path.extname(file.originalname).toLowerCase();

  if (!(ALLOWED_EXTENSIONS as readonly string[]).includes(extension)) {
    cb(ApiError.badRequest(`File type "${extension || 'unknown'}" is not allowed`));
    return;
  }
  if (!(ALLOWED_MIME_TYPES as readonly string[]).includes(file.mimetype)) {
    cb(ApiError.badRequest(`Content type "${file.mimetype}" is not allowed`));
    return;
  }
  cb(null, true);
}

export const uploadSingleFile = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: env.MAX_FILE_SIZE,
    files: 1,
  },
}).single('file');
