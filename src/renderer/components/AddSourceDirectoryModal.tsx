import React, { useEffect, useState } from 'react';
import { useMainProcess } from '../context/MainProcessContext';
import type { AddSourceFolderRequest, AddS3SourceFolderRequest } from '../types/mainProcessTypes';

interface AddSourceDirectoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (request: AddSourceFolderRequest) => void;
}

const AddSourceDirectoryModal: React.FC<AddSourceDirectoryModalProps> = ({ isOpen, onClose, onSubmit }) => {
  const [sourceType, setSourceType] = useState<'local' | 's3'>('local');
  const [folderPath, setFolderPath] = useState('');
  const [bucket, setBucket] = useState('');
  const [prefix, setPrefix] = useState('');
  const [region, setRegion] = useState('us-east-1');
  const [profile, setProfile] = useState('');
  const [tableName, setTableName] = useState('data');
  const [error, setError] = useState<string | null>(null);
  const api = useMainProcess();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    
    const trimmedTableName = tableName.trim();
    if (!trimmedTableName) {
      setError('Table name is required');
      return;
    }

    const tableNameRegex = /^[a-zA-Z_][a-zA-Z0-9_]*$/;
    if (!tableNameRegex.test(trimmedTableName)) {
      setError('Table name must start with a letter or underscore and contain only letters, numbers, and underscores');
      return;
    }

    if (sourceType === 'local') {
      if (!folderPath.trim()) {
        setError('Folder path is required');
        return;
      }

      const request: AddSourceFolderRequest = {
        type: 'local',
        path: folderPath.trim(),
        tableName: trimmedTableName
      };

      onSubmit(request);
    } else {
      if (!bucket.trim()) {
        setError('Bucket name is required');
        return;
      }

      if (!region.trim()) {
        setError('Region is required');
        return;
      }

      const request: AddS3SourceFolderRequest = {
        type: 's3',
        bucket: bucket.trim(),
        region: region.trim(),
        tableName: trimmedTableName
      };

      const trimmedPrefix = prefix.trim();
      if (trimmedPrefix) {
        request.prefix = trimmedPrefix;
      }

      const trimmedProfile = profile.trim();
      if (trimmedProfile) {
        request.profile = trimmedProfile;
      }

      onSubmit(request);
    }

    resetForm();
  };

  const resetForm = () => {
    setSourceType('local');
    setFolderPath('');
    setBucket('');
    setPrefix('');
    setRegion('us-east-1');
    setProfile('');
    setTableName('data');
    setError(null);
  };

  useEffect(() => {
    if (!isOpen) {
      setSourceType('local');
      setFolderPath('');
      setBucket('');
      setPrefix('');
      setRegion('us-east-1');
      setProfile('');
      setTableName('data');
      setError(null);
    }
  }, [isOpen]);

  const handleSelectFolder = () => {
    if (api && sourceType === 'local') {
      api.selectFolder((selectedPath: string | null) => {
        if (selectedPath) {
          setFolderPath(selectedPath);
        }
      });
    }
  };

  const handleCancel = () => {
    resetForm();
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="modal-overlay">
      <div className="modal-content">
        <h2>Add Source Directory</h2>
        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label>Source Type:</label>
            <div style={{ display: 'flex', gap: '20px' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <input
                  type="radio"
                  name="sourceType"
                  value="local"
                  checked={sourceType === 'local'}
                  onChange={() => {
                    setSourceType('local');
                    setError(null);
                  }}
                />
                Local Folder
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <input
                  type="radio"
                  name="sourceType"
                  value="s3"
                  checked={sourceType === 's3'}
                  onChange={() => {
                    setSourceType('s3');
                    setError(null);
                  }}
                />
                AWS S3 Bucket
              </label>
            </div>
          </div>

          {sourceType === 'local' ? (
            <div className="form-group">
              <label htmlFor="folderPath">Folder Path:</label>
              <div className="folder-input">
                <input
                  type="text"
                  id="folderPath"
                  value={folderPath}
                  onChange={(e) => setFolderPath(e.target.value)}
                  placeholder="Select folder path"
                />
                <button type="button" onClick={handleSelectFolder}>Browse...</button>
              </div>
            </div>
          ) : (
            <>
              <div className="form-group">
                <label htmlFor="bucket">Bucket:</label>
                <input
                  type="text"
                  id="bucket"
                  value={bucket}
                  onChange={(e) => setBucket(e.target.value)}
                  placeholder="example-bucket"
                />
              </div>
              <div className="form-group">
                <label htmlFor="prefix">Prefix (optional):</label>
                <input
                  type="text"
                  id="prefix"
                  value={prefix}
                  onChange={(e) => setPrefix(e.target.value)}
                  placeholder="path/to/data"
                />
              </div>
              <div className="form-group">
                <label htmlFor="region">Region:</label>
                <input
                  type="text"
                  id="region"
                  value={region}
                  onChange={(e) => setRegion(e.target.value)}
                  placeholder="us-east-1"
                />
              </div>
              <div className="form-group">
                <label htmlFor="profile">Profile (optional):</label>
                <input
                  type="text"
                  id="profile"
                  value={profile}
                  onChange={(e) => setProfile(e.target.value)}
                  placeholder="default"
                />
                <small style={{ color: '#666', fontSize: '12px', marginTop: '5px', display: 'block' }}>
                  Leave blank to use the default AWS credential resolution (environment variables, shared credentials file, etc.).
                </small>
              </div>
            </>
          )}
          
          <div className="form-group">
            <label htmlFor="tableName">Table Name:</label>
            <input
              type="text"
              id="tableName"
              value={tableName}
              onChange={(e) => setTableName(e.target.value)}
              placeholder="Enter table name (e.g., data, users, products)"
            />
            <small style={{ color: '#666', fontSize: '12px', marginTop: '5px', display: 'block' }}>
              Multiple source folders can write to the same table. Table name must start with a letter or underscore.
            </small>
          </div>
          
          {error && <div className="error-message">{error}</div>}
          
          <div className="modal-actions">
            <button type="button" onClick={handleCancel}>Cancel</button>
            <button type="submit">Add Directory</button>
          </div>
        </form>
      </div>
      
      <style>{`
        .modal-overlay {
          position: fixed;
          top: 0;
          left: 0;
          right: 0;
          bottom: 0;
          background-color: rgba(0, 0, 0, 0.5);
          display: flex;
          justify-content: center;
          align-items: center;
          z-index: 1000;
        }
        
        .modal-content {
          background-color: white;
          padding: 20px;
          border-radius: 5px;
          width: 500px;
          max-width: 90%;
        }
        
        .form-group {
          margin-bottom: 15px;
        }
        
        .form-group label {
          display: block;
          margin-bottom: 5px;
          font-weight: bold;
        }
        
        .form-group input {
          width: 100%;
          padding: 8px;
          border: 1px solid #ccc;
          border-radius: 4px;
        }
        
        .folder-input {
          display: flex;
          gap: 10px;
        }
        
        .folder-input input {
          flex-grow: 1;
        }
        
        .error-message {
          color: red;
          margin-bottom: 15px;
        }
        
        .modal-actions {
          display: flex;
          justify-content: flex-end;
          gap: 10px;
          margin-top: 20px;
        }
      `}</style>
    </div>
  );
};

export default AddSourceDirectoryModal;
