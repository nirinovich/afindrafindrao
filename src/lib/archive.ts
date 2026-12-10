import { unzipSync } from 'fflate';
import { normalizeEntryPath } from './shares';

export const MAX_FILE_SIZE = 25 * 1024 * 1024; // 25MB compressed upload ceiling
export const MAX_ZIP_ENTRIES = 1000;
export const MAX_ZIP_ENTRY_SIZE = 50 * 1024 * 1024; // per-entry uncompressed
export const MAX_ZIP_TOTAL_UNCOMPRESSED = 100 * 1024 * 1024; // whole archive uncompressed

export interface ProcessedFiles {
  isValid: boolean;
  errorCode?: string;
  errorMessage?: string;
  fileCount: number;
  hasIndexHtml?: boolean;
  isPdf?: boolean;
  files: Record<string, Uint8Array>;
}

function invalid(errorCode: string, errorMessage: string, fileCount = 0): ProcessedFiles {
  return { isValid: false, errorCode, errorMessage, fileCount, files: {} };
}

export async function processUploadFile(file: File): Promise<ProcessedFiles> {
  const fileName = file.name.toLowerCase();

  // 1. Validate file size ceiling (< 25MB, compressed)
  if (file.size > MAX_FILE_SIZE) {
    return invalid(
      'FILE_TOO_LARGE',
      'The file exceeds the maximum allowed size of 25MB.'
    );
  }

  // 2. Detect format extension
  const isHtml = fileName.endsWith('.html') || fileName.endsWith('.htm');
  const isPdf = fileName.endsWith('.pdf');
  const isZip = fileName.endsWith('.zip');

  const arrayBuffer = await file.arrayBuffer();
  const uint8Data = new Uint8Array(arrayBuffer);

  const safeFileName = normalizeEntryPath(file.name) ?? 'file.bin';

  // 3. Handle general files (images, text, archives, etc.). They are served
  //    as downloads (application/octet-stream unless a safe extension maps),
  //    never based on the client-supplied MIME type.
  if (!isHtml && !isPdf && !isZip) {
    return {
      isValid: true,
      fileCount: 1,
      files: {
        [safeFileName]: uint8Data,
      },
    };
  }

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
        [safeFileName]: uint8Data,
      },
    };
  }

  // 5. Handle ZIP archive decompression, with hard caps enforced during
  //    the filter pass (before an entry is inflated into memory) and
  //    re-checked against actual decompressed lengths afterwards.
  try {
    let entryCount = 0;
    let declaredTotal = 0;
    let exceededCode: string | null = null;

    const unzipped = unzipSync(uint8Data, {
      filter: (f) => {
        if (exceededCode) return false;
        entryCount += 1;
        if (entryCount > MAX_ZIP_ENTRIES) {
          exceededCode = 'TOO_MANY_FILES';
          return false;
        }
        if (f.originalSize > MAX_ZIP_ENTRY_SIZE) {
          exceededCode = 'FILE_TOO_LARGE';
          return false;
        }
        declaredTotal += f.originalSize;
        if (declaredTotal > MAX_ZIP_TOTAL_UNCOMPRESSED) {
          exceededCode = 'ARCHIVE_TOO_LARGE';
          return false;
        }
        return true;
      },
    });

    if (exceededCode === 'TOO_MANY_FILES') {
      return invalid(
        'TOO_MANY_FILES',
        `The zip archive contains more than ${MAX_ZIP_ENTRIES} files.`
      );
    }
    if (exceededCode) {
      return invalid(
        exceededCode,
        'The zip archive decompresses to more than the maximum allowed size.'
      );
    }

    // Filter out OS artifacts and directory entries
    const validKeys = Object.keys(unzipped).filter((key) => {
      if (key.endsWith('/')) return false; // directory entry
      if (key.startsWith('__MACOSX/')) return false;
      if (key.includes('/.DS_Store') || key === '.DS_Store') return false;
      return true;
    });

    if (validKeys.length === 0) {
      return invalid('EMPTY_ARCHIVE', 'The zip archive is empty or contains no valid files.');
    }

    // Normalize every entry path (backslashes -> slashes, collapse `.`/`//`,
    // canonicalize a root INDEX.HTML). Any traversal segment rejects the upload.
    const normalizedByKey = new Map<string, string>();
    for (const key of validKeys) {
      const normalized = normalizeEntryPath(key);
      if (!normalized) {
        return invalid(
          'INVALID_PATH',
          'The zip archive contains an unsafe file path.',
          validKeys.length
        );
      }
      normalizedByKey.set(key, normalized);
    }

    // Detect and strip redundant top-level wrapper folder (ADR 0002)
    // Check if every normalized key shares the exact same first directory prefix
    const normalizedKeys = Array.from(normalizedByKey.values());
    const firstSlashIndices = normalizedKeys.map((k) => k.indexOf('/'));
    const allHaveSlash = firstSlashIndices.every((idx) => idx > 0);

    let prefixToStrip = '';
    if (allHaveSlash) {
      const candidate = normalizedKeys[0].slice(0, firstSlashIndices[0] + 1);
      const allSharePrefix = normalizedKeys.every((k) => k.startsWith(candidate));
      if (allSharePrefix) {
        prefixToStrip = candidate;
      }
    }

    const normalizedFiles: Record<string, Uint8Array> = {};
    let actualTotal = 0;
    for (const key of validKeys) {
      const normalizedPath = normalizedByKey.get(key)!;
      const finalPath = prefixToStrip ? normalizedPath.slice(prefixToStrip.length) : normalizedPath;
      // Re-canonicalize after wrapper stripping (wrapped INDEX.HTML -> index.html)
      const canonical = normalizeEntryPath(finalPath) ?? finalPath;
      actualTotal += unzipped[key].length;
      if (actualTotal > MAX_ZIP_TOTAL_UNCOMPRESSED || unzipped[key].length > MAX_ZIP_ENTRY_SIZE) {
        return invalid(
          'ARCHIVE_TOO_LARGE',
          'The zip archive decompresses to more than the maximum allowed size.'
        );
      }
      normalizedFiles[canonical] = unzipped[key];
    }

    // Verify index.html presence in root (canonicalized above)
    const hasIndexHtml = Object.prototype.hasOwnProperty.call(normalizedFiles, 'index.html');

    if (!hasIndexHtml) {
      return invalid(
        'MISSING_INDEX_HTML',
        'The zip archive must contain an index.html file at its root.',
        Object.keys(normalizedFiles).length
      );
    }

    return {
      isValid: true,
      fileCount: Object.keys(normalizedFiles).length,
      hasIndexHtml: true,
      files: normalizedFiles,
    };
  } catch (err: any) {
    return invalid(
      'CORRUPTED_ARCHIVE',
      'Failed to decompress the zip archive. File may be corrupted.'
    );
  }
}
