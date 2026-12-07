import { useState } from 'react';
import {
  deleteDoc,
  doc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { ArrowDown, ArrowUp, Edit3, Eye, EyeOff, Plus, Trash2 } from 'lucide-react';
import {
  Article,
  Category,
  CMS_LIMITS,
} from '../../types/cms';
import {
  createEntityId,
  db,
  handleFirestoreError,
  OperationType,
  slugify,
} from '../../lib/firebase';

interface CategoryManagerProps {
  userId: string;
  categories: Category[];
  articles: Article[];
}

export function CategoryManager({
  userId,
  categories,
  articles,
}: CategoryManagerProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [slugEdited, setSlugEdited] = useState(false);
  const [description, setDescription] = useState('');
  const [order, setOrder] = useState<number>(categories.length + 1);
  const [showInMenu, setShowInMenu] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setSlug('');
    setSlugEdited(false);
    setDescription('');
    setOrder(categories.length + 1);
    setShowInMenu(true);
  };

  const startEdit = (cat: Category) => {
    setEditingId(cat.id);
    setName(cat.name);
    setSlug(cat.slug);
    setSlugEdited(true);
    setDescription(cat.description);
    setOrder(cat.order);
    setShowInMenu(cat.showInMenu);
    setFeedback(null);
  };

  const handleNameChange = (value: string) => {
    setName(value.slice(0, CMS_LIMITS.CATEGORY_NAME_MAX));
    if (!slugEdited) {
      setSlug(slugify(value, CMS_LIMITS.CATEGORY_SLUG_MAX));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    const cleanName = name.trim();
    const cleanSlug = slugify(slug || cleanName, CMS_LIMITS.CATEGORY_SLUG_MAX);
    const cleanDesc = description.trim().slice(0, CMS_LIMITS.CATEGORY_DESC_MAX);
    const safeOrder = Math.max(0, Math.min(999, Number(order) || 0));

    if (!cleanName) {
      setFeedback({ type: 'err', text: 'Inserisci il nome della categoria.' });
      return;
    }

    const duplicateSlug = categories.find(
      (c) => c.slug === cleanSlug && c.id !== editingId,
    );
    if (duplicateSlug) {
      setFeedback({
        type: 'err',
        text: `Esiste già una categoria con lo slug "${cleanSlug}".`,
      });
      return;
    }

    setSaving(true);
    try {
      if (editingId) {
        const catPath = `categories/${editingId}`;
        try {
          await updateDoc(doc(db, 'categories', editingId), {
            name: cleanName,
            slug: cleanSlug,
            description: cleanDesc,
            order: safeOrder,
            showInMenu,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, catPath);
        }

        // Sync categoryName / categorySlug on linked articles
        const linkedArticles = articles.filter((a) => a.categoryId === editingId);
        for (const art of linkedArticles) {
          if (art.categoryName !== cleanName || art.categorySlug !== cleanSlug) {
            try {
              await updateDoc(doc(db, 'articles', art.id), {
                categoryName: cleanName,
                categorySlug: cleanSlug,
                updatedAt: serverTimestamp(),
              });
            } catch (err) {
              handleFirestoreError(err, OperationType.UPDATE, `articles/${art.id}`);
            }
          }
        }

        setFeedback({ type: 'ok', text: `Categoria "${cleanName}" aggiornata e sincronizzata.` });
        resetForm();
      } else {
        const id = createEntityId('cat');
        const catPath = `categories/${id}`;
        try {
          await setDoc(doc(db, 'categories', id), {
            id,
            name: cleanName,
            slug: cleanSlug,
            description: cleanDesc,
            order: safeOrder,
            showInMenu,
            visibility: 'public',
            authorId: userId,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, catPath);
        }

        setFeedback({
          type: 'ok',
          text: `Categoria "${cleanName}" creata e visibile nel menu del giornale.`,
        });
        resetForm();
        setOrder(categories.length + 2);
      }
    } finally {
      setSaving(false);
    }
  };

  const toggleMenuVisibility = async (cat: Category) => {
    const path = `categories/${cat.id}`;
    try {
      await updateDoc(doc(db, 'categories', cat.id), {
        showInMenu: !cat.showInMenu,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const nudgeOrder = async (cat: Category, delta: number) => {
    const nextOrder = Math.max(0, Math.min(999, cat.order + delta));
    const path = `categories/${cat.id}`;
    try {
      await updateDoc(doc(db, 'categories', cat.id), {
        order: nextOrder,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const handleDelete = async (cat: Category) => {
    const linkedCount = articles.filter((a) => a.categoryId === cat.id).length;
    if (linkedCount > 0) {
      setFeedback({
        type: 'err',
        text: `Impossibile eliminare "${cat.name}": contiene ${linkedCount} articoli. Riassegna prima gli articoli a un'altra categoria.`,
      });
      return;
    }

    const path = `categories/${cat.id}`;
    try {
      await deleteDoc(doc(db, 'categories', cat.id));
      if (editingId === cat.id) resetForm();
      setFeedback({ type: 'ok', text: `Categoria "${cat.name}" eliminata.` });
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      {/* Category Form */}
      <div className="lg:col-span-5 bg-white border border-neutral-200 p-6">
        <h2 className="text-lg font-semibold text-neutral-900 mb-1">
          {editingId ? 'Modifica Categoria' : 'Nuova Categoria Dinamica'}
        </h2>
        <p className="text-xs text-neutral-500 mb-5">
          Le categorie create qui generano automaticamente le voci del menu e le sezioni del giornale.
        </p>

        {feedback && (
          <div
            className={`mb-4 px-3.5 py-2.5 text-xs border ${
              feedback.type === 'ok'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-red-50 border-red-200 text-red-900'
            }`}
          >
            {feedback.text}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-neutral-700 mb-1.5">
              Nome categoria *
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => handleNameChange(e.target.value)}
              maxLength={CMS_LIMITS.CATEGORY_NAME_MAX}
              placeholder="Es. Cronaca Locale, Cultura, Scienza..."
              className="w-full px-3 py-2 border border-neutral-300 text-sm text-neutral-900 focus:outline-none focus:border-neutral-900"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-neutral-700 mb-1.5">
              Slug URL
            </label>
            <input
              type="text"
              value={slug}
              onChange={(e) => {
                setSlugEdited(true);
                setSlug(slugify(e.target.value, CMS_LIMITS.CATEGORY_SLUG_MAX));
              }}
              maxLength={CMS_LIMITS.CATEGORY_SLUG_MAX}
              placeholder="es-cronaca-locale"
              className="w-full px-3 py-2 border border-neutral-300 text-sm font-mono text-neutral-800 focus:outline-none focus:border-neutral-900"
            />
            <p className="text-[11px] text-neutral-500 mt-1 font-mono">
              /categoria/{slug || 'slug'}
            </p>
          </div>

          <div>
            <label className="block text-xs font-medium text-neutral-700 mb-1.5">
              Descrizione della sezione
            </label>
            <textarea
              value={description}
              onChange={(e) =>
                setDescription(e.target.value.slice(0, CMS_LIMITS.CATEGORY_DESC_MAX))
              }
              rows={3}
              placeholder="Breve descrizione editoriale mostrata nella pagina della categoria..."
              className="w-full px-3 py-2 border border-neutral-300 text-sm text-neutral-900 focus:outline-none focus:border-neutral-900"
            />
          </div>

          <div className="grid grid-cols-2 gap-4 items-end">
            <div>
              <label className="block text-xs font-medium text-neutral-700 mb-1.5">
                Ordine nel menu
              </label>
              <input
                type="number"
                min={0}
                max={999}
                value={order}
                onChange={(e) => setOrder(Number(e.target.value))}
                className="w-full px-3 py-2 border border-neutral-300 text-sm tabular-nums text-neutral-900 focus:outline-none focus:border-neutral-900"
              />
            </div>

            <label className="flex items-center gap-2.5 py-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={showInMenu}
                onChange={(e) => setShowInMenu(e.target.checked)}
                className="w-4 h-4 accent-neutral-900"
              />
              <span className="text-xs font-medium text-neutral-800">
                Mostra nel menu
              </span>
            </label>
          </div>

          <div className="flex items-center gap-3 pt-2">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-neutral-900 text-white text-xs font-medium hover:bg-neutral-800 disabled:opacity-50 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              {saving
                ? 'Salvataggio...'
                : editingId
                  ? 'Salva modifiche'
                  : 'Crea categoria'}
            </button>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="px-4 py-2 border border-neutral-300 text-xs font-medium text-neutral-700 hover:bg-neutral-50"
              >
                Annulla
              </button>
            )}
          </div>
        </form>
      </div>

      {/* Category Table */}
      <div className="lg:col-span-7 bg-white border border-neutral-200">
        <div className="px-6 py-4 border-b border-neutral-200 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-neutral-900">
              Categorie Attive ({categories.length})
            </h2>
            <p className="text-xs text-neutral-500">
              Nessuna categoria preimpostata: tutto il menu del sito proviene da questo elenco.
            </p>
          </div>
        </div>

        {categories.length === 0 ? (
          <div className="p-10 text-center text-neutral-500">
            <p className="text-sm font-medium text-neutral-800 mb-1">
              Nessuna categoria creata
            </p>
            <p className="text-xs">
              Usa il modulo a sinistra per creare la prima categoria del tuo giornale.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-neutral-200 bg-neutral-50 text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
                  <th className="py-3 px-4">Ordine</th>
                  <th className="py-3 px-4">Categoria</th>
                  <th className="py-3 px-4">Menu</th>
                  <th className="py-3 px-4 text-right">Articoli</th>
                  <th className="py-3 px-4 text-right">Azioni</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100 text-sm">
                {categories.map((cat) => {
                  const count = articles.filter((a) => a.categoryId === cat.id).length;
                  return (
                    <tr key={cat.id} className="hover:bg-neutral-50/70">
                      <td className="py-3 px-4 tabular-nums">
                        <div className="inline-flex items-center gap-1">
                          <span className="w-6 text-xs font-mono text-neutral-600">
                            {cat.order}
                          </span>
                          <button
                            type="button"
                            onClick={() => nudgeOrder(cat, -1)}
                            title="Sposta prima"
                            className="p-1 text-neutral-400 hover:text-neutral-900"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => nudgeOrder(cat, 1)}
                            title="Sposta dopo"
                            className="p-1 text-neutral-400 hover:text-neutral-900"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-medium text-neutral-900">{cat.name}</p>
                        <p className="text-xs font-mono text-neutral-500">/{cat.slug}</p>
                      </td>
                      <td className="py-3 px-4">
                        <button
                          type="button"
                          onClick={() => toggleMenuVisibility(cat)}
                          className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                            cat.showInMenu
                              ? 'text-emerald-700 hover:text-emerald-900'
                              : 'text-neutral-400 hover:text-neutral-700'
                          }`}
                        >
                          {cat.showInMenu ? (
                            <>
                              <Eye className="w-3.5 h-3.5" />
                              Visibile
                            </>
                          ) : (
                            <>
                              <EyeOff className="w-3.5 h-3.5" />
                              Nascosta
                            </>
                          )}
                        </button>
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums text-neutral-700">
                        {count}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => startEdit(cat)}
                            title="Modifica"
                            className="p-1.5 text-neutral-500 hover:text-neutral-900"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(cat)}
                            title="Elimina"
                            className="p-1.5 text-neutral-400 hover:text-red-700"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
