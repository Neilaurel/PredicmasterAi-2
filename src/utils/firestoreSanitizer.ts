/**
 * Firestore doesn't support nested arrays (e.g., number[][]) or undefined values.
 * This utility provides recursive functions to safely serialize nested arrays as JSON strings
 * and deserialize them back upon retrieval.
 */

export function sanitizeForFirestore(val: any): any {
  if (val === undefined || val === null) {
    return null;
  }

  if (Array.isArray(val)) {
    // Check if this is a nested array (multi-dimensional array, like number[][])
    if (val.some(item => Array.isArray(item))) {
      return JSON.stringify(val);
    }
    // Otherwise, it's a 1D array. Sanitize its elements.
    return val.map(item => sanitizeForFirestore(item));
  }

  if (typeof val === 'object') {
    // Handle Date objects if any exist
    if (val instanceof Date) {
      return val.toISOString();
    }
    
    const cleaned: any = {};
    for (const key in val) {
      if (Object.prototype.hasOwnProperty.call(val, key)) {
        const v = val[key];
        if (v !== undefined) {
          cleaned[key] = sanitizeForFirestore(v);
        }
      }
    }
    return cleaned;
  }

  return val;
}

export function restoreFromFirestore(val: any): any {
  if (val === null || val === undefined) {
    return val;
  }

  if (typeof val === 'string') {
    const trimmed = val.trim();
    // Check if the string looks like a JSON-serialized 2D/nested array
    if (trimmed.startsWith('[[') && trimmed.endsWith(']]')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed) && parsed.some(item => Array.isArray(item))) {
          return parsed.map(item => restoreFromFirestore(item));
        }
      } catch (e) {
        // Fallback to original string if JSON parsing fails
      }
    }
    return val;
  }

  if (Array.isArray(val)) {
    return val.map(item => restoreFromFirestore(item));
  }

  if (typeof val === 'object') {
    const restored: any = {};
    for (const key in val) {
      if (Object.prototype.hasOwnProperty.call(val, key)) {
        restored[key] = restoreFromFirestore(val[key]);
      }
    }
    return restored;
  }

  return val;
}
