import React, { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Building2,
  Check,
  Cloud,
  CloudOff,
  Copy,
  ExternalLink,
  KeyRound,
  Lock,
  LogIn,
  LogOut,
  Plus,
  RefreshCw,
  Shield,
  ShieldCheck,
  Smartphone,
  Trash2,
  UploadCloud,
  User as UserIcon,
  Users,
  X,
} from 'lucide-react';
import { useDialogA11y } from '../hooks/useDialogA11y';
import { getStandaloneSignInUrl, isEmbeddedWebview } from '../firebase';
import type {
  ActiveWorkspaceSelection,
  BarMemberRole,
  BarWorkspace,
  CloudSyncStatus,
} from '../types/workspace';
import { getUserBarRole } from '../types/workspace';
import { normalizeInviteCodeInput } from '../utils/cloudSync';

interface WorkspaceModalProps {
  open: boolean;
  onClose: () => void;
  user: User | null;
  authLoading: boolean;
  syncStatus: CloudSyncStatus;
  selection: ActiveWorkspaceSelection;
  bars: BarWorkspace[];
  activeBar: BarWorkspace | null;
  localRecordCount: number;
  signInError: string | null;
  showExternalSignInLink: boolean;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onSelectWorkspace: (next: ActiveWorkspaceSelection) => void;
  onMigrateLocalToActive: () => Promise<void>;
  onCreateBar: (name: string, allowTeamCmv: boolean) => Promise<void>;
  onJoinBar: (code: string) => Promise<void>;
  onToggleBarTeamCmv: (barId: string, allow: boolean) => Promise<void>;
  onRotateBarInvite: (bar: BarWorkspace) => Promise<void>;
  onChangeMemberRole: (barId: string, targetUid: string, role: BarMemberRole) => Promise<void>;
  onRemoveMember: (barId: string, targetUid: string) => Promise<void>;
  onLeaveBar: (barId: string) => Promise<void>;
  onNotify: (message: string) => void;
}

async function copyToClipboard(text: string): Promise<boolean> {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // fallback below
    }
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

export const WorkspaceModal: React.FC<WorkspaceModalProps> = ({
  open,
  onClose,
  user,
  authLoading,
  syncStatus,
  selection,
  bars,
  activeBar,
  localRecordCount,
  signInError,
  showExternalSignInLink,
  onSignIn,
  onSignOut,
  onSelectWorkspace,
  onMigrateLocalToActive,
  onCreateBar,
  onJoinBar,
  onToggleBarTeamCmv,
  onRotateBarInvite,
  onChangeMemberRole,
  onRemoveMember,
  onLeaveBar,
  onNotify,
}) => {
  const dialogRef = useDialogA11y(open, onClose);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [panelMode, setPanelMode] = useState<'none' | 'create' | 'join'>('none');
  const [newBarName, setNewBarName] = useState('');
  const [newBarAllowCmv, setNewBarAllowCmv] = useState(false);
  const [inviteInput, setInviteInput] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [signedOutChoice, setSignedOutChoice] = useState<'local' | 'personal' | 'team'>('personal');
  const [pendingTeamFlow, setPendingTeamFlow] = useState(false);

  useEffect(() => {
    if (!open) {
      setPendingTeamFlow(false);
      return;
    }
    if (user && pendingTeamFlow) {
      setPanelMode('create');
      setPendingTeamFlow(false);
    }
  }, [open, user, pendingTeamFlow]);

  if (!open) return null;

  const activeBarRole = user && activeBar ? getUserBarRole(activeBar, user.uid) : null;
  const isActiveBarAdmin = activeBarRole === 'admin';
  const isActiveBarOwner = Boolean(user && activeBar && activeBar.ownerId === user.uid);
  const embedded = isEmbeddedWebview();

  const runAction = async (key: string, fn: () => Promise<void>) => {
    setActionError(null);
    setBusyAction(key);
    try {
      await fn();
    } catch (err) {
      const msg =
        err instanceof Error && err.message && !err.message.startsWith('{')
          ? err.message
          : 'Não foi possível concluir esta ação agora. Tente novamente.';
      setActionError(msg);
    } finally {
      setBusyAction(null);
    }
  };

  const handleCopyInvite = async (code: string) => {
    const ok = await copyToClipboard(code);
    if (ok) {
      setCopiedInvite(true);
      window.setTimeout(() => setCopiedInvite(false), 2000);
      onNotify(`Código ${code} copiado! Envie para sua equipe entrar no bar.`);
    }
  };

  const handleSubmitCreateBar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBarName.trim()) {
      setActionError('Digite o nome do bar ou equipe.');
      return;
    }
    await runAction('create-bar', async () => {
      await onCreateBar(newBarName.trim(), newBarAllowCmv);
      setNewBarName('');
      setNewBarAllowCmv(false);
      setPanelMode('none');
    });
  };

  const handleSubmitJoinBar = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = normalizeInviteCodeInput(inviteInput);
    if (clean.length < 6) {
      setActionError('Informe um código de convite válido (mínimo 6 caracteres).');
      return;
    }
    await runAction('join-bar', async () => {
      await onJoinBar(clean);
      setInviteInput('');
      setPanelMode('none');
    });
  };

  const statusBadgeText =
    syncStatus === 'synced'
      ? 'Sincronizado na nuvem'
      : syncStatus === 'connecting'
        ? 'Sincronizando...'
        : syncStatus === 'offline'
          ? 'Offline (cache local ativo)'
          : syncStatus === 'error'
            ? 'Erro de sincronização'
            : 'Modo local (sem conta)';

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="Conta, Sincronização e Modo Equipe"
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-lg max-h-[90dvh] rounded-t-2xl sm:rounded-2xl bg-card border border-hairline shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-4 py-3.5 border-b border-hairline flex items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold uppercase tracking-[0.04em] text-ink leading-tight">
              Sincronização &amp; Equipe
            </h2>
            <p className="text-xs font-mono text-muted mt-0.5">{statusBadgeText}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar painel de conta"
            className="min-h-[44px] min-w-[44px] -mr-2 rounded-lg flex items-center justify-center text-muted hover:text-ink cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5">
          {actionError && (
            <div
              role="alert"
              className="rounded-xl bg-danger-soft border border-danger/30 px-3.5 py-2.5 text-xs text-danger"
            >
              {actionError}
            </div>
          )}

          {!user ? (
            /* SIGNED OUT VIEW */
            <div className="space-y-4">
              <div
                role="radiogroup"
                aria-label="Escolha como deseja usar o LAGARTO"
                className="space-y-2.5"
              >
                <span className="block text-[11px] font-mono uppercase tracking-[0.06em] text-muted">
                  Escolha como deseja usar
                </span>

                {/* Option 1: Local Mode */}
                <button
                  type="button"
                  role="radio"
                  aria-checked={signedOutChoice === 'local'}
                  onClick={() => setSignedOutChoice('local')}
                  className={`w-full min-h-[56px] rounded-xl border p-3.5 text-left flex items-start justify-between gap-3 transition-colors cursor-pointer ${
                    signedOutChoice === 'local'
                      ? 'border-accent bg-accent-soft/65'
                      : 'border-hairline bg-elevated/60 hover:border-strong hover:bg-elevated'
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <Smartphone className="w-4 h-4 text-accent shrink-0 mt-0.5" aria-hidden="true" />
                    <div className="min-w-0">
                      <span className="flex flex-wrap items-center gap-1.5 text-xs font-bold text-ink">
                        <span>Modo local (sem login)</span>
                        <span className="px-2 py-0.5 rounded-full bg-card border border-hairline text-[10px] font-mono font-normal text-muted">
                          Ativo agora
                        </span>
                      </span>
                      <span className="block text-xs text-muted leading-relaxed mt-0.5">
                        Continue usando todas as calculadoras sem criar conta. Seus dados ficam salvos apenas neste aparelho e privados para você.
                      </span>
                    </div>
                  </div>
                  <span
                    aria-hidden="true"
                    className={`mt-0.5 w-5 h-5 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                      signedOutChoice === 'local'
                        ? 'bg-accent text-accent-ink'
                        : 'border-2 border-strong/70'
                    }`}
                  >
                    {signedOutChoice === 'local' && <Check className="w-3 h-3" />}
                  </span>
                </button>

                {/* Option 2: Individual Cloud Sync */}
                <button
                  type="button"
                  role="radio"
                  aria-checked={signedOutChoice === 'personal'}
                  onClick={() => setSignedOutChoice('personal')}
                  className={`w-full min-h-[56px] rounded-xl border p-3.5 text-left flex items-start justify-between gap-3 transition-colors cursor-pointer ${
                    signedOutChoice === 'personal'
                      ? 'border-accent bg-accent-soft/65'
                      : 'border-hairline bg-elevated/60 hover:border-strong hover:bg-elevated'
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <Cloud className="w-4 h-4 text-accent shrink-0 mt-0.5" aria-hidden="true" />
                    <div className="min-w-0">
                      <span className="flex flex-wrap items-center gap-1.5 text-xs font-bold text-ink">
                        <span>Sincronização individual</span>
                        <span className="px-2 py-0.5 rounded-full bg-card border border-hairline text-[10px] font-mono font-normal text-muted">
                          Conta Google
                        </span>
                      </span>
                      <span className="block text-xs text-muted leading-relaxed mt-0.5">
                        Acesse seus lotes, pré-batches, biblioteca e CMV no celular e no computador com backup automático e modo offline.
                      </span>
                    </div>
                  </div>
                  <span
                    aria-hidden="true"
                    className={`mt-0.5 w-5 h-5 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                      signedOutChoice === 'personal'
                        ? 'bg-accent text-accent-ink'
                        : 'border-2 border-strong/70'
                    }`}
                  >
                    {signedOutChoice === 'personal' && <Check className="w-3 h-3" />}
                  </span>
                </button>

                {/* Option 3: Team / Bar Mode */}
                <button
                  type="button"
                  role="radio"
                  aria-checked={signedOutChoice === 'team'}
                  onClick={() => setSignedOutChoice('team')}
                  className={`w-full min-h-[56px] rounded-xl border p-3.5 text-left flex items-start justify-between gap-3 transition-colors cursor-pointer ${
                    signedOutChoice === 'team'
                      ? 'border-accent bg-accent-soft/65'
                      : 'border-hairline bg-elevated/60 hover:border-strong hover:bg-elevated'
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <Users className="w-4 h-4 text-botanic shrink-0 mt-0.5" aria-hidden="true" />
                    <div className="min-w-0">
                      <span className="flex flex-wrap items-center gap-1.5 text-xs font-bold text-ink">
                        <span>Modo Equipe / Bar</span>
                        <span className="px-2 py-0.5 rounded-full bg-card border border-hairline text-[10px] font-mono font-normal text-muted">
                          Conta Google
                        </span>
                      </span>
                      <span className="block text-xs text-muted leading-relaxed mt-0.5">
                        Crie o espaço do seu bar, convide bartenders com código e escolha se a equipe pode ver/editar custos e CMV.
                      </span>
                    </div>
                  </div>
                  <span
                    aria-hidden="true"
                    className={`mt-0.5 w-5 h-5 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                      signedOutChoice === 'team'
                        ? 'bg-accent text-accent-ink'
                        : 'border-2 border-strong/70'
                    }`}
                  >
                    {signedOutChoice === 'team' && <Check className="w-3 h-3" />}
                  </span>
                </button>
              </div>

              {signInError && (
                <div
                  role="alert"
                  className="rounded-xl bg-danger-soft border border-danger/30 px-3.5 py-2.5 text-xs text-danger"
                >
                  {signInError}
                </div>
              )}

              {signedOutChoice === 'local' ? (
                <button
                  type="button"
                  onClick={onClose}
                  className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-elevated border border-strong text-ink hover:border-accent text-sm font-mono font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <Check className="w-4 h-4 text-accent shrink-0" aria-hidden="true" />
                  <span>Continuar no modo local</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={authLoading || busyAction === 'signin'}
                  onClick={() => {
                    setPendingTeamFlow(signedOutChoice === 'team');
                    void runAction('signin', onSignIn);
                  }}
                  className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-accent text-accent-ink hover:bg-accent-hover disabled:opacity-50 text-sm font-mono font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <LogIn className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>
                    {busyAction === 'signin'
                      ? 'Conectando...'
                      : signedOutChoice === 'team'
                        ? 'Entrar com Google · Equipe / Bar'
                        : 'Entrar com Google · Individual'}
                  </span>
                </button>
              )}

              {(embedded || showExternalSignInLink) && signedOutChoice !== 'local' && (
                <a
                  href={getStandaloneSignInUrl()}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-xl border border-hairline bg-elevated text-ink hover:border-accent text-xs font-mono font-semibold flex items-center justify-center gap-2 transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Abrir no navegador para entrar</span>
                </a>
              )}
            </div>
          ) : (
            /* SIGNED IN VIEW */
            <div className="space-y-5">
              {/* Account Bar */}
              <div className="rounded-xl bg-elevated border border-hairline p-3.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  {user.photoURL ? (
                    <img
                      src={user.photoURL}
                      alt=""
                      referrerPolicy="no-referrer"
                      className="w-10 h-10 rounded-full object-cover border border-hairline shrink-0"
                    />
                  ) : (
                    <div className="w-10 h-10 rounded-full bg-accent-soft text-accent font-mono font-bold text-sm flex items-center justify-center shrink-0">
                      {(user.displayName || user.email || 'U').slice(0, 1).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0">
                    <span className="block text-sm font-bold text-ink truncate">
                      {user.displayName || 'Conta conectada'}
                    </span>
                    <span className="block text-xs font-mono text-muted truncate">
                      {user.email}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={busyAction === 'signout'}
                  onClick={() => runAction('signout', onSignOut)}
                  className="min-h-[44px] px-3 py-1.5 rounded-lg border border-hairline bg-card text-xs font-mono text-muted hover:text-danger hover:border-danger/40 flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Sair</span>
                </button>
              </div>

              {/* Workspace Switcher */}
              <div className="space-y-2">
                <span className="block text-[11px] font-mono uppercase tracking-[0.06em] text-muted">
                  Espaço ativo
                </span>

                {/* Personal Cloud Space */}
                <button
                  type="button"
                  onClick={() => onSelectWorkspace({ kind: 'personal' })}
                  className={`w-full min-h-[52px] px-3.5 py-2.5 rounded-xl border text-left flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                    selection.kind === 'personal'
                      ? 'border-accent bg-accent-soft/65'
                      : 'border-hairline bg-elevated hover:border-strong'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <UserIcon className="w-4 h-4 text-accent shrink-0" aria-hidden="true" />
                    <div className="min-w-0">
                      <span className="block text-sm font-bold text-ink">
                        Meu espaço pessoal
                      </span>
                      <span className="block text-[11px] text-muted">
                        Sincronizado na nuvem · privado só para você
                      </span>
                    </div>
                  </div>
                  {selection.kind === 'personal' && (
                    <Check className="w-4 h-4 text-accent shrink-0" aria-hidden="true" />
                  )}
                </button>

                {/* Bar / Team Spaces */}
                {bars.map((bar) => {
                  const isSelected = selection.kind === 'bar' && selection.barId === bar.id;
                  const role = getUserBarRole(bar, user.uid);
                  return (
                    <button
                      key={bar.id}
                      type="button"
                      onClick={() => onSelectWorkspace({ kind: 'bar', barId: bar.id })}
                      className={`w-full min-h-[52px] px-3.5 py-2.5 rounded-xl border text-left flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                        isSelected
                          ? 'border-accent bg-accent-soft/65'
                          : 'border-hairline bg-elevated hover:border-strong'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Building2 className="w-4 h-4 text-botanic shrink-0" aria-hidden="true" />
                        <div className="min-w-0">
                          <span className="block text-sm font-bold text-ink truncate">
                            {bar.name}
                          </span>
                          <span className="block text-[11px] font-mono text-muted">
                            {role === 'admin' ? 'Admin' : 'Bartender'} · {bar.memberIds.length}{' '}
                            {bar.memberIds.length === 1 ? 'membro' : 'membros'} ·{' '}
                            {bar.allowTeamCmv ? 'CMV liberado' : 'CMV só Admin'}
                          </span>
                        </div>
                      </div>
                      {isSelected && (
                        <Check className="w-4 h-4 text-accent shrink-0" aria-hidden="true" />
                      )}
                    </button>
                  );
                })}

                {/* Local Offline Space */}
                <button
                  type="button"
                  onClick={() => onSelectWorkspace({ kind: 'local' })}
                  className={`w-full min-h-[48px] px-3.5 py-2 rounded-xl border text-left flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                    selection.kind === 'local'
                      ? 'border-accent bg-accent-soft/65'
                      : 'border-hairline bg-card hover:border-strong'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <CloudOff className="w-4 h-4 text-muted shrink-0" aria-hidden="true" />
                    <div className="min-w-0">
                      <span className="block text-xs font-semibold text-ink">
                        Modo local (apenas neste aparelho)
                      </span>
                      <span className="block text-[11px] text-muted">
                        Sem enviar alterações para a nuvem
                      </span>
                    </div>
                  </div>
                  {selection.kind === 'local' && (
                    <Check className="w-4 h-4 text-accent shrink-0" aria-hidden="true" />
                  )}
                </button>
              </div>

              {/* Migrate local data shortcut */}
              {selection.kind !== 'local' && localRecordCount > 0 && (
                <div className="rounded-xl border border-accent/30 bg-accent-soft/40 p-3.5 flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <span className="block text-xs font-bold text-ink">
                      Trazer dados locais deste aparelho
                    </span>
                    <span className="block text-[11px] text-muted mt-0.5">
                      {localRecordCount}{' '}
                      {localRecordCount === 1 ? 'registro salvo localmente' : 'registros salvos localmente'}{' '}
                      + sua biblioteca local podem ser enviados para o espaço ativo.
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={busyAction === 'migrate'}
                    onClick={() => runAction('migrate', onMigrateLocalToActive)}
                    className="min-h-[44px] px-3 py-2 rounded-lg bg-accent text-accent-ink hover:bg-accent-hover disabled:opacity-50 text-xs font-mono font-bold flex items-center gap-1.5 shrink-0 cursor-pointer"
                  >
                    <UploadCloud className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{busyAction === 'migrate' ? 'Enviando...' : 'Enviar para nuvem'}</span>
                  </button>
                </div>
              )}

              {/* Create / Join Bar Actions */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setActionError(null);
                    setPanelMode((prev) => (prev === 'create' ? 'none' : 'create'));
                  }}
                  aria-expanded={panelMode === 'create'}
                  className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-mono font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                    panelMode === 'create'
                      ? 'border-accent bg-accent-soft text-accent'
                      : 'border-hairline bg-elevated text-ink hover:border-strong'
                  }`}
                >
                  <Plus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Criar Bar / Equipe</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setActionError(null);
                    setPanelMode((prev) => (prev === 'join' ? 'none' : 'join'));
                  }}
                  aria-expanded={panelMode === 'join'}
                  className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-mono font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                    panelMode === 'join'
                      ? 'border-accent bg-accent-soft text-accent'
                      : 'border-hairline bg-elevated text-ink hover:border-strong'
                  }`}
                >
                  <KeyRound className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Entrar com código</span>
                </button>
              </div>

              {/* Create Bar Form */}
              {panelMode === 'create' && (
                <form
                  onSubmit={handleSubmitCreateBar}
                  className="rounded-xl border border-accent/35 bg-elevated p-4 space-y-3 animate-fade-in"
                >
                  <span className="block text-xs font-bold text-ink">
                    Novo espaço de Bar / Equipe
                  </span>
                  <div>
                    <label
                      htmlFor="new-bar-name"
                      className="block text-xs font-medium text-muted mb-1"
                    >
                      Nome do bar ou equipe
                    </label>
                    <input
                      id="new-bar-name"
                      type="text"
                      value={newBarName}
                      onChange={(e) => setNewBarName(e.target.value)}
                      placeholder="Ex.: Bar Lagarto, Equipe Balcão"
                      maxLength={100}
                      className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-card border border-hairline text-base text-ink placeholder:text-muted/70 focus:outline-none focus:border-accent"
                    />
                  </div>

                  <label className="flex items-start gap-2.5 cursor-pointer py-1">
                    <input
                      type="checkbox"
                      checked={newBarAllowCmv}
                      onChange={(e) => setNewBarAllowCmv(e.target.checked)}
                      className="mt-0.5 w-5 h-5 accent-accent shrink-0 cursor-pointer"
                    />
                    <span className="text-xs text-ink leading-snug">
                      <strong>Permitir que a equipe veja e edite CMV e preços</strong>
                      <span className="block text-[11px] text-muted mt-0.5">
                        Você pode mudar essa permissão a qualquer momento depois.
                      </span>
                    </span>
                  </label>

                  <button
                    type="submit"
                    disabled={busyAction === 'create-bar'}
                    className="w-full min-h-[44px] px-4 py-2 rounded-lg bg-accent text-accent-ink hover:bg-accent-hover disabled:opacity-50 text-xs font-mono font-bold cursor-pointer"
                  >
                    {busyAction === 'create-bar' ? 'Criando bar...' : 'Criar espaço e gerar código'}
                  </button>
                </form>
              )}

              {/* Join Bar Form */}
              {panelMode === 'join' && (
                <form
                  onSubmit={handleSubmitJoinBar}
                  className="rounded-xl border border-accent/35 bg-elevated p-4 space-y-3 animate-fade-in"
                >
                  <span className="block text-xs font-bold text-ink">
                    Entrar em um Bar / Equipe
                  </span>
                  <div>
                    <label
                      htmlFor="join-bar-code"
                      className="block text-xs font-medium text-muted mb-1"
                    >
                      Código de convite (8 caracteres)
                    </label>
                    <input
                      id="join-bar-code"
                      type="text"
                      value={inviteInput}
                      onChange={(e) => setInviteInput(normalizeInviteCodeInput(e.target.value))}
                      placeholder="Ex.: K7M9P2XQ"
                      maxLength={12}
                      className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-card border border-hairline text-base font-mono uppercase tracking-[0.14em] text-ink placeholder:text-muted/70 focus:outline-none focus:border-accent"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={busyAction === 'join-bar'}
                    className="w-full min-h-[44px] px-4 py-2 rounded-lg bg-accent text-accent-ink hover:bg-accent-hover disabled:opacity-50 text-xs font-mono font-bold cursor-pointer"
                  >
                    {busyAction === 'join-bar' ? 'Verificando código...' : 'Entrar na equipe'}
                  </button>
                </form>
              )}

              {/* Active Bar Management Panel */}
              {selection.kind === 'bar' && activeBar && (
                <div className="rounded-2xl border border-hairline bg-elevated p-4 space-y-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="block text-[11px] font-mono uppercase tracking-[0.06em] text-botanic font-bold">
                        Gestão do Bar ativo
                      </span>
                      <h3 className="text-base font-bold text-ink">{activeBar.name}</h3>
                    </div>
                    <span className="px-2.5 py-1 rounded-full bg-card border border-hairline text-[11px] font-mono text-ink">
                      {isActiveBarOwner ? 'Dono' : isActiveBarAdmin ? 'Admin' : 'Bartender'}
                    </span>
                  </div>

                  {/* Invite Code */}
                  <div className="rounded-xl bg-card border border-hairline p-3 space-y-2">
                    <span className="block text-[11px] font-mono uppercase text-muted">
                      Código de convite da equipe
                    </span>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-lg font-extrabold tracking-[0.16em] text-ink">
                        {activeBar.inviteCode || '--------'}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleCopyInvite(activeBar.inviteCode)}
                          className="min-h-[44px] px-3 py-1.5 rounded-lg bg-accent-soft border border-accent/30 text-accent text-xs font-mono font-bold flex items-center gap-1.5 cursor-pointer"
                        >
                          {copiedInvite ? (
                            <Check className="w-3.5 h-3.5" aria-hidden="true" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                          )}
                          <span>{copiedInvite ? 'Copiado' : 'Copiar'}</span>
                        </button>
                        {isActiveBarAdmin && (
                          <button
                            type="button"
                            disabled={busyAction === 'rotate-invite'}
                            onClick={() =>
                              runAction('rotate-invite', () => onRotateBarInvite(activeBar))
                            }
                            aria-label="Gerar novo código de convite"
                            title="Gerar novo código (invalida o anterior)"
                            className="min-h-[44px] min-w-[44px] rounded-lg border border-hairline bg-elevated text-muted hover:text-ink flex items-center justify-center cursor-pointer"
                          >
                            <RefreshCw className="w-4 h-4" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* CMV Permission Toggle (Admin only editable, visible status for everyone) */}
                  <div className="rounded-xl bg-card border border-hairline p-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <span className="flex items-center gap-1.5 text-xs font-bold text-ink">
                        <Lock className="w-3.5 h-3.5 text-accent shrink-0" aria-hidden="true" />
                        <span>Equipe vê e edita CMV e preços</span>
                      </span>
                      <span className="block text-[11px] text-muted mt-0.5">
                        {activeBar.allowTeamCmv
                          ? 'Liberado para todos os membros deste bar.'
                          : 'Restrito apenas aos Admins deste bar (bloqueado no servidor).'}
                      </span>
                    </div>
                    {isActiveBarAdmin ? (
                      <button
                        type="button"
                        role="switch"
                        aria-checked={activeBar.allowTeamCmv}
                        disabled={busyAction === 'toggle-cmv'}
                        onClick={() =>
                          runAction('toggle-cmv', () =>
                            onToggleBarTeamCmv(activeBar.id, !activeBar.allowTeamCmv)
                          )
                        }
                        className={`min-h-[44px] px-3 py-1.5 rounded-lg text-xs font-mono font-bold border transition-colors shrink-0 cursor-pointer ${
                          activeBar.allowTeamCmv
                            ? 'bg-botanic text-white border-botanic'
                            : 'bg-elevated text-muted border-hairline hover:text-ink'
                        }`}
                      >
                        {activeBar.allowTeamCmv ? 'Liberado' : 'Só Admin'}
                      </button>
                    ) : (
                      <span className="text-[11px] font-mono text-muted shrink-0">
                        {activeBar.allowTeamCmv ? 'Liberado' : 'Restrito'}
                      </span>
                    )}
                  </div>

                  {/* Members List */}
                  <div className="space-y-2">
                    <span className="block text-[11px] font-mono uppercase text-muted">
                      Membros ({activeBar.memberIds.length})
                    </span>
                    <ul className="divide-y divide-hairline rounded-xl bg-card border border-hairline overflow-hidden">
                      {activeBar.memberIds.map((memberUid) => {
                        const memberName =
                          activeBar.memberNames[memberUid] ||
                          (memberUid === user.uid ? user.displayName || 'Você' : 'Membro');
                        const isOwner = memberUid === activeBar.ownerId;
                        const role = getUserBarRole(activeBar, memberUid) ?? 'bartender';
                        const isSelf = memberUid === user.uid;

                        return (
                          <li
                            key={memberUid}
                            className="px-3 py-2.5 flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <span className="block text-xs font-semibold text-ink truncate">
                                {memberName}
                                {isSelf ? ' (você)' : ''}
                              </span>
                              <span className="block text-[11px] font-mono text-muted">
                                {isOwner ? 'Dono · Admin' : role === 'admin' ? 'Admin' : 'Bartender'}
                              </span>
                            </div>

                            {isActiveBarAdmin && !isOwner && !isSelf && (
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  disabled={busyAction === `role-${memberUid}`}
                                  onClick={() =>
                                    runAction(`role-${memberUid}`, () =>
                                      onChangeMemberRole(
                                        activeBar.id,
                                        memberUid,
                                        role === 'admin' ? 'bartender' : 'admin'
                                      )
                                    )
                                  }
                                  title={
                                    role === 'admin' ? 'Mudar para Bartender' : 'Promover a Admin'
                                  }
                                  className="min-h-[44px] px-2.5 py-1 rounded-lg border border-hairline bg-elevated text-[11px] font-mono text-ink hover:border-accent flex items-center gap-1 cursor-pointer"
                                >
                                  {role === 'admin' ? (
                                    <Shield className="w-3.5 h-3.5 text-muted" aria-hidden="true" />
                                  ) : (
                                    <ShieldCheck
                                      className="w-3.5 h-3.5 text-accent"
                                      aria-hidden="true"
                                    />
                                  )}
                                  <span>{role === 'admin' ? 'Bartender' : 'Admin'}</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={busyAction === `rm-${memberUid}`}
                                  onClick={() =>
                                    runAction(`rm-${memberUid}`, () =>
                                      onRemoveMember(activeBar.id, memberUid)
                                    )
                                  }
                                  aria-label={`Remover ${memberName}`}
                                  className="min-h-[44px] min-w-[44px] rounded-lg border border-hairline bg-elevated text-muted hover:text-danger hover:border-danger/40 flex items-center justify-center cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                </button>
                              </div>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </div>

                  {/* Leave Bar button for non-owners */}
                  {!isActiveBarOwner && (
                    <button
                      type="button"
                      disabled={busyAction === 'leave-bar'}
                      onClick={() => runAction('leave-bar', () => onLeaveBar(activeBar.id))}
                      className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-danger/35 bg-danger-soft text-danger text-xs font-mono font-bold cursor-pointer"
                    >
                      {busyAction === 'leave-bar' ? 'Saindo...' : 'Sair deste bar'}
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
