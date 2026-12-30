'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { decodeSaveCodeOrJson, encodeSaveCode } from '@/lib/game/saveCode';
import { SaveGameData } from '@/lib/game/types';

interface SaveCodeModalProps {
  open: boolean;
  initialTab?: 'export' | 'import';
  onClose: () => void;
  onExportSaveJson: () => string | null;
  onImportSaveData: (data: SaveGameData) => boolean;
}

export function SaveCodeModal({
  open,
  initialTab = 'export',
  onClose,
  onExportSaveJson,
  onImportSaveData,
}: SaveCodeModalProps) {
  const [tab, setTab] = useState<'export' | 'import'>(initialTab);
  const [saveCode, setSaveCode] = useState<string>('');
  const [exportInfo, setExportInfo] = useState<{ day: number; level: number; credits: number } | null>(null);
  const [exportStatus, setExportStatus] = useState<string | null>(null);

  const [importInput, setImportInput] = useState<string>('');
  const [importStatus, setImportStatus] = useState<{ kind: 'ok' | 'err' | 'info'; text: string } | null>(null);
  const [isWorking, setIsWorking] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setTab(initialTab);
    setImportStatus(null);
    setExportStatus(null);
    setImportInput('');

    const raw = onExportSaveJson();
    if (!raw) {
      setSaveCode('');
      setExportInfo(null);
      return;
    }
    try {
      const parsed = JSON.parse(raw) as Partial<SaveGameData>;
      setExportInfo({
        day: parsed.dayCount ?? 1,
        level: parsed.level ?? 1,
        credits: parsed.credits ?? 0,
      });
    } catch {
      setExportInfo(null);
    }
    void encodeSaveCode(raw).then((code) => setSaveCode(code));
  }, [open, initialTab, onExportSaveJson]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [open, onClose]);

  const handleCopyCode = useCallback(async () => {
    if (!saveCode) return;
    try {
      await navigator.clipboard.writeText(saveCode);
      setExportStatus('Save code copied! Paste it on any phone or PC to load.');
    } catch {
      setExportStatus('Copy blocked — select the code box and copy manually.');
    }
  }, [saveCode]);

  const handleDownloadJson = useCallback(() => {
    const rawJson = onExportSaveJson();
    if (!rawJson) {
      setExportStatus('No local save data found yet.');
      return;
    }
    const blob = new Blob([rawJson], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `xeno-safari-save-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setExportStatus('Save file downloaded! Move it to any device and import.');
  }, [onExportSaveJson]);

  const handleApplyImport = useCallback(
    async (raw?: string) => {
      const text = (raw ?? importInput).trim();
      if (!text) {
        setImportStatus({ kind: 'err', text: 'Paste a save code or select a .json file first.' });
        return;
      }
      setIsWorking(true);
      const parsed = await decodeSaveCodeOrJson(text);
      setIsWorking(false);
      if (!parsed) {
        setImportStatus({ kind: 'err', text: 'Invalid save code or file. Make sure you copied the full text.' });
        return;
      }
      const ok = onImportSaveData(parsed);
      if (ok) {
        setImportStatus({
          kind: 'ok',
          text: `Loaded Day ${parsed.dayCount} • Lv.${parsed.level ?? 1} • ${parsed.credits}₡!`,
        });
      } else {
        setImportStatus({ kind: 'err', text: 'Could not load that save data.' });
      }
    },
    [importInput, onImportSaveData]
  );

  const handlePasteClipboard = useCallback(async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (!text.trim()) {
        setImportStatus({ kind: 'err', text: 'Clipboard is empty.' });
        return;
      }
      setImportInput(text.trim());
      setImportStatus({ kind: 'info', text: 'Pasted from clipboard — tap Load Save!' });
    } catch {
      setImportStatus({ kind: 'err', text: 'Clipboard blocked — tap inside the box and paste manually.' });
    }
  }, []);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#020711]/85 p-3 backdrop-blur-md">
      <div className="my-auto w-full max-w-md rounded-2xl border border-cyan-400/50 bg-[#061322]/95 p-5 shadow-[0_0_45px_rgba(34,211,238,0.22)]">
        {/* Header */}
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-extrabold tracking-wide text-white">
              Import / Export Save
            </h2>
            <p className="text-[11px] text-slate-400">
              Transfer your exact spot, gear, camp layout, and stats across PC, phones, and browsers — works completely offline.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-700 bg-slate-900/70 px-2.5 py-1 font-mono text-xs font-bold text-slate-300 transition hover:border-cyan-400 hover:text-white"
          >
            ✕
          </button>
        </div>

        {/* Tabs */}
        <div className="mb-4 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => {
              setTab('export');
              setExportStatus(null);
            }}
            className={`rounded-xl border py-2 text-xs font-extrabold uppercase tracking-wider transition ${
              tab === 'export'
                ? 'border-cyan-300 bg-cyan-950/60 text-cyan-100 shadow-[0_0_14px_rgba(34,211,238,0.2)]'
                : 'border-slate-700 bg-slate-900/50 text-slate-400 hover:border-slate-500 hover:text-slate-200'
            }`}
          >
            Export Save
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('import');
              setImportStatus(null);
            }}
            className={`rounded-xl border py-2 text-xs font-extrabold uppercase tracking-wider transition ${
              tab === 'import'
                ? 'border-cyan-300 bg-cyan-950/60 text-cyan-100 shadow-[0_0_14px_rgba(34,211,238,0.2)]'
                : 'border-slate-700 bg-slate-900/50 text-slate-400 hover:border-slate-500 hover:text-slate-200'
            }`}
          >
            Import Save
          </button>
        </div>

        {tab === 'export' ? (
          <div className="flex flex-col gap-3">
            {exportInfo ? (
              <div className="flex items-center justify-between rounded-xl border border-cyan-400/25 bg-[#030b14] px-3.5 py-2.5 font-mono text-[11px] text-cyan-100">
                <span>DAY {exportInfo.day}</span>
                <span className="text-cyan-400/40">|</span>
                <span>LV.{exportInfo.level}</span>
                <span className="text-cyan-400/40">|</span>
                <span className="text-amber-300">{exportInfo.credits}₡</span>
              </div>
            ) : (
              <div className="rounded-xl border border-amber-400/35 bg-amber-950/25 px-3.5 py-2.5 text-center text-xs text-amber-200">
                No save found yet — save your game first.
              </div>
            )}

            <textarea
              readOnly
              value={saveCode}
              onFocus={(e) => e.currentTarget.select()}
              rows={4}
              placeholder="Your compressed save code will appear here..."
              className="w-full resize-none rounded-xl border border-slate-700/90 bg-[#030b14] p-2.5 font-mono text-[10.5px] leading-relaxed text-cyan-100/90 focus:border-cyan-400 focus:outline-none"
            />

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={!saveCode}
                onClick={() => void handleCopyCode()}
                className="rounded-xl border border-cyan-400/65 bg-cyan-950/55 px-3 py-2.5 text-xs font-extrabold text-cyan-100 transition hover:bg-cyan-800/60 disabled:opacity-40"
              >
                Copy Save Code
              </button>
              <button
                type="button"
                disabled={!saveCode}
                onClick={handleDownloadJson}
                className="rounded-xl border border-emerald-400/65 bg-emerald-500/20 px-3 py-2.5 text-xs font-extrabold text-emerald-100 transition hover:bg-emerald-500/35 disabled:opacity-40"
              >
                Download .json
              </button>
            </div>

            {exportStatus && (
              <div className="text-center text-[11px] font-medium text-emerald-300">
                {exportStatus}
              </div>
            )}
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            <textarea
              value={importInput}
              onChange={(e) => {
                setImportInput(e.target.value);
                setImportStatus(null);
              }}
              rows={4}
              placeholder="Paste your XS1Z-... save code here (or load a .json file below)"
              className="w-full resize-none rounded-xl border border-slate-700/90 bg-[#030b14] p-2.5 font-mono text-[10.5px] leading-relaxed text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
            />

            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => void handlePasteClipboard()}
                className="rounded-xl border border-slate-600 bg-slate-900/75 px-3 py-2.5 text-xs font-bold text-slate-100 transition hover:border-cyan-400/70 hover:bg-slate-800"
              >
                Paste
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="rounded-xl border border-cyan-400/55 bg-cyan-950/50 px-3 py-2.5 text-xs font-bold text-cyan-100 transition hover:bg-cyan-800/55"
              >
                .json File
              </button>
              <button
                type="button"
                disabled={isWorking || !importInput.trim()}
                onClick={() => void handleApplyImport()}
                className="rounded-xl border border-emerald-400/70 bg-emerald-500/25 px-3 py-2.5 text-xs font-extrabold text-emerald-100 transition hover:bg-emerald-500/40 disabled:opacity-40"
              >
                {isWorking ? 'Loading...' : 'Load Save'}
              </button>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                const reader = new FileReader();
                reader.onload = () => {
                  const content = String(reader.result ?? '');
                  setImportInput(content);
                  void handleApplyImport(content);
                };
                reader.readAsText(file);
                e.target.value = '';
              }}
            />

            {importStatus && (
              <div
                className={`text-center text-[11px] font-semibold ${
                  importStatus.kind === 'ok'
                    ? 'text-emerald-300'
                    : importStatus.kind === 'err'
                      ? 'text-rose-300'
                      : 'text-cyan-200'
                }`}
              >
                {importStatus.text}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
