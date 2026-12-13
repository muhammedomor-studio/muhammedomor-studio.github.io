import React, { useEffect, useState } from 'react';
import { Check, Edit3, Image as ImageIcon, Upload } from 'lucide-react';
import { Lang } from '../types/portfolio';
import { AdminSessionConfig, renameAssetInGitHub, uploadImageToGitHub } from '../utils/githubApi';
import { ResilientImage } from './MotionPrimitives';

interface AdminImageFieldProps {
  cfg: AdminSessionConfig;
  lang: Lang;
  label: string;
  currentPath: string;
  suggestedBaseName: string;
  onChangePath: (nextPath: string) => void;
  onError: (message: string) => void;
}

export const AdminImageField: React.FC<AdminImageFieldProps> = ({
  cfg,
  lang,
  label,
  currentPath,
  suggestedBaseName,
  onChangePath,
  onError,
}) => {
  const existingBase = currentPath
    ? currentPath.replace(/^assets\//, '').replace(/\.[^.]+$/, '')
    : suggestedBaseName;

  const [uploadName, setUploadName] = useState(suggestedBaseName);
  const [uploadNameEdited, setUploadNameEdited] = useState(false);
  const [renameValue, setRenameValue] = useState(existingBase);
  const [localPreview, setLocalPreview] = useState<string>('');
  const [busy, setBusy] = useState(false);
  const [doneMsg, setDoneMsg] = useState('');

  useEffect(() => {
    if (!uploadNameEdited) {
      setUploadName(suggestedBaseName);
    }
  }, [suggestedBaseName, uploadNameEdited]);

  useEffect(() => {
    setRenameValue(
      currentPath
        ? currentPath.replace(/^assets\//, '').replace(/\.[^.]+$/, '')
        : suggestedBaseName
    );
  }, [currentPath, suggestedBaseName]);

  useEffect(() => {
    return () => {
      if (localPreview) URL.revokeObjectURL(localPreview);
    };
  }, [localPreview]);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const previewUrl = URL.createObjectURL(file);
    setLocalPreview(previewUrl);
    setBusy(true);
    setDoneMsg('');
    try {
      const targetName = uploadName.trim() || file.name.replace(/\.[^.]+$/, '');
      const uploadedPath = await uploadImageToGitHub(cfg, file, targetName);
      onChangePath(uploadedPath);
      setDoneMsg(lang === 'bn' ? 'আপলোড ও কমিট সম্পন্ন' : 'Uploaded & Committed');
    } catch (err) {
      onError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
      e.target.value = '';
    }
  };

  const handleRename = async () => {
    if (!currentPath || !renameValue.trim()) return;
    setBusy(true);
    setDoneMsg('');
    try {
      const nextPath = await renameAssetInGitHub(cfg, currentPath, renameValue.trim());
      onChangePath(nextPath);
      setDoneMsg(lang === 'bn' ? 'নাম পরিবর্তন ও কমিট সম্পন্ন' : 'Renamed & Committed');
    } catch (err) {
      onError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const previewSrc = localPreview || currentPath;

  return (
    <div className="rounded-xl border border-white/10 bg-[#040C24] p-4">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#FFE08A]">
          <ImageIcon className="h-3.5 w-3.5" />
          <span>{label}</span>
        </span>
        {doneMsg && (
          <span className="inline-flex items-center gap-1 text-xs text-emerald-300">
            <Check className="h-3.5 w-3.5" />
            <span>{doneMsg}</span>
          </span>
        )}
      </div>

      <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-12">
        <div className="sm:col-span-4">
          <div className="aspect-[16/10] w-full overflow-hidden rounded-lg border border-white/10 bg-[#071A4A]">
            <ResilientImage
              src={previewSrc}
              alt={label}
              fallbackTitle={uploadName || 'IMG'}
              className="h-full w-full object-cover"
            />
          </div>
          {currentPath && (
            <p className="mt-1.5 truncate text-[11px] text-[#A9B7D6]" title={currentPath}>
              {currentPath}
            </p>
          )}
        </div>

        <div className="space-y-3 sm:col-span-8">
          {/* Upload new with custom name */}
          <div>
            <label className="block text-[11px] text-[#A9B7D6]">
              {lang === 'bn'
                ? 'নতুন ছবির ফাইল নাম (আপলোডের আগে লিখুন)'
                : 'New image filename (before uploading)'}
            </label>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={uploadName}
                onChange={(e) => {
                  setUploadNameEdited(true);
                  setUploadName(e.target.value);
                }}
                placeholder="e.g. my-cover-photo"
                className="min-w-0 flex-1 rounded-lg border border-white/15 bg-[#071A4A] px-3 py-1.5 text-xs text-[#F4F6FB] focus:border-[#F5B614] focus:outline-none"
              />
              <label className="inline-flex items-center gap-1.5 rounded-lg bg-[#F5B614] px-3.5 py-1.5 text-xs font-semibold text-[#040C24] hover:bg-[#FFE08A] cursor-pointer whitespace-nowrap">
                <Upload className="h-3.5 w-3.5" />
                <span>{busy ? '...' : lang === 'bn' ? 'ছবি আপলোড' : 'Upload'}</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleUpload}
                  disabled={busy}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          {/* Rename existing image on GitHub */}
          {currentPath && currentPath.startsWith('assets/') && (
            <div>
              <label className="block text-[11px] text-[#A9B7D6]">
                {lang === 'bn'
                  ? 'বিদ্যমান ছবির নাম রিনেম করুন (GitHub-এ)'
                  : 'Rename existing asset file (in GitHub)'}
              </label>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={renameValue}
                  onChange={(e) => setRenameValue(e.target.value)}
                  className="min-w-0 flex-1 rounded-lg border border-white/15 bg-[#071A4A] px-3 py-1.5 text-xs text-[#F4F6FB] focus:border-[#F5B614] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleRename}
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 px-3 py-1.5 text-xs font-medium text-[#F4F6FB] hover:border-[#F5B614] hover:text-[#F5B614] disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  <span>{lang === 'bn' ? 'রিনেম' : 'Rename'}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
