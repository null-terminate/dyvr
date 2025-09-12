import React, { useState } from 'react';
import { useMainProcess } from '../context/MainProcessContext';

interface AddSourceDirectoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (folderPath: string, tableName: string) => void;
}

const AddSourceDirectoryModal: React.FC<AddSourceDirectoryModalProps> = ({ isOpen, onClose, onSubmit }) => {
  const [folderPath, setFolderPath] = useState('');
  const [tableName, setTableName] = useState('data');
  const [error, setError] = useState<string | null>(null);
  const api = useMainProcess();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    
    // Validate input
    if (!folderPath.trim()) {
      setError('Folder path is required');
      return;
    }
    
    if (!tableName.trim()) {
      setError('Table name is required');
      return;
    }
    
    // Validate table name format (basic SQL identifier validation)
    const tableNameRegex = /^[a-zA-Z_][a-zA-Z0-9_]*$/;
    if (!tableNameRegex.test(tableName.trim())) {
      setError('Table name must start with a letter or underscore and contain only letters, numbers, and underscores');
      return;
    }
    
    onSubmit(folderPath, tableName.trim());
    // Reset form
    setFolderPath('');
    setTableName('data');
    setError(null);
  };

  const handleSelectFolder = () => {
    if (api) {
      api.selectFolder((selectedPath: string | null) => {
        if (selectedPath) {
          setFolderPath(selectedPath);
        }
      });
    }
  };

  if (!isOpen) return null;

  return (
    <div className="modal-overlay">
      <div className="modal-content">
        <h2>Add Source Directory</h2>
        <form onSubmit={handleSubmit}>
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
            <button type="button" onClick={onClose}>Cancel</button>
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
