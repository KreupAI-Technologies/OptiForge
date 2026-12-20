import { BadRequestException } from '@nestjs/common';
import { extname } from 'path';

export const documentFileFilter = (req: any, file: any, callback: any) => {
    const allowedExtensions = ['.pdf', '.doc', '.docx', '.xls', '.xlsx', '.png', '.jpg', '.jpeg'];
    const allowedMimeTypes = [
        'application/pdf',
        'application/msword',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'application/vnd.ms-excel',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'image/png',
        'image/jpeg',
    ];

    const ext = extname(file.originalname).toLowerCase();

    if (!allowedExtensions.includes(ext)) {
        return callback(new BadRequestException(`File extension ${ext} is not allowed`), false);
    }

    if (!allowedMimeTypes.includes(file.mimetype)) {
        return callback(new BadRequestException(`MIME type ${file.mimetype} is not allowed`), false);
    }

    callback(null, true);
};

/**
 * Multer limits for an upload route. Files are buffered in memory, so every
 * route needs a cap; ATTACHMENT_MAX_MB sets the per-file size (default 25 MB).
 */
export function uploadLimits(files = 1): { fileSize: number; files: number } {
    return { fileSize: (Number(process.env.ATTACHMENT_MAX_MB) || 25) * 1024 * 1024, files };
}
