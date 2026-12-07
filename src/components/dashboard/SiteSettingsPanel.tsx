import { useEffect, useState } from 'react';
import {
  deleteDoc,
  doc,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import { Plus, Save, Trash2 } from 'lucide-react';
import {
  AdminUser,
  CMS_LIMITS,
  SiteSettings,
} from '../../types/cms';
import {
  db,
  handleFirestoreError,
  OperationType,
} from '../../lib/firebase';

interface SiteSettingsPanelProps {
  userId: string;
  isOwner: boolean;
  settings: SiteSettings;
  admins: AdminUser[];
}

export function SiteSettingsPanel({
  userId,
  isOwner,
  settings,
  admins,
}: SiteSettingsPanelProps) {
  const [siteName, setSiteName] = useState(settings.siteName);
  const [tagline, setTagline] = useState(settings.tagline);
  const [editionLabel, setEditionLabel] = useState(settings.editionLabel);
  const [location, setLocation] = useState(settings.location);
  const [footerNote, setFooterNote] = useState(settings.footerNote);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  const [newUid, setNewUid] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newDisplayName, setNewDisplayName] = useState('');
  const [teamMsg, setTeamMsg] = useState('');

  useEffect(() => {
    setSiteName(settings.siteName);
    setTagline(settings.tagline);
    setEditionLabel(settings.editionLabel);
    setLocation(settings.location);
    setFooterNote(settings.footerNote);
  }, [settings]);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage('');
    const cleanName = siteName.trim().slice(0, CMS_LIMITS.SITE_NAME_MAX);
    if (!cleanName) return;

    setSaving(true);
    try {
      await setDoc(doc(db, 'settings', 'site'), {
        siteName: cleanName,
        tagline: tagline.trim().slice(0, CMS_LIMITS.TAGLINE_MAX),
        editionLabel: editionLabel.trim().slice(0, CMS_LIMITS.EDITION_MAX),
        location: location.trim().slice(0, CMS_LIMITS.LOCATION_MAX),
        footerNote: footerNote.trim().slice(0, CMS_LIMITS.FOOTER_NOTE_MAX),
        themePreset: settings.themePreset || 'atlantico',
        showBreakingBar: settings.showBreakingBar ?? true,
        showSidebarBriefs: settings.showSidebarBriefs ?? true,
        gridColumns: settings.gridColumns ?? 3,
        updatedBy: userId,
        updatedAt: serverTimestamp(),
      });
      setMessage('Impostazioni della testata aggiornate sul sito pubblico.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'settings/site');
    } finally {
      setSaving(false);
    }
  };

  const handleAddEditor = async (e: React.FormEvent) => {
    e.preventDefault();
    setTeamMsg('');
    const uid = newUid.trim();
    const email = newEmail.trim();
    const displayName = newDisplayName.trim();
    if (!uid || !email || !displayName) return;
    if (!/^[a-zA-Z0-9_-]+$/.test(uid)) {
      setTeamMsg('UID non valido (usa solo lettere, numeri, _ o -).');
      return;
    }

    try {
      await setDoc(doc(db, 'admins', uid), {
        uid,
        email,
        displayName,
        role: 'editor',
        addedBy: userId,
        createdAt: serverTimestamp(),
      });
      setNewUid('');
      setNewEmail('');
      setNewDisplayName('');
      setTeamMsg(`Collaboratore ${displayName} aggiunto alla redazione.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `admins/${uid}`);
    }
  };

  const handleRemoveEditor = async (uid: string) => {
    try {
      await deleteDoc(doc(db, 'admins', uid));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `admins/${uid}`);
    }
  };

  return (
    <div className="space-y-8 max-w-4xl">
      <div className="bg-white border border-neutral-200 p-6">
        <h2 className="text-lg font-semibold text-neutral-900 mb-1">
          Identità della Testata Giornalistica
        </h2>
        <p className="text-xs text-neutral-500 mb-6">
          Modifica il nome del giornale, il sottotitolo e le informazioni editoriali visibili ai lettori.
        </p>

        {message && (
          <div className="mb-4 px-3.5 py-2.5 text-xs bg-emerald-50 border border-emerald-200 text-emerald-900">
            {message}
          </div>
        )}

        <form onSubmit={handleSaveSettings} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-neutral-700 mb-1.5">
              Nome della Testata *
            </label>
            <input
              type="text"
              value={siteName}
              onChange={(e) => setSiteName(e.target.value.slice(0, CMS_LIMITS.SITE_NAME_MAX))}
              maxLength={CMS_LIMITS.SITE_NAME_MAX}
              className="w-full px-3 py-2 border border-neutral-300 text-sm text-neutral-900 focus:outline-none focus:border-neutral-900"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-neutral-700 mb-1.5">
              Sottotitolo editoriale
            </label>
            <input
              type="text"
              value={tagline}
              onChange={(e) => setTagline(e.target.value.slice(0, CMS_LIMITS.TAGLINE_MAX))}
              maxLength={CMS_LIMITS.TAGLINE_MAX}
              className="w-full px-3 py-2 border border-neutral-300 text-sm text-neutral-900 focus:outline-none focus:border-neutral-900"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-neutral-700 mb-1.5">
                Etichetta edizione
              </label>
              <input
                type="text"
                value={editionLabel}
                onChange={(e) =>
                  setEditionLabel(e.target.value.slice(0, CMS_LIMITS.EDITION_MAX))
                }
                maxLength={CMS_LIMITS.EDITION_MAX}
                className="w-full px-3 py-2 border border-neutral-300 text-sm text-neutral-900 focus:outline-none focus:border-neutral-900"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-neutral-700 mb-1.5">
                Sede / Redazione
              </label>
              <input
                type="text"
                value={location}
                onChange={(e) =>
                  setLocation(e.target.value.slice(0, CMS_LIMITS.LOCATION_MAX))
                }
                maxLength={CMS_LIMITS.LOCATION_MAX}
                className="w-full px-3 py-2 border border-neutral-300 text-sm text-neutral-900 focus:outline-none focus:border-neutral-900"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-neutral-700 mb-1.5">
              Nota nel piè di pagina (Colophon)
            </label>
            <textarea
              value={footerNote}
              onChange={(e) =>
                setFooterNote(e.target.value.slice(0, CMS_LIMITS.FOOTER_NOTE_MAX))
              }
              rows={2}
              className="w-full px-3 py-2 border border-neutral-300 text-sm text-neutral-900 focus:outline-none focus:border-neutral-900"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-neutral-900 text-white text-xs font-medium hover:bg-neutral-800 disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            {saving ? 'Salvataggio...' : 'Aggiorna testata'}
          </button>
        </form>
      </div>

      {isOwner && (
        <div className="bg-white border border-neutral-200 p-6">
          <h2 className="text-lg font-semibold text-neutral-900 mb-1">
            Redazione e Collaboratori
          </h2>
          <p className="text-xs text-neutral-500 mb-5">
            Autorizza altri giornalisti o redattori inserendo il loro Firebase UID.
          </p>

          {teamMsg && (
            <div className="mb-4 px-3.5 py-2.5 text-xs bg-neutral-100 border border-neutral-200 text-neutral-900">
              {teamMsg}
            </div>
          )}

          <form
            onSubmit={handleAddEditor}
            className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-6"
          >
            <input
              type="text"
              value={newUid}
              onChange={(e) => setNewUid(e.target.value)}
              placeholder="Firebase UID"
              className="px-3 py-2 border border-neutral-300 text-xs font-mono"
              required
            />
            <input
              type="email"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              placeholder="Email Google"
              className="px-3 py-2 border border-neutral-300 text-xs"
              required
            />
            <div className="flex gap-2">
              <input
                type="text"
                value={newDisplayName}
                onChange={(e) => setNewDisplayName(e.target.value)}
                placeholder="Nome redattore"
                className="flex-1 px-3 py-2 border border-neutral-300 text-xs"
                required
              />
              <button
                type="submit"
                className="px-3 py-2 bg-neutral-900 text-white text-xs font-medium inline-flex items-center gap-1 shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                Aggiungi
              </button>
            </div>
          </form>

          {admins.length > 0 && (
            <div className="divide-y divide-neutral-100 border-t border-neutral-200">
              {admins.map((adm) => (
                <div
                  key={adm.uid}
                  className="py-3 flex items-center justify-between text-xs"
                >
                  <div>
                    <p className="font-medium text-neutral-900">
                      {adm.displayName} ({adm.role})
                    </p>
                    <p className="text-neutral-500 font-mono">
                      {adm.email} · {adm.uid}
                    </p>
                  </div>
                  {adm.uid !== userId && (
                    <button
                      type="button"
                      onClick={() => handleRemoveEditor(adm.uid)}
                      className="p-1.5 text-neutral-400 hover:text-red-700"
                      title="Rimuovi accesso"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
