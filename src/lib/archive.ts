import { unzipSync } from 'fflate';

export const MAX_FILE_SIZE = 25 * 1024 * 1024; // 25MB

export interface ProcessedFiles {
  isValid: boolean;
  errorCode?: string;
  errorMessage?: string;
  fileCount: number;
  hasIndexHtml?: boolean;
  isPdf?: boolean;
  files: Record<string, Uint8Array>;
}

export async function processUploadFile(file: File): Promise<ProcessedFiles> {
  const fileName = file.name.toLowerCase();

  // 1. Validate file size ceiling (< 25MB)
  if (file.size > MAX_FILE_SIZE) {
    return {
      isValid: false,
      errorCode: 'FILE_TOO_LARGE',
      errorMessage: 'The file exceeds the maximum allowed size of 25MB.',
      fileCount: 0,
      files: {},
    };
  }

  // 2. Validate format extension
  const isHtml = fileName.endsWith('.html') || fileName.endsWith('.htm');
  const isPdf = fileName.endsWith('.pdf');
  const isZip = fileName.endsWith('.zip');

  if (!isHtml && !isPdf && !isZip) {
    return {
      isValid: false,
      errorCode: 'UNSUPPORTED_FORMAT',
      errorMessage: 'Unsupported format. Please upload a .zip archive, .html file, or .pdf document.',
      fileCount: 0,
      files: {},
    };
  }

  const arrayBuffer = await file.arrayBuffer();
  const uint8Data = new Uint8Array(arrayBuffer);

  // 3. Handle single HTML document
  if (isHtml) {
    return {
      isValid: true,
      fileCount: 1,
      hasIndexHtml: true,
      files: {
        'index.html': uint8Data,
      },
    };
  }

  // 4. Handle single PDF document
  if (isPdf) {
    return {
      isValid: true,
      fileCount: 1,
      isPdf: true,
      files: {
        [file.name]: uint8Data,
      },
    };
  }

  // 5. Handle ZIP archive decompression
  try {
    const unzipped = unzipSync(uint8Data);
    const rawKeys = Object.keys(unzipped);

    // Filter out OS artifacts and directory entries
    const validKeys = rawKeys.filter((key) => {
      if (key.endsWith('/')) return false; // directory entry
      if (key.startsWith('__MACOSX/')) return false;
      if (key.includes('/.DS_Store') || key === '.DS_Store') return false;
      return true;
    });

    if (validKeys.length === 0) {
      return {
        isValid: false,
        errorCode: 'EMPTY_ARCHIVE',
        errorMessage: 'The zip archive is empty or contains no valid files.',
        fileCount: 0,
        files: {},
      };
    }

    // Detect and strip redundant top-level wrapper folder (ADR 0002)
    // Check if every valid key shares the exact same first directory prefix
    const firstSlashIndices = validKeys.map((k) => k.indexOf('/'));
    const allHaveSlash = firstSlashIndices.every((idx) => idx > 0);

    let prefixToStrip = '';
    if (allHaveSlash) {
      const candidate = validKeys[0].slice(0, firstSlashIndices[0] + 1);
      const allSharePrefix = validKeys.every((k) => k.startsWith(candidate));
      if (allSharePrefix) {
        prefixToStrip = candidate;
      }
    }

    const normalizedFiles: Record<string, Uint8Array> = {};
    for (const key of validKeys) {
      const normalizedPath = prefixToStrip ? key.slice(prefixToStrip.length) : key;
      normalizedFiles[normalizedPath] = unzipped[key];
    }

    // Verify index.html presence in root
    const hasIndexHtml = Object.keys(normalizedFiles).some(
      (k) => k.toLowerCase() === 'index.html'
    );

    if (!hasIndexHtml) {
      return {
        isValid: false,
        errorCode: 'MISSING_INDEX_HTML',
        errorMessage: 'The zip archive must contain an index.html file at its root.',
        fileCount: Object.keys(normalizedFiles).length,
        files: {},
      };
    }

    return {
      isValid: true,
      fileCount: Object.keys(normalizedFiles).length,
      hasIndexHtml: true,
      files: normalizedFiles,
    };
  } catch (err: any) {
    return {
      isValid: false,
      errorCode: 'CORRUPTED_ARCHIVE',
      errorMessage: 'Failed to decompress the zip archive. File may be corrupted.',
      fileCount: 0,
      files: {},
    };
  }
}
