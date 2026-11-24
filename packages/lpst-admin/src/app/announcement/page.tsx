'use client';

import {
  useAnnouncement,
  updateAnnouncement,
  toggleAnnouncement,
} from 'lpst-api-hooks/announcement';
import type { Announcement } from 'lpst-api-hooks/types';

// Editor + preview styling (toolbar, .announcement-content) — self-contained CSS.
import '@/styles/components/_announcement.scss';
import { Button } from 'lpst-ui/components/button';
import { Input } from 'lpst-ui/components/input';
import { Label } from 'lpst-ui/components/label';
import { Spinner } from 'lpst-ui/components/spinner';
import { Switch } from 'lpst-ui/components/switch';
import { Save } from 'lucide-react';
import dynamic from 'next/dynamic';
import { useState } from 'react';
import { toast } from 'sonner';

import { AdminGuard } from '@/components/admin-guard';
import { AdminPage } from '@/components/admin-page';
import { runSettledAction } from '@/lib/async-action';

const TiptapEditor = dynamic(
  () => import('@/components/tiptapEditor/tiptap-editor'),
  {
    loading: () => <div className="bg-cream/50 min-h-[300px]" />,
    ssr: false,
  }
);

const announcementDraft = (announcement?: Announcement) => ({
  content: announcement?.content || '',
  isActive: announcement?.isActive || false,
  title: announcement?.title || '',
});

const AnnouncementContent = () => {
  const { announcement, isLoading, isError, mutate } = useAnnouncement();
  const initialDraft = announcementDraft(announcement);
  const [title, setTitle] = useState(initialDraft.title);
  const [content, setContent] = useState(initialDraft.content);
  const [isActive, setIsActive] = useState(initialDraft.isActive);
  const [isSaving, setIsSaving] = useState(false);
  const [isToggling, setIsToggling] = useState(false);

  const [previousAnnouncement, setPreviousAnnouncement] =
    useState(announcement);

  if (announcement !== previousAnnouncement) {
    setPreviousAnnouncement(announcement);

    if (announcement) {
      setTitle(initialDraft.title);
      setContent(initialDraft.content);
      setIsActive(initialDraft.isActive);
    }
  }

  const handleSave = async () => {
    if (!title.trim()) {
      toast.error('Le titre est requis');

      return;
    }

    if (!content.trim() || content === '<p></p>') {
      toast.error('Le contenu est requis');

      return;
    }

    setIsSaving(true);
    await runSettledAction(
      async () => {
        try {
          await updateAnnouncement(title, content, isActive);
          await mutate();
          toast.success('Annonce mise à jour');
        } catch (error) {
          toast.error(
            error instanceof Error
              ? error.message
              : 'Erreur lors de la mise à jour'
          );
        }
      },
      () => {
        setIsSaving(false);
      }
    );
  };

  const handleToggle = async () => {
    if (!announcement?.id) {
      toast.error("Veuillez d'abord créer une annonce");

      return;
    }

    setIsToggling(true);
    await runSettledAction(
      async () => {
        try {
          const updated = await toggleAnnouncement();
          setIsActive(updated.isActive);
          await mutate();
          toast.success(
            updated.isActive ? 'Annonce activée' : 'Annonce désactivée'
          );
        } catch (error) {
          toast.error(
            error instanceof Error
              ? error.message
              : 'Erreur lors de la mise à jour'
          );
        }
      },
      () => {
        setIsToggling(false);
      }
    );
  };

  if (isError) {
    return (
      <AdminPage title="Annonce Popup">
        <div className="py-10 text-center">
          <p className="font-barlow text-destructive mb-4 text-sm">
            Erreur lors du chargement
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
      title="Annonce Popup"
      description="Gérez l'annonce qui s'affiche sur la page d'accueil."
      maxWidth="max-w-3xl"
      action={
        <div className="flex items-center gap-2.5">
          <span className="font-barlow text-foreground/50 text-xs">
            {isActive ? 'Active' : 'Inactive'}
          </span>
          <Switch
            checked={isActive}
            onCheckedChange={handleToggle}
            disabled={!announcement?.id || isToggling}
          />
        </div>
      }
    >
      {isLoading ? (
        <div className="flex justify-center py-16">
          <Spinner />
        </div>
      ) : (
        <div className="flex flex-col gap-6">
          <div className="flex flex-col gap-2">
            <Label htmlFor="title">Titre</Label>
            <Input
              id="title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ex: Célébrez les fêtes avec nous !"
            />
          </div>

          <div className="flex flex-col gap-2">
            <p className="font-barlow text-foreground/70 text-xs font-semibold tracking-[0.12em] uppercase">
              Contenu
            </p>
            <TiptapEditor
              value={content}
              onChange={setContent}
              placeholder="Rédigez votre annonce ici..."
            />
          </div>

          <div className="flex flex-col gap-2">
            <p className="font-barlow text-foreground/70 text-xs font-semibold tracking-[0.12em] uppercase">
              Aperçu
            </p>
            <div className="border-border bg-cream/40 border p-4">
              <p className="text-primary mb-3 font-serif text-lg italic">
                {title || "Titre de l'annonce"}
              </p>
              <div
                className="announcement-content"
                dangerouslySetInnerHTML={{
                  __html:
                    content ||
                    '<p style="color:#999">Le contenu apparaîtra ici...</p>',
                }}
              />
            </div>
          </div>

          <div>
            <Button size="lg" onClick={handleSave} disabled={isSaving}>
              <Save className="size-4" />
              {isSaving ? 'Enregistrement…' : 'Enregistrer'}
            </Button>
          </div>

          {announcement?.updatedAt && (
            <p className="font-barlow text-foreground/40 text-xs">
              Dernière mise à jour:{' '}
              {new Date(announcement.updatedAt).toLocaleDateString('fr-FR', {
                day: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
                month: 'long',
                year: 'numeric',
              })}
            </p>
          )}
        </div>
      )}
    </AdminPage>
  );
};

const AnnouncementPage = () => (
  <AdminGuard>
    <AnnouncementContent />
  </AdminGuard>
);

export default AnnouncementPage;
