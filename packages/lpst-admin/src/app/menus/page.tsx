'use client';

import {
  useMenus,
  uploadMenuPdf,
  toggleMenuActive,
  deleteMenu,
} from 'lpst-api-hooks/menu';
import type { Menu, MenuType } from 'lpst-api-hooks/types';
import { MENU_TYPE_LABELS } from 'lpst-api-hooks/types';
import { Button } from 'lpst-ui/components/button';
import { ConfirmDialog } from 'lpst-ui/components/confirm-dialog';
import { Spinner } from 'lpst-ui/components/spinner';
import { Switch } from 'lpst-ui/components/switch';
import { Upload, FileText, Trash2, Eye } from 'lucide-react';
import { useState, useRef } from 'react';
import { toast } from 'sonner';

import { AdminGuard } from '@/components/admin-guard';
import { AdminPage } from '@/components/admin-page';
import { runSettledAction } from '@/lib/async-action';

const MenuCard = ({
  menu,
  onToggle,
  onUpload,
  onDelete,
  isLoading,
}: {
  menu: Menu;
  onToggle: () => void;
  onUpload: (file: File) => void;
  onDelete: () => void;
  isLoading: boolean;
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];

    if (file) {
      if (file.type !== 'application/pdf') {
        toast.error('Seuls les fichiers PDF sont acceptés');

        return;
      }

      if (file.size > 10 * 1024 * 1024) {
        toast.error('Le fichier ne doit pas dépasser 10 Mo');

        return;
      }

      onUpload(file);
    }

    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  return (
    <div
      className={`border-border border p-5 ${menu.pdfUrl ? 'bg-white' : 'bg-cream/40'}`}
    >
      <div className="mb-4 flex items-center justify-between gap-4">
        <div>
          <h3 className="text-foreground font-serif text-xl italic">
            {MENU_TYPE_LABELS[menu.type]}
          </h3>
          <span className="font-barlow text-foreground/40 text-xs">
            {menu.type}
          </span>
        </div>
        <div className="flex items-center gap-2.5">
          <span className="font-barlow text-foreground/50 text-xs">
            {menu.isActive ? 'Actif' : 'Inactif'}
          </span>
          <Switch
            checked={menu.isActive}
            onCheckedChange={onToggle}
            disabled={!menu.pdfUrl || isLoading}
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        {menu.pdfUrl ? (
          <>
            <span className="font-barlow flex flex-1 items-center gap-2 text-sm text-emerald-700">
              <FileText className="size-4" />
              PDF téléchargé
            </span>
            <Button
              variant="outline"
              size="lg"
              nativeButton={false}
              render={
                <a
                  aria-label="Voir le menu PDF"
                  href={menu.pdfUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                />
              }
            >
              <Eye className="size-4" />
              Voir
            </Button>
            <Button
              variant="outline"
              size="lg"
              onClick={() => fileInputRef.current?.click()}
              disabled={isLoading}
            >
              <Upload className="size-4" />
              Remplacer
            </Button>
            <Button
              variant="destructive"
              size="lg"
              onClick={onDelete}
              disabled={isLoading}
            >
              <Trash2 className="size-4" />
              Supprimer
            </Button>
          </>
        ) : (
          <Button
            size="lg"
            onClick={() => fileInputRef.current?.click()}
            disabled={isLoading}
          >
            <Upload className="size-4" />
            Télécharger un PDF
          </Button>
        )}
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="application/pdf"
        onChange={handleFileChange}
        className="hidden"
      />

      {menu.updatedAt && (
        <p className="font-barlow text-foreground/40 mt-3 text-xs">
          Dernière mise à jour:{' '}
          {new Date(menu.updatedAt).toLocaleDateString('fr-FR', {
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
            month: 'long',
            year: 'numeric',
          })}
        </p>
      )}
    </div>
  );
};

const MenusContent = () => {
  const { menus, isLoading, isError, mutate } = useMenus();
  const [loadingType, setLoadingType] = useState<MenuType | null>(null);
  const [confirmType, setConfirmType] = useState<MenuType | null>(null);

  const handleToggle = async (type: MenuType) => {
    setLoadingType(type);
    await runSettledAction(
      async () => {
        try {
          await toggleMenuActive(type);
          await mutate();
          toast.success('Statut du menu mis à jour');
        } catch (error) {
          toast.error(
            error instanceof Error
              ? error.message
              : 'Erreur lors de la mise à jour'
          );
        }
      },
      () => {
        setLoadingType(null);
      }
    );
  };

  const handleUpload = async (type: MenuType, file: File) => {
    setLoadingType(type);
    await runSettledAction(
      async () => {
        try {
          const current = menus.find((m) => m.type === type);
          await uploadMenuPdf(type, file, current?.isActive || false);
          await mutate();
          toast.success('PDF téléchargé avec succès');
        } catch (error) {
          toast.error(
            error instanceof Error
              ? error.message
              : 'Erreur lors du téléchargement'
          );
        }
      },
      () => {
        setLoadingType(null);
      }
    );
  };

  const handleDelete = async () => {
    if (!confirmType) {
      return;
    }

    const type = confirmType;
    setLoadingType(type);
    await runSettledAction(
      async () => {
        try {
          await deleteMenu(type);
          await mutate();
          toast.success('Menu supprimé');
        } catch (error) {
          toast.error(
            error instanceof Error
              ? error.message
              : 'Erreur lors de la suppression'
          );
        }
      },
      () => {
        setLoadingType(null);
        setConfirmType(null);
      }
    );
  };

  if (isError) {
    return (
      <AdminPage title="Gestion des Menus">
        <div className="py-10 text-center">
          <p className="font-barlow text-destructive mb-4 text-sm">
            Erreur lors du chargement des menus
          </p>
          <Button variant="outline" size="lg" onClick={() => mutate()}>
            Réessayer
          </Button>
        </div>
      </AdminPage>
    );
  }

  return (
    <AdminPage
      title="Gestion des Menus"
      description="Gérez les menus PDF de votre restaurant. Activez ou désactivez les menus selon la saison."
      maxWidth="max-w-3xl"
    >
      {isLoading ? (
        <div className="flex justify-center py-16">
          <Spinner />
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {menus.map((menu) => (
            <MenuCard
              key={menu.type}
              menu={menu}
              onToggle={() => handleToggle(menu.type)}
              onUpload={(file) => handleUpload(menu.type, file)}
              onDelete={() => setConfirmType(menu.type)}
              isLoading={loadingType === menu.type}
            />
          ))}
        </div>
      )}

      <ConfirmDialog
        open={confirmType !== null}
        title="Supprimer le menu"
        description={
          confirmType
            ? `Êtes-vous sûr de vouloir supprimer le menu « ${MENU_TYPE_LABELS[confirmType]} » ? Cette action est irréversible.`
            : undefined
        }
        confirmLabel="Supprimer"
        danger
        loading={loadingType === confirmType}
        onConfirm={handleDelete}
        onCancel={() => setConfirmType(null)}
      />
    </AdminPage>
  );
};

const MenusPage = () => (
  <AdminGuard>
    <MenusContent />
  </AdminGuard>
);

export default MenusPage;
