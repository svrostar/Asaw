import { useEffect, useState } from 'react';
import { Eye, EyeOff, Lock, X } from 'lucide-react';
import {
  formatScheduleInput,
  parseScheduleInput,
  type ScheduleStageKey,
} from '../utils/bracketRules';

export type ActiveModal =
  | { type: 'login' }
  | { type: 'team'; seed: number; currentName: string }
  | { type: 'sch'; stage: ScheduleStageKey; index: number; title: string; currentSchedule: string }
  | { type: 'fmt'; stage: ScheduleStageKey; index: number; currentFmt: string }
  | { type: 'score'; stage: ScheduleStageKey; index: number; currentFmt: string; currentScore: string }
  | { type: 'discord'; currentUrl: string }
  | { type: 'reset' }
  | null;

export type LoginResult =
  | { status: 'success' }
  | { status: 'error'; message: string };

interface BracketModalProps {
  modal: ActiveModal;
  authLoading: boolean;
  authStatus: 'configured' | 'needs_setup';
  onClose: () => void;
  onPasswordLogin: (password: string) => Promise<LoginResult>;
  onSaveTeam: (seed: number, name: string) => string | null;
  onSaveSchedule: (stage: ScheduleStageKey, index: number, value: string) => string | null;
  onSaveFormat: (stage: ScheduleStageKey, index: number, value: string) => string | null;
  onSaveScore: (stage: ScheduleStageKey, index: number, value: string) => string | null;
  onSaveDiscord: (url: string) => string | null;
  onConfirmReset: () => void;
}

export function BracketModal({
  modal,
  authLoading,
  authStatus,
  onClose,
  onPasswordLogin,
  onSaveTeam,
  onSaveSchedule,
  onSaveFormat,
  onSaveScore,
  onSaveDiscord,
  onConfirmReset,
}: BracketModalProps) {
  const [passwordVal, setPasswordVal] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [textVal, setTextVal] = useState('');
  const [dateVal, setDateVal] = useState('');
  const [timeVal, setTimeVal] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setErrorMsg(null);
    if (!modal) return;
    if (modal.type === 'login') {
      setPasswordVal('');
      setShowPassword(false);
    } else if (modal.type === 'team') setTextVal(modal.currentName);
    else if (modal.type === 'fmt') setTextVal(modal.currentFmt || 'BO1');
    else if (modal.type === 'score') setTextVal(modal.currentScore || '');
    else if (modal.type === 'discord') setTextVal(modal.currentUrl || '');
    else if (modal.type === 'sch') {
      const parsed = parseScheduleInput(modal.currentSchedule);
      setDateVal(parsed.date);
      setTimeVal(parsed.time);
    }
  }, [modal]);

  useEffect(() => {
    if (!modal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modal, onClose]);

  if (!modal) return null;

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const trimmed = passwordVal.trim();
    if (!trimmed) {
      setErrorMsg('Password wajib diisi.');
      return;
    }
    if (trimmed.length < 6) {
      setErrorMsg('Password minimal 6 karakter.');
      return;
    }

    const result = await onPasswordLogin(trimmed);
    if (result.status === 'success') {
      onClose();
    } else {
      setErrorMsg(result.message);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (modal.type === 'team') {
      const err = onSaveTeam(modal.seed, textVal);
      if (err) setErrorMsg(err);
      else onClose();
    } else if (modal.type === 'fmt') {
      const err = onSaveFormat(modal.stage, modal.index, textVal);
      if (err) setErrorMsg(err);
      else onClose();
    } else if (modal.type === 'score') {
      const err = onSaveScore(modal.stage, modal.index, textVal);
      if (err) setErrorMsg(err);
      else onClose();
    } else if (modal.type === 'discord') {
      const err = onSaveDiscord(textVal);
      if (err) setErrorMsg(err);
      else onClose();
    } else if (modal.type === 'sch') {
      if (!dateVal && !timeVal) {
        const err = onSaveSchedule(modal.stage, modal.index, '');
        if (err) setErrorMsg(err);
        else onClose();
        return;
      }
      if (!dateVal || !timeVal) {
        setErrorMsg('Isi tanggal dan jam main.');
        return;
      }
      const formatted = formatScheduleInput(dateVal, timeVal);
      const err = onSaveSchedule(modal.stage, modal.index, formatted);
      if (err) setErrorMsg(err);
      else onClose();
    } else if (modal.type === 'reset') {
      onConfirmReset();
      onClose();
    }
  };

  let heading = '';
  let description = '';
  let submitLabel = 'Simpan';
  let isDanger = false;
  let chips: [string, string][] = [];

  if (modal.type === 'login') {
    heading = authStatus === 'needs_setup' ? 'Buat Password Admin' : 'Login Admin';
    description =
      authStatus === 'needs_setup'
        ? 'Masukkan password admin untuk mengunci akses edit turnamen pertama kali.'
        : 'Masukkan password admin untuk mengedit jadwal, skor, dan pemenang.';
  } else if (modal.type === 'team') {
    heading = 'Edit Nama Tim';
    description = `Peserta #${modal.seed}`;
  } else if (modal.type === 'sch') {
    heading = 'Atur Tanggal & Jam Main';
    description = `Jadwal ${modal.title}. Kosongkan tanggal dan jam untuk menghapus jadwal.`;
  } else if (modal.type === 'fmt') {
    heading = 'Format Pertandingan';
    description = 'Pilih atau ketik format: BO1, BO3, BO5, atau BO7.';
    chips = [
      ['BO1', 'BO1'],
      ['BO3', 'BO3'],
      ['BO5', 'BO5'],
      ['BO7', 'BO7'],
    ];
  } else if (modal.type === 'score') {
    const fm = modal.currentFmt || 'BO1';
    const winNeeded = (Number(fm.slice(2)) + 1) / 2 || 1;
    heading = 'Skor Pertandingan';
    description = `${fm}: pemenang butuh ${winNeeded} kemenangan. Tulis skor, misal ${winNeeded}-${Math.max(0, winNeeded - 1)}.`;
    submitLabel = 'Simpan Skor';
    chips = [
      ...Array.from({ length: winNeeded }, (_, l): [string, string] => [
        `${winNeeded}-${l}`,
        `${winNeeded}-${l}`,
      ]),
      ['Kosongkan', ''],
    ];
  } else if (modal.type === 'discord') {
    heading = 'Link Discord';
    description =
      'Tempel link undangan server Discord. Tersimpan di server sehingga semua pengunjung langsung melihatnya.';
    submitLabel = 'Simpan link';
    chips = [['Hapus link', '']];
  } else if (modal.type === 'reset') {
    heading = 'Reset seluruh bracket?';
    description =
      'Semua pemenang, skor, jadwal, dan perubahan nama tim kembali ke pengaturan awal 12 besar.';
    submitLabel = 'Ya, reset';
    isDanger = true;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#04030a]/85 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="bracket-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-[390px] rounded-[18px] border border-white/15 bg-[#15122c] text-[#ecebff] shadow-2xl overflow-hidden">
        <div className="p-5">
          <div className="flex items-start justify-between gap-3">
            <h3 id="bracket-modal-title" className="text-[17px] font-bold m-0">
              {heading}
            </h3>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup dialog"
              className="p-1 rounded-lg text-[#9591bd] hover:text-white hover:bg-white/10 cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <p className="mt-1.5 mb-3 text-[12.5px] text-[#9591bd]">{description}</p>

          {modal.type === 'login' ? (
            <form noValidate onSubmit={(e) => void handleLoginSubmit(e)}>
              <div>
                <label
                  htmlFor="admin-password-input"
                  className="block text-xs font-semibold text-[#c9c6ee] mb-1.5"
                >
                  Password Admin
                </label>
                <div className="relative">
                  <Lock
                    className="w-4 h-4 text-[#9591bd] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="admin-password-input"
                    autoFocus
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={passwordVal}
                    onChange={(e) => {
                      setPasswordVal(e.target.value);
                      if (errorMsg) setErrorMsg(null);
                    }}
                    placeholder="Masukkan password admin"
                    className="w-full pl-9 pr-10 py-2.5 rounded-xl border border-white/20 bg-[#0c0a1e] text-[#ecebff]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#9591bd] hover:text-white cursor-pointer"
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <Eye className="w-4 h-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              {errorMsg && (
                <p className="mt-2 text-xs font-semibold text-rose-400" role="alert">
                  {errorMsg}
                </p>
              )}

              <div className="flex justify-end gap-2 mt-4">
                <button
                  type="button"
                  onClick={onClose}
                  className="text-xs font-bold px-3.5 py-2 rounded-xl border border-white/20 bg-white/10 hover:bg-white/20 text-[#ecebff] cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={authLoading}
                  className="inline-flex items-center gap-1.5 text-xs font-bold px-4 py-2 rounded-xl bg-gradient-to-br from-[#4f7bff] to-[#8b5cf6] text-white hover:brightness-110 cursor-pointer disabled:opacity-60"
                >
                  {authLoading
                    ? 'Memproses…'
                    : authStatus === 'needs_setup'
                    ? 'Kunci & Masuk'
                    : 'Masuk'}
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleSubmit}>
              {modal.type === 'sch' ? (
                <div className="flex flex-col gap-3">
                  <label className="text-xs text-[#9591bd] flex flex-col gap-1">
                    <span>Tanggal main</span>
                    <input
                      type="date"
                      value={dateVal}
                      onChange={(e) => setDateVal(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-xl border border-white/20 bg-[#0c0a1e] text-[#ecebff]"
                    />
                  </label>
                  <label className="text-xs text-[#9591bd] flex flex-col gap-1">
                    <span>Jam main (WITA)</span>
                    <input
                      type="time"
                      value={timeVal}
                      onChange={(e) => setTimeVal(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-xl border border-white/20 bg-[#0c0a1e] text-[#ecebff]"
                    />
                  </label>
                </div>
              ) : modal.type !== 'reset' ? (
                <div>
                  <input
                    autoFocus
                    type="text"
                    autoComplete="off"
                    value={textVal}
                    onChange={(e) => setTextVal(e.target.value)}
                    aria-label={heading}
                    placeholder={
                      modal.type === 'fmt'
                        ? 'Contoh: BO3'
                        : modal.type === 'score'
                        ? 'Contoh: 2-1'
                        : modal.type === 'discord'
                        ? 'https://discord.gg/…'
                        : 'Masukkan nama tim'
                    }
                    className="w-full px-3 py-2.5 rounded-xl border border-white/20 bg-[#0c0a1e] text-[#ecebff]"
                  />

                  {chips.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mt-2.5">
                      {chips.map(([label, val]) => (
                        <button
                          key={label}
                          type="button"
                          onClick={() => setTextVal(val)}
                          className="text-[11px] font-bold px-2.5 py-1 rounded-lg border border-white/20 bg-white/10 hover:bg-white/20 text-[#ecebff] cursor-pointer"
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ) : null}

              {errorMsg && (
                <p className="mt-2 text-xs font-semibold text-rose-400" role="alert">
                  {errorMsg}
                </p>
              )}

              <div className="flex justify-end gap-2 mt-4">
                <button
                  type="button"
                  onClick={onClose}
                  className="text-xs font-bold px-3.5 py-2 rounded-xl border border-white/20 bg-white/10 hover:bg-white/20 text-[#ecebff] cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className={`text-xs font-bold px-4 py-2 rounded-xl border cursor-pointer ${
                    isDanger
                      ? 'bg-rose-600/25 border-rose-400/45 text-rose-200 hover:bg-rose-600/40'
                      : 'bg-gradient-to-br from-[#4f7bff] to-[#8b5cf6] border-transparent text-white hover:brightness-110'
                  }`}
                >
                  {submitLabel}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
