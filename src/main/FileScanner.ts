import * as fs from 'fs';
import * as path from 'path';
import { ScanResults, ScanError } from '../types';

/**
 * FileScanner handles scanning and parsing JSON, JSONL, DynamoDB JSON, and CSV files from source data folders,
 * analyzing their schema, and preparing data for database insertion.
 */
export class FileScanner {
  private scanResults: ScanResults | null = null;
  private errors: ScanError[] = [];

  /**
   * Recursively find all JSON, JSONL, DynamoDB JSON, and CSV files in a directory
   */
  async findFiles(dirPath: string): Promise<string[]> {
    const files: string[] = [];

    const scanDirectory = async (currentPath: string): Promise<void> => {
      try {
        const items = fs.readdirSync(currentPath);

        for (const item of items) {
          const itemPath = path.join(currentPath, item);
          const stats = fs.statSync(itemPath);

          if (stats.isDirectory()) {
            // Skip hidden directories and common non-data directories
            if (!item.startsWith('.') &&
              !['node_modules', 'dist', 'build', 'target'].includes(item.toLowerCase())) {
              await scanDirectory(itemPath);
            }
          } else if (stats.isFile()) {
            const ext = path.extname(item).toLowerCase();
            if (ext === '.json' || ext === '.jsonl' || ext === '.jsonddb' || ext === '.csv') {
              files.push(itemPath);
            }
          }
        }
      } catch (error) {
        this.errors.push({
          file: currentPath,
          error: `Failed to read directory: ${(error as Error).message}`
        });
      }
    };

    await scanDirectory(dirPath);
    return files;
  }

  /**
   * Parse a file and return its contents as an array
   * Supports different file formats based on extension
   */
  async parseFile(filePath: string): Promise<any[]> {
    try {
      if (!fs.existsSync(filePath)) {
        throw new Error('File does not exist');
      }

      // Extract file extension
      const extension = path.extname(filePath).toLowerCase();
      
      // Use switch statement to delegate to the appropriate parser based on extension
      switch (extension) {
        case '.jsonl':
          return this.parseJsonLFile(filePath);
        case '.json':
          return this.parseJsonFile(filePath);
        case '.jsonddb':
          return this.parseDynamoDBJsonFile(filePath);
        case '.csv':
          return this.parseCsvFile(filePath);
        default:
          throw new Error(`Unsupported file extension: ${extension}`);
      }
    } catch (error) {
      throw new Error(`Failed to parse file ${filePath}: ${(error as Error).message}`);
    }
  }

  /**
   * Parse file contents supplied as a string (e.g., downloaded from S3)
   */
  async parseVirtualFile(filePath: string, content: string): Promise<any[]> {
    try {
      const extension = path.extname(filePath).toLowerCase();

      switch (extension) {
        case '.jsonl':
          return this.parseJsonLContent(filePath, content);
        case '.json':
          return this.parseJsonContent(filePath, content);
        case '.jsonddb':
          return this.parseDynamoDBJsonContent(filePath, content);
        case '.csv':
          return this.parseCsvContent(filePath, content);
        default:
          throw new Error(`Unsupported file extension: ${extension}`);
      }
    } catch (error) {
      throw new Error(`Failed to parse virtual file ${filePath}: ${(error as Error).message}`);
    }
  }

  /**
   * Parse a JSON file and return its contents as an array
   */
  private async parseJsonFile(filePath: string): Promise<any[]> {
    try {
      if (!fs.existsSync(filePath)) {
        throw new Error('File does not exist');
      }

      const fileContent = fs.readFileSync(filePath, 'utf8');
      return this.parseJsonContent(filePath, fileContent);
    } catch (error) {
      throw new Error(`Failed to parse JSON file ${filePath}: ${(error as Error).message}`);
    }
  }

  /**
   * Parse a JSONL file and return its contents as an array
   * Each line in a JSONL file is a separate JSON object
   */
  private async parseJsonLFile(filePath: string): Promise<any[]> {
    try {
      if (!fs.existsSync(filePath)) {
        throw new Error('File does not exist');
      }

      const readline = require('readline');
      const fileStream = fs.createReadStream(filePath, { encoding: 'utf8' });
      const rl = readline.createInterface({
        input: fileStream,
        crlfDelay: Infinity
      });

      const validObjects: any[] = [];
      let lineNumber = 0;

      for await (const line of rl) {
        lineNumber++;
        
        // Skip empty lines
        if (!line.trim()) continue;
        
        try {
          // Parse each line as a separate JSON object
          const parsedData = JSON.parse(line);
          
          if (typeof parsedData === 'object' && parsedData !== null && !Array.isArray(parsedData)) {
            // Flatten nested objects to some degree
            const flattenedItem = this.flattenObject(parsedData);
            validObjects.push(flattenedItem);
          } else {
            // Skip non-object items but don't fail the entire file
            // Only log warning in non-test environments
            if (process.env['NODE_ENV'] !== 'test') {
              console.warn(`Skipping non-object item at line ${lineNumber} in file ${filePath}`);
            }
          }
        } catch (parseError) {
          // Log the error but continue processing other lines
          if (process.env['NODE_ENV'] !== 'test') {
            console.warn(`Error parsing line ${lineNumber} in JSONL file ${filePath}: ${(parseError as Error).message}`);
          }
        }
      }

      if (validObjects.length === 0) {
        throw new Error('No valid JSON objects found in JSONL file');
      }

      return validObjects;
    } catch (error) {
      throw new Error(`Failed to parse JSONL file ${filePath}: ${(error as Error).message}`);
    }
  }

  /**
   * Parse a DynamoDB JSON file and return its contents as an array
   * Each line in a DynamoDB JSON file is a separate JSON object with DynamoDB type annotations
   */
  private async parseDynamoDBJsonFile(filePath: string): Promise<any[]> {
    try {
      if (!fs.existsSync(filePath)) {
        throw new Error('File does not exist');
      }

      const readline = require('readline');
      const fileStream = fs.createReadStream(filePath, { encoding: 'utf8' });
      const rl = readline.createInterface({
        input: fileStream,
        crlfDelay: Infinity
      });

      const validObjects: any[] = [];
      let lineNumber = 0;

      for await (const line of rl) {
        lineNumber++;
        
        // Skip empty lines
        if (!line.trim()) continue;
        
        try {
          // Parse each line as a separate DynamoDB JSON object
          const dynamoDBJson = JSON.parse(line);
          
          // Check if this is a valid DynamoDB item format
          if (typeof dynamoDBJson === 'object' && dynamoDBJson !== null) {
            let standardItem: any;
            
            // Handle the common DynamoDB export format where items are wrapped in an "Item" field
            if (dynamoDBJson.hasOwnProperty('Item')) {
              standardItem = this.convertDynamoDBToStandardJson(dynamoDBJson.Item);
            } else {
              // Try to convert directly if not in the "Item" wrapper format
              standardItem = this.convertDynamoDBToStandardJson(dynamoDBJson);
            }
            
            // Flatten nested objects to some degree
            const flattenedItem = this.flattenObject(standardItem);
            validObjects.push(flattenedItem);
          } else {
            // Skip non-object items but don't fail the entire file
            // Only log warning in non-test environments
            if (process.env['NODE_ENV'] !== 'test') {
              console.warn(`Skipping non-object item at line ${lineNumber} in file ${filePath}`);
            }
          }
        } catch (parseError) {
          // Log the error but continue processing other lines
          if (process.env['NODE_ENV'] !== 'test') {
            console.warn(`Error parsing line ${lineNumber} in DynamoDB JSON file ${filePath}: ${(parseError as Error).message}`);
          }
        }
      }

      if (validObjects.length === 0) {
        throw new Error('No valid JSON objects found in DynamoDB JSON file');
      }

      return validObjects;
    } catch (error) {
      throw new Error(`Failed to parse DynamoDB JSON file ${filePath}: ${(error as Error).message}`);
    }
  }

  /**
   * Parse a CSV file and return its contents as an array
   * Each row in a CSV file becomes a separate object with column headers as keys
   */
  private async parseCsvFile(filePath: string): Promise<any[]> {
    try {
      if (!fs.existsSync(filePath)) {
        throw new Error('File does not exist');
      }

      const readline = require('readline');
      const fileStream = fs.createReadStream(filePath, { encoding: 'utf8' });
      const rl = readline.createInterface({
        input: fileStream,
        crlfDelay: Infinity
      });

      const validObjects: any[] = [];
      let headers: string[] = [];
      let lineNumber = 0;

      for await (const line of rl) {
        lineNumber++;
        
        // Skip empty lines
        if (!line.trim()) continue;
        
        try {
          // Parse CSV line - simple implementation that handles basic CSV format
          const values = this.parseCsvLine(line);
          
          if (lineNumber === 1) {
            // First line contains headers
            headers = values.map(header => header.trim());
            
            // Validate headers
            if (headers.length === 0) {
              throw new Error('CSV file must have at least one column header');
            }
            
            // Ensure headers are unique and valid
            const uniqueHeaders = new Set(headers);
            if (uniqueHeaders.size !== headers.length) {
              throw new Error('CSV file contains duplicate column headers');
            }
            
            continue;
          }
          
          // Skip lines that don't have the same number of values as headers
          if (values.length !== headers.length) {
            // Only log warning in non-test environments
            if (process.env['NODE_ENV'] !== 'test') {
              console.warn(`Skipping line ${lineNumber} in CSV file ${filePath}: expected ${headers.length} columns, got ${values.length}`);
            }
            continue;
          }
          
          // Create object from headers and values
          const record: any = {};
          headers.forEach((header, index) => {
            const rawValue = values[index];
            if (rawValue === undefined) {
              record[header] = null;
              return;
            }
            
            let value = rawValue.trim();
            
            // Convert empty strings to null
            if (value === '') {
              record[header] = null;
            } else {
              // Try to infer and convert data types
              record[header] = this.convertCsvValue(value);
            }
          });
          
          validObjects.push(record);
          
        } catch (parseError) {
          // Log the error but continue processing other lines
          if (process.env['NODE_ENV'] !== 'test') {
            console.warn(`Error parsing line ${lineNumber} in CSV file ${filePath}: ${(parseError as Error).message}`);
          }
        }
      }

      if (headers.length === 0) {
        throw new Error('No valid headers found in CSV file');
      }

      if (validObjects.length === 0) {
        throw new Error('No valid data rows found in CSV file');
      }

      return validObjects;
    } catch (error) {
      throw new Error(`Failed to parse CSV file ${filePath}: ${(error as Error).message}`);
    }
  }

  /**
   * Parse JSON content from a string
   */
  private parseJsonContent(filePath: string, fileContent: string): any[] {
    if (!fileContent.trim()) {
      throw new Error('File is empty');
    }

    let parsedData: any;
    try {
      parsedData = JSON.parse(fileContent);
    } catch (parseError) {
      throw new Error(`Invalid JSON format: ${(parseError as Error).message}`);
    }

    if (!Array.isArray(parsedData)) {
      if (typeof parsedData === 'object' && parsedData !== null) {
        parsedData = [parsedData];
      } else {
        throw new Error('JSON content must be an object or array of objects');
      }
    }

    const validObjects: any[] = [];
    for (let i = 0; i < parsedData.length; i++) {
      const item = parsedData[i];
      if (typeof item === 'object' && item !== null && !Array.isArray(item)) {
        const flattenedItem = this.flattenObject(item);
        validObjects.push(flattenedItem);
      } else if (process.env['NODE_ENV'] !== 'test') {
        console.warn(`Skipping non-object item at index ${i} in file ${filePath}`);
      }
    }

    if (validObjects.length === 0) {
      throw new Error('No valid JSON objects found in file');
    }

    return validObjects;
  }

  /**
   * Parse JSONL content from a string
   */
  private parseJsonLContent(filePath: string, fileContent: string): any[] {
    const validObjects: any[] = [];
    const lines = fileContent.split(/\r?\n/);

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i] ?? '';

      if (!line.trim()) {
        continue;
      }

      try {
        const parsedData = JSON.parse(line);

        if (typeof parsedData === 'object' && parsedData !== null && !Array.isArray(parsedData)) {
          const flattenedItem = this.flattenObject(parsedData);
          validObjects.push(flattenedItem);
        } else if (process.env['NODE_ENV'] !== 'test') {
          console.warn(`Skipping non-object item at line ${i + 1} in file ${filePath}`);
        }
      } catch (parseError) {
        if (process.env['NODE_ENV'] !== 'test') {
          console.warn(`Error parsing line ${i + 1} in JSONL file ${filePath}: ${(parseError as Error).message}`);
        }
      }
    }

    if (validObjects.length === 0) {
      throw new Error('No valid JSON objects found in JSONL file');
    }

    return validObjects;
  }

  /**
   * Parse DynamoDB JSON content from a string
   */
  private parseDynamoDBJsonContent(filePath: string, fileContent: string): any[] {
    const validObjects: any[] = [];
    const lines = fileContent.split(/\r?\n/);

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i] ?? '';

      if (!line.trim()) {
        continue;
      }

      try {
        const dynamoDBJson = JSON.parse(line);

        if (typeof dynamoDBJson === 'object' && dynamoDBJson !== null) {
          let standardItem: any;

          if (dynamoDBJson.hasOwnProperty('Item')) {
            standardItem = this.convertDynamoDBToStandardJson(dynamoDBJson.Item);
          } else {
            standardItem = this.convertDynamoDBToStandardJson(dynamoDBJson);
          }

          const flattenedItem = this.flattenObject(standardItem);
          validObjects.push(flattenedItem);
        } else if (process.env['NODE_ENV'] !== 'test') {
          console.warn(`Skipping non-object item at line ${i + 1} in file ${filePath}`);
        }
      } catch (parseError) {
        if (process.env['NODE_ENV'] !== 'test') {
          console.warn(`Error parsing line ${i + 1} in DynamoDB JSON file ${filePath}: ${(parseError as Error).message}`);
        }
      }
    }

    if (validObjects.length === 0) {
      throw new Error('No valid JSON objects found in DynamoDB JSON file');
    }

    return validObjects;
  }

  /**
   * Parse CSV content from a string
   */
  private parseCsvContent(filePath: string, fileContent: string): any[] {
    const validObjects: any[] = [];
    const lines = fileContent.split(/\r?\n/);
    let headers: string[] = [];

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i] ?? '';

      if (!line.trim()) {
        continue;
      }

      try {
        const values = this.parseCsvLine(line);

        if (headers.length === 0) {
          headers = values.map(header => header.trim());

          if (headers.length === 0) {
            throw new Error('CSV file must have at least one column header');
          }

          const uniqueHeaders = new Set(headers);
          if (uniqueHeaders.size !== headers.length) {
            throw new Error('CSV file contains duplicate column headers');
          }

          continue;
        }

        if (values.length !== headers.length) {
          if (process.env['NODE_ENV'] !== 'test') {
            console.warn(`Skipping line ${i + 1} in CSV file ${filePath}: expected ${headers.length} columns, got ${values.length}`);
          }
          continue;
        }

        const record: any = {};
        headers.forEach((header, index) => {
          const rawValue = values[index];
          if (rawValue === undefined) {
            record[header] = null;
            return;
          }

          let value = rawValue.trim();

          if (value === '') {
            record[header] = null;
          } else {
            record[header] = this.convertCsvValue(value);
          }
        });

        validObjects.push(record);
      } catch (parseError) {
        if (process.env['NODE_ENV'] !== 'test') {
          console.warn(`Error parsing line ${i + 1} in CSV file ${filePath}: ${(parseError as Error).message}`);
        }
      }
    }

    if (headers.length === 0) {
      throw new Error('No valid headers found in CSV file');
    }

    if (validObjects.length === 0) {
      throw new Error('No valid data rows found in CSV file');
    }

    return validObjects;
  }

  /**
   * Parse a single CSV line, handling quoted values and escaped quotes
   */
  private parseCsvLine(line: string): string[] {
    const values: string[] = [];
    let currentValue = '';
    let insideQuotes = false;
    let i = 0;

    while (i < line.length) {
      const char = line[i];
      const nextChar = i + 1 < line.length ? line[i + 1] : null;

      if (char === '"') {
        if (insideQuotes && nextChar === '"') {
          // Escaped quote inside quoted value
          currentValue += '"';
          i += 2; // Skip both quotes
          continue;
        } else {
          // Toggle quote state
          insideQuotes = !insideQuotes;
        }
      } else if (char === ',' && !insideQuotes) {
        // End of current value
        values.push(currentValue);
        currentValue = '';
      } else {
        // Regular character
        currentValue += char;
      }

      i++;
    }

    // Add the last value
    values.push(currentValue);

    return values;
  }

  /**
   * Convert a CSV string value to appropriate data type
   */
  private convertCsvValue(value: string): any {
    // Handle null/empty values
    if (value === '' || value.toLowerCase() === 'null' || value.toLowerCase() === 'n/a') {
      return null;
    }

    // Handle boolean values
    const lowerValue = value.toLowerCase();
    if (lowerValue === 'true' || lowerValue === 'yes' || lowerValue === '1') {
      return true;
    }
    if (lowerValue === 'false' || lowerValue === 'no' || lowerValue === '0') {
      return false;
    }

    // Handle numeric values
    if (/^-?\d+$/.test(value)) {
      // Integer
      const intValue = parseInt(value, 10);
      // Check for overflow
      if (intValue.toString() === value) {
        return intValue;
      }
    }

    if (/^-?\d*\.\d+$/.test(value)) {
      // Float
      const floatValue = parseFloat(value);
      if (!isNaN(floatValue) && isFinite(floatValue)) {
        return floatValue;
      }
    }

    // Return as string if no other type matches
    return value;
  }

  /**
   * Convert a DynamoDB formatted item to standard JSON format
   * 
   * @param dynamoDBItem Item in DynamoDB JSON format
   * @returns Item in standard JSON format
   */
  private convertDynamoDBToStandardJson(dynamoDBItem: any): any {
    if (!dynamoDBItem || typeof dynamoDBItem !== 'object') {
      return dynamoDBItem;
    }

    const result: any = {};
    
    for (const key in dynamoDBItem) {
      if (dynamoDBItem.hasOwnProperty(key)) {
        const value = dynamoDBItem[key];
        
        // Handle different DynamoDB types
        if (value.hasOwnProperty('S')) {  // String type
          result[key] = value.S;
        } else if (value.hasOwnProperty('N')) {  // Number type
          // Convert to float or int as appropriate
          const numStr = value.N;
          result[key] = numStr.includes('.') ? parseFloat(numStr) : parseInt(numStr, 10);
        } else if (value.hasOwnProperty('BOOL')) {  // Boolean type
          result[key] = value.BOOL;
        } else if (value.hasOwnProperty('NULL')) {  // Null type
          result[key] = null;
        } else if (value.hasOwnProperty('L')) {  // List type
          result[key] = [];
          for (const item of value.L) {
            if (typeof item === 'object') {
              if (item.hasOwnProperty('S')) {
                result[key].push(item.S);
              } else if (item.hasOwnProperty('N')) {
                const numStr = item.N;
                result[key].push(numStr.includes('.') ? parseFloat(numStr) : parseInt(numStr, 10));
              } else if (item.hasOwnProperty('BOOL')) {
                result[key].push(item.BOOL);
              } else if (item.hasOwnProperty('M')) {
                result[key].push(this.convertDynamoDBToStandardJson(item.M));
              } else {
                // For other types or complex nested structures
                result[key].push(item);
              }
            } else {
              result[key].push(item);
            }
          }
        } else if (value.hasOwnProperty('M')) {  // Map type
          result[key] = this.convertDynamoDBToStandardJson(value.M);
        } else if (value.hasOwnProperty('SS')) {  // String Set type
          result[key] = Array.from(value.SS);
        } else if (value.hasOwnProperty('NS')) {  // Number Set type
          result[key] = value.NS.map((n: string) => n.includes('.') ? parseFloat(n) : parseInt(n, 10));
        } else if (value.hasOwnProperty('BS')) {  // Binary Set type
          result[key] = Array.from(value.BS);
        } else {
          // For any unhandled types, keep as is
          result[key] = value;
        }
      }
    }
    
    return result;
  }

  /**
   * Flatten nested objects to a reasonable depth
   */
  private flattenObject(obj: any, prefix: string = '', maxDepth: number = 2, currentDepth: number = 0): any {
    const flattened: any = {};

    for (const key in obj) {
      if (obj.hasOwnProperty(key)) {
        const value = obj[key];
        const newKey = prefix ? `${prefix}_${key}` : key;

        if (value === null || value === undefined) {
          flattened[newKey] = null;
        } else if (Array.isArray(value)) {
          // Convert arrays to JSON strings for storage
          flattened[newKey] = JSON.stringify(value);
        } else if (typeof value === 'object' && currentDepth < maxDepth) {
          // Recursively flatten nested objects up to maxDepth
          const nestedFlattened = this.flattenObject(value, newKey, maxDepth, currentDepth + 1);
          Object.assign(flattened, nestedFlattened);
        } else if (typeof value === 'object') {
          // Convert deep nested objects to JSON strings
          flattened[newKey] = JSON.stringify(value);
        } else {
          flattened[newKey] = value;
        }
      }
    }

    return flattened;
  }
}
