import { useState, useRef } from 'react';
import {
  UploadCloud,
  FileText,
  Sparkles,
  Check,
  X,
  ChevronDown,
  ChevronRight,
} from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Textarea } from '@/components/ui/Textarea';
import { TagInput } from '@/components/ui/TagInput';
import { useLibraryStore } from '@/store/libraryStore';
import { storageApi } from '@/lib/api/storage.api';
import { formatFileSize } from '@/lib/utils/formatFileSize';
import { cn } from '@/lib/utils/cn';
import { isPlaceholderFileContent } from './fileMediaUtils';
import styles from './FileUploaderModal.module.scss';

const TEXT_FILE_EXTENSIONS =
  /\.(txt|md|markdown|json|csv|js|ts|jsx|tsx|py|html|css|scss|sass|yaml|yml|sql|sh|bash|env|xml|toml|rs|go|java|c|cpp|h|hpp|cs|php|rb|swift|kt|dart|vue|svelte|ini|conf)$/i;

export function FileUploaderModal() {
  const {
    isUploadModalOpen,
    closeUploadModal,
    saveItem,
    isSaving,
    suggestItem,
    isSuggesting,
  } = useLibraryStore();

  const fileInputRef = useRef(null);

  const [dragOver, setDragOver] = useState(false);
  const [selectedFile, setSelectedFile] = useState(null);
  const [fileContent, setFileContent] = useState('');
  const [fileBase64, setFileBase64] = useState('');
  const [imagePreview, setImagePreview] = useState('');
  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [tags, setTags] = useState(['file', 'upload']);
  const [showDetails, setShowDetails] = useState(false);

  const resetFile = () => {
    setSelectedFile(null);
    setFileContent('');
    setFileBase64('');
    setImagePreview('');
    setTitle('');
    setSummary('');
    setTags(['file', 'upload']);
    setShowDetails(false);
  };

  const handleFileProcess = (file) => {
    if (!file) return;
    setSelectedFile(file);
    setTitle(file.name.replace(/\.[^/.]+$/, ''));
    setFileBase64('');
    setImagePreview('');
    setFileContent('');
    setShowDetails(false);

    const isImage = file.type.startsWith('image/');
    const isPdf =
      file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    const isText =
      file.type.startsWith('text/') ||
      file.type.includes('json') ||
      file.type.includes('javascript') ||
      file.type.includes('typescript') ||
      file.type.includes('xml') ||
      file.name.match(TEXT_FILE_EXTENSIONS);

    if (isImage) {
      const reader = new FileReader();
      reader.onload = (e) => {
        const dataUrl = e.target.result || '';
        const base64 =
          typeof dataUrl === 'string' && dataUrl.includes(',')
            ? dataUrl.split(',')[1]
            : '';
        setFileBase64(base64);
        setImagePreview(dataUrl);
      };
      reader.readAsDataURL(file);
    } else if (isText) {
      const reader = new FileReader();
      reader.onload = (e) => {
        setFileContent(e.target.result || '');
      };
      reader.readAsText(file);
    } else if (isPdf) {
      const reader = new FileReader();
      reader.onload = (e) => {
        const dataUrl = e.target.result || '';
        const base64 =
          typeof dataUrl === 'string' && dataUrl.includes(',')
            ? dataUrl.split(',')[1]
            : '';
        setFileBase64(base64);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer?.files?.[0];
    if (file) handleFileProcess(file);
  };

  const handleInputChange = (e) => {
    const file = e.target.files?.[0];
    if (file) handleFileProcess(file);
  };

  const handleAutoSuggest = async () => {
    if (!selectedFile) return;
    try {
      const payload = { type: 'file', fileName: selectedFile.name };

      if (fileBase64) {
        payload.fileBase64 = fileBase64;
        payload.mimeType = selectedFile.type || 'application/pdf';
      } else if (fileContent) {
        payload.content = fileContent.slice(0, 4000);
      } else {
        payload.content = selectedFile.name;
      }

      const suggestion = await suggestItem(payload);
      if (suggestion) {
        if (suggestion.title) setTitle(suggestion.title);
        if (suggestion.summary) setSummary(suggestion.summary);
        if (suggestion.tags) setTags(suggestion.tags);
      }
    } catch {
      // Error toast handled in store
    }
  };

  const handleSave = async (e) => {
    e?.preventDefault();
    if (!selectedFile || !title.trim()) return;

    let cloudUrl = '';
    const rawPayload =
      imagePreview ||
      (fileBase64 && selectedFile.type
        ? `data:${selectedFile.type};base64,${fileBase64}`
        : fileContent);

    if (rawPayload) {
      try {
        const uploadRes = await storageApi.upload({
          file: rawPayload,
          fileName: selectedFile.name,
          mimeType: selectedFile.type || 'application/octet-stream',
          source: 'library',
        });
        const uploadData = uploadRes?.data?.data || uploadRes?.data;
        if (uploadData?.url) {
          cloudUrl = uploadData.url;
        }
      } catch (uploadErr) {
        console.warn('Storage upload notice:', uploadErr);
      }
    }

    await saveItem({
      type: 'file',
      title: title.trim(),
      fileName: selectedFile.name,
      mimeType: selectedFile.type || 'text/plain',
      size: selectedFile.size || 0,
      content: isPlaceholderFileContent(fileContent) ? '' : fileContent,
      summary: summary.trim(),
      tags,
      url: cloudUrl,
      fileData: cloudUrl
        ? ''
        : imagePreview ||
          (fileBase64 && selectedFile.type
            ? `data:${selectedFile.type};base64,${fileBase64}`
            : ''),
    });

    handleClose();
  };

  const handleClose = () => {
    resetFile();
    closeUploadModal();
  };

  if (!isUploadModalOpen) return null;

  const hasTextPreview = Boolean(fileContent) && !isPlaceholderFileContent(fileContent);

  return (
    <Modal
      open={isUploadModalOpen}
      onClose={handleClose}
      title="Upload file"
      className={styles.modalContainer}
      footer={
        <>
          <Button variant="ghost" size="sm" type="button" onClick={handleClose}>
            Cancel
          </Button>
          <Button
            variant="primary"
            size="sm"
            type="submit"
            form="library-file-upload-form"
            disabled={!selectedFile || !title.trim() || isSaving}
            loading={isSaving}
            leftIcon={<Check size={14} />}
          >
            Save
          </Button>
        </>
      }
    >
      <form id="library-file-upload-form" onSubmit={handleSave} className={styles.form}>
        {!selectedFile ? (
          <div
            className={cn(styles.dropzone, dragOver && styles.dropzoneActive)}
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={(e) => {
              e.preventDefault();
              setDragOver(false);
            }}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
          >
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleInputChange}
              style={{ display: 'none' }}
              accept=".txt,.md,.markdown,.json,.csv,.pdf,.js,.ts,.jsx,.tsx,.py,.html,.css,.scss,.yaml,.yml,.sql,.sh,.bash,.env,.xml,.toml,.rs,.go,.java,.c,.cpp,.h,.cs,.php,.rb,.swift,.kt,.dart,image/*"
            />
            <div className={styles.dropzoneIcon}>
              <UploadCloud size={26} />
            </div>
            <p className={styles.dropzoneText}>
              <strong>Choose a file</strong> or drag and drop
            </p>
            <p className={styles.dropzoneHint}>
              Images, PDF, Markdown, code, or text files
            </p>
          </div>
        ) : (
          <div className={styles.selectedStack}>
            {imagePreview ? (
              <div className={styles.imagePreviewWrap}>
                <img src={imagePreview} alt={selectedFile.name} className={styles.imagePreview} />
                <button
                  type="button"
                  className={styles.overlayRemoveBtn}
                  onClick={resetFile}
                  aria-label="Remove selected file"
                  title="Remove file"
                >
                  <X size={14} />
                </button>
              </div>
            ) : (
              <div className={styles.fileChip}>
                <span className={styles.fileIcon}>
                  <FileText size={18} />
                </span>
                <div className={styles.fileMeta}>
                  <span className={styles.fileName} title={selectedFile.name}>
                    {selectedFile.name}
                  </span>
                  <span className={styles.fileSize}>{formatFileSize(selectedFile.size)}</span>
                </div>
                <button
                  type="button"
                  className={styles.removeBtn}
                  onClick={resetFile}
                  aria-label="Remove selected file"
                  title="Remove file"
                >
                  <X size={15} />
                </button>
              </div>
            )}

            <Input
              label="Name"
              size="sm"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="File name"
              required
            />

            <button
              type="button"
              className={styles.detailsToggle}
              onClick={() => setShowDetails((prev) => !prev)}
              aria-expanded={showDetails}
            >
              {showDetails ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
              <span>More details</span>
            </button>

            {showDetails && (
              <div className={styles.detailsPanel}>
                <Textarea
                  label="Summary"
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  placeholder="Optional short note..."
                  rows={2}
                />

                <div className={styles.fieldGroup}>
                  <span className={styles.fieldLabel}>Tags</span>
                  <TagInput tags={tags} onChange={setTags} placeholder="Add tags..." />
                </div>

                {hasTextPreview && (
                  <div className={styles.fieldGroup}>
                    <span className={styles.fieldLabel}>Preview</span>
                    <pre className={styles.textPreview}>{fileContent.slice(0, 600)}</pre>
                  </div>
                )}

                <div className={styles.assistRow}>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={handleAutoSuggest}
                    disabled={isSuggesting}
                    loading={isSuggesting}
                    leftIcon={<Sparkles size={13} />}
                  >
                    {isSuggesting ? 'Analyzing...' : 'Auto-fill with AI'}
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}
      </form>
    </Modal>
  );
}
