import fs from 'fs';
import path from 'path';
import multer from 'multer';
import { v4 as uuidv4 } from 'uuid';
import { fileURLToPath } from 'url';
import env from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const UPLOADS_ROOT = path.resolve(__dirname, '../../uploads');

export function ensureUploadDirs() {
  for (const sub of ['avatars', 'resources', 'chat']) {
    const dir = path.join(UPLOADS_ROOT, sub);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }
}

const IMAGE_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);

const RESOURCE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'application/pdf',
  'text/plain',
  'text/markdown',
  'text/csv',
  'application/json',
  'application/zip',
  'application/x-zip-compressed',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
]);

const ALLOWED_EXTENSIONS = new Set([
  '.jpg',
  '.jpeg',
  '.png',
  '.webp',
  '.gif',
  '.pdf',
  '.txt',
  '.md',
  '.csv',
  '.json',
  '.zip',
  '.doc',
  '.docx',
  '.xls',
  '.xlsx',
  '.ppt',
  '.pptx',
]);

function createDiskStorage(subdir) {
  return multer.diskStorage({
    destination(_req, _file, cb) {
      ensureUploadDirs();
      cb(null, path.join(UPLOADS_ROOT, subdir));
    },
    filename(_req, file, cb) {
      const ext = path.extname(file.originalname || '').toLowerCase();
      const safeExt = ALLOWED_EXTENSIONS.has(ext) ? ext : '';
      cb(null, `${uuidv4()}${safeExt}`);
    },
  });
}

export const uploadAvatar = multer({
  storage: createDiskStorage('avatars'),
  limits: { fileSize: 3 * 1024 * 1024 },
  fileFilter(_req, file, cb) {
    if (!IMAGE_MIME_TYPES.has(file.mimetype)) {
      return cb(new ApiError(400, 'Avatar must be a PNG, JPEG, WebP, or GIF image.'));
    }
    cb(null, true);
  },
});

export function createResourceUploader(subdir = 'resources') {
  return multer({
    storage: createDiskStorage(subdir),
    limits: { fileSize: env.maxFileSizeMb * 1024 * 1024 },
    fileFilter(_req, file, cb) {
      const ext = path.extname(file.originalname || '').toLowerCase();
      if (!RESOURCE_MIME_TYPES.has(file.mimetype) && !ALLOWED_EXTENSIONS.has(ext)) {
        return cb(
          new ApiError(
            400,
            'Unsupported file type. Allowed: images, PDF, Office docs, TXT, MD, CSV, JSON, ZIP.'
          )
        );
      }
      if (!ALLOWED_EXTENSIONS.has(ext)) {
        return cb(new ApiError(400, 'File extension is not permitted.'));
      }
      cb(null, true);
    },
  });
}

export const uploadResourceFile = createResourceUploader('resources');
export const uploadChatFile = createResourceUploader('chat');
